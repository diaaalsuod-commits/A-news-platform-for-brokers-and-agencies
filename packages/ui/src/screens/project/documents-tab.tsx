'use client';

import type { CardDocument, ProjectCard } from '@reih/contracts';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Dialog } from '../../components/dialog';
import { Ltr } from '../../components/text';
import { formatBytes } from '../../view-models/media-model';
import { SignedVideo } from './signed-video';
import { useSignedFiles } from '../../hooks/use-signed-files';

/**
 * FR-PRJ-06, BR-14 (reference 06): the project's licensed brochures, floor plans, master plans and
 * videos. A document opens in a new tab, a video plays in a dialog, and both can be downloaded.
 */
export function DocumentsTab({
  documents,
  arrivedAt,
  reload,
}: {
  documents: readonly CardDocument[];
  arrivedAt: number;
  reload: () => Promise<ProjectCard | null>;
}) {
  const t = useTranslations('project.documents');
  const tProject = useTranslations('project');
  const tType = useTranslations('content.projects.media.types');
  const [playing, setPlaying] = useState<CardDocument | null>(null);
  const freshFile = async (id: string) =>
    (await reload())?.documents.find((file) => file.id === id) ?? null;
  const files = useSignedFiles({ arrivedAt, freshFile });

  if (documents.length === 0) {
    return (
      <p role="status" className="reih-muted">
        {t('empty')}
      </p>
    );
  }
  return (
    <>
      <ul className="reih-documents">
        {documents.map((file) => {
          const named = (action: string) => (
            <>
              {action}
              <span className="reih-visually-hidden">
                {' '}
                <bdi>{file.title}</bdi>
              </span>
            </>
          );
          return (
            <li key={file.id}>
              <p>
                <bdi>{file.title}</bdi>
                <span className="reih-unit-row-note">
                  {tType(file.type)} · <Ltr>{file.type === 'video' ? 'MP4' : 'PDF'}</Ltr> ·{' '}
                  <Ltr>{formatBytes(file.sizeBytes)}</Ltr>
                </span>
              </p>
              <div className="reih-row-actions">
                {file.type === 'video' ? (
                  <button type="button" onClick={() => void files.ready(file).then(setPlaying)}>
                    {named(t('play'))}
                  </button>
                ) : (
                  <button type="button" onClick={() => void files.view(file)}>
                    {named(t('view'))}
                  </button>
                )}
                <button type="button" onClick={() => void files.download(file)}>
                  {named(t('download'))}
                </button>
              </div>
              {files.failedId === file.id && (
                <p role="alert" className="reih-inline-error">
                  {tProject('fileFailed')}
                </p>
              )}
            </li>
          );
        })}
      </ul>
      <p className="reih-hint">{t('licensed')}</p>
      <Dialog
        open={playing !== null}
        onClose={() => setPlaying(null)}
        title={<bdi>{playing?.title}</bdi>}
        wide
      >
        {playing && (
          <SignedVideo
            key={playing.id}
            url={playing.url}
            title={playing.title}
            freshUrl={async () => (await freshFile(playing.id))?.url ?? null}
          />
        )}
      </Dialog>
    </>
  );
}
