'use client';

import { type Project, type PublishBlocker, projectSchema } from '@reih/contracts';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { useApi, useErrorText } from '../../api/hooks';
import { ConfirmDialog, Dialog } from '../../components/dialog';
import { localName } from '../../utils/names';
import { Link } from '../../navigation';
import { richTags } from '../../components/text';
import { PROJECTS_PATH, useProjectUpdated } from '../../hooks/use-project-updated';
import { projectTabHref } from '../../view-models/project-tabs-model';
import { PUBLISH_BLOCKER_FIX, publishBlockersOf } from '../../view-models/publish-blockers-model';
import { VerifyDialog } from './verify-dialog';

type StatusAction = 'publish' | 'unpublish' | 'archive' | 'restore';
type Confirmed = Exclude<StatusAction, 'publish'>;

const DONE_NOTICE = {
  publish: 'published',
  unpublish: 'unpublished',
  archive: 'archived',
  restore: 'restored',
} as const satisfies Record<StatusAction, string>;

/**
 * FR-DAT-04, FR-DAT-05, FR-DAT-10, UC-05.5: the status actions of one project. Draft: Publish,
 * Verify, Archive. Published: Unpublish, Verify, Archive. Archived: Restore. Unpublish, Archive and
 * Restore ask first; Publish goes straight to the API, and its 422 PUBLISH_BLOCKED opens the
 * checklist, each item linking to the tab or dialog that fixes it. After a status change the focus
 * moves to the announcement, because the button that was pressed is replaced.
 */
export function ProjectStatusActions({ project }: { project: Project }) {
  const t = useTranslations('content.projects');
  const locale = useLocale();
  const api = useApi();
  const errorText = useErrorText();
  const updated = useProjectUpdated();
  const [confirming, setConfirming] = useState<Confirmed | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [blockers, setBlockers] = useState<PublishBlocker[] | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [failure, setFailure] = useState<unknown>(null);
  const [notice, setNotice] = useState<{ text: string; focus: boolean } | null>(null);
  const noticeRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (notice?.focus) noticeRef.current?.focus();
  }, [notice]);

  const name = localName(project, locale);
  const change = async (action: StatusAction) => {
    const saved = await api.post<Project>(`${PROJECTS_PATH}/${project.id}/${action}`, {
      schema: projectSchema,
    });
    await updated(saved);
    setNotice({ text: t(`statusChanged.${DONE_NOTICE[action]}`), focus: true });
  };

  const publish = () => {
    if (publishing) return;
    setPublishing(true);
    setFailure(null);
    setNotice(null);
    change('publish')
      .catch((error: unknown) => {
        const found = publishBlockersOf(error);
        if (found) setBlockers(found);
        else setFailure(error);
      })
      .finally(() => setPublishing(false));
  };
  const ask = (action: Confirmed) => {
    setFailure(null);
    setNotice(null);
    setConfirming(action);
  };
  // The dialog keeps its last texts while it closes.
  const confirmKind: Confirmed = confirming ?? 'archive';
  const confirmTexts: Record<Confirmed, { title: string; body: string; label: string }> = {
    unpublish: { title: 'unpublishTitle', body: 'unpublishBody', label: 'actions.unpublish' },
    archive: { title: 'archiveTitle', body: 'archiveBody', label: 'actions.archive' },
    restore: { title: 'restoreTitle', body: 'restoreBody', label: 'restore' },
  };
  const texts = confirmTexts[confirmKind];

  return (
    <>
      <div className="reih-actions">
        {project.status === 'draft' && (
          <button
            type="button"
            className="reih-primary"
            onClick={publish}
            // aria-disabled, not disabled: a disabled button loses the focus, and the checklist
            // that the refusal opens would then have no control to give it back to on close.
            aria-disabled={publishing || undefined}
            aria-busy={publishing}
          >
            {t('actions.publish')}
          </button>
        )}
        {project.status === 'published' && (
          <button type="button" onClick={() => ask('unpublish')}>
            {t('actions.unpublish')}
          </button>
        )}
        {project.status !== 'archived' && (
          <button
            type="button"
            onClick={() => {
              setNotice(null);
              setVerifying(true);
            }}
          >
            {t('actions.verify')}
          </button>
        )}
        {project.status !== 'archived' && (
          <button type="button" className="reih-danger" onClick={() => ask('archive')}>
            {t('actions.archive')}
          </button>
        )}
        {project.status === 'archived' && (
          <button type="button" className="reih-primary" onClick={() => ask('restore')}>
            {t('restore')}
          </button>
        )}
      </div>
      {failure !== null && (
        <div role="alert" className="reih-alert" data-tone="error">
          {errorText(failure)}
        </div>
      )}
      <p ref={noticeRef} tabIndex={-1} role="status" className="reih-status-notice">
        {notice?.text}
      </p>
      <ConfirmDialog
        open={confirming !== null}
        onClose={() => setConfirming(null)}
        title={t(texts.title)}
        body={t.rich(texts.body, { name, ...richTags })}
        confirmLabel={t(texts.label)}
        danger={confirmKind === 'archive'}
        onConfirm={() => change(confirmKind)}
      />
      <PublishChecklistDialog
        projectId={project.id}
        blockers={blockers}
        onClose={() => setBlockers(null)}
        onVerify={() => {
          setBlockers(null);
          // Opened once the checklist has closed and handed the focus back to Publish, so the
          // Verify dialog returns it there too.
          setTimeout(() => setVerifying(true), 0);
        }}
      />
      <VerifyDialog
        project={project}
        open={verifying}
        onClose={() => setVerifying(false)}
        onVerified={() => setNotice({ text: t('statusChanged.verified'), focus: false })}
      />
    </>
  );
}

/** FR-DAT-05: what publishing still needs, in the API's order, each with where to fix it. */
function PublishChecklistDialog({
  projectId,
  blockers,
  onClose,
  onVerify,
}: {
  projectId: string;
  blockers: PublishBlocker[] | null;
  onClose: () => void;
  onVerify: () => void;
}) {
  const t = useTranslations('content.projects');
  return (
    <Dialog open={blockers !== null} onClose={onClose} title={t('publish.checklistTitle')}>
      <p>{t('publish.checklistIntro')}</p>
      <ul className="reih-checklist">
        {(blockers ?? []).map((code) => {
          const fix = PUBLISH_BLOCKER_FIX[code];
          return (
            <li key={code}>
              <span>{t(`publish.blockers.${code}`)}</span>
              {fix.kind === 'tab' ? (
                <Link href={projectTabHref(projectId, fix.tab)} onClick={onClose}>
                  {t('publish.fixIn', { tab: t(`tabs.${fix.tab}`) })}
                </Link>
              ) : (
                <button type="button" onClick={onVerify}>
                  {t('publish.verifyNow')}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </Dialog>
  );
}
