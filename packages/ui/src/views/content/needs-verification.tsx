'use client';

import type { ProjectSummary } from '@reih/contracts';
import { useLocale, useTranslations } from 'next-intl';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { usePagedList } from '../../api/lists';
import { type Column, DataTable } from '../../components/data-table';
import { SelectField } from '../../components/forms';
import { localName } from '../../utils/names';
import { Link } from '../../navigation';
import { AuthGate, PageHeader } from '../../components/shell';
import { pageCount, TABLE_PAGE_SIZE } from '../../view-models/table-model';
import { useDates } from '../../components/dates';
import { richTags } from '../../components/text';
import { DATA_OPERATOR, PublishStatusBadge } from './parts';
import { NEEDS_VERIFICATION_PATH } from '../../hooks/use-project-updated';
import { VerifyDialog } from './verify-dialog';

const STATUSES = ['draft', 'published'] as const;

/**
 * FR-DAT-10, UC-05.10: draft and published projects that are stale, paged by the API in its order
 * (never verified first, then the oldest verification), with a status filter and Verify on each
 * row. A verified project leaves the list once the API no longer counts it as stale.
 */
export function NeedsVerificationScreen() {
  const t = useTranslations('content.needsVerification');
  return (
    <AuthGate roles={DATA_OPERATOR} wide>
      {() => (
        <>
          <PageHeader title={t('title')} meta={<p className="reih-hint">{t('intro')}</p>} />
          <NeedsVerificationList />
        </>
      )}
    </AuthGate>
  );
}

function NeedsVerificationList() {
  const t = useTranslations('content.needsVerification');
  const tProjects = useTranslations('content.projects');
  const dates = useDates();
  const tCommon = useTranslations('content.common');
  const locale = useLocale();
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [verifying, setVerifying] = useState<ProjectSummary | null>(null);
  const [notice, setNotice] = useState<ReactNode>(null);
  const noticeRef = useRef<HTMLParagraphElement>(null);
  const list = usePagedList<ProjectSummary>(
    NEEDS_VERIFICATION_PATH,
    status ? { status } : {},
    page,
    TABLE_PAGE_SIZE,
  );
  const total = list.data?.total;

  // Verifying the last row of the last page leaves that page empty: show the page before it.
  useEffect(() => {
    if (total === undefined || list.isPlaceholderData) return;
    const last = Math.max(1, pageCount(total));
    if (page > last) setPage(last);
  }, [total, page, list.isPlaceholderData]);

  // The verified row leaves the list, and its Verify button with it, so the focus moves here.
  useEffect(() => {
    if (notice) noticeRef.current?.focus();
  }, [notice]);

  const columns: Column<ProjectSummary>[] = [
    {
      key: 'name',
      header: tProjects('columns.name'),
      cell: (row) => <Link href={`/projects/${row.id}`}>{localName(row, locale)}</Link>,
    },
    {
      key: 'developer',
      header: tProjects('columns.developer'),
      cell: (row) => localName(row.developer, locale),
    },
    {
      key: 'district',
      header: tProjects('columns.district'),
      cell: (row) => localName(row.district, locale),
    },
    {
      key: 'status',
      header: tCommon('status'),
      cell: (row) => <PublishStatusBadge status={row.status} />,
    },
    {
      // Every row here is stale (owner note 3): never verified, or verified before the threshold.
      key: 'verified',
      header: tProjects('columns.lastVerified'),
      cell: (row) => (
        <span className="reih-badge" data-tone="warning">
          {row.lastVerifiedAt
            ? t.rich('stale', { date: dates.day(row.lastVerifiedAt), ...richTags })
            : tProjects('neverVerified')}
        </span>
      ),
    },
    {
      key: 'source',
      header: tProjects('verify.source'),
      cell: (row) => row.lastVerificationSource ?? <span aria-hidden="true">—</span>,
    },
    {
      key: 'actions',
      header: tCommon('actions'),
      cell: (row) => (
        <button
          type="button"
          aria-label={t('verifyLabel', { name: localName(row, locale) })}
          onClick={() => {
            setNotice(null);
            setVerifying(row);
          }}
        >
          {t('verify')}
        </button>
      ),
    },
  ];

  return (
    <>
      <div className="reih-toolbar">
        <SelectField
          label={t('statusFilter')}
          value={status}
          onChange={(event) => {
            setStatus(event.target.value);
            setPage(1);
          }}
        >
          <option value="">{tCommon('all')}</option>
          {STATUSES.map((value) => (
            <option key={value} value={value}>
              {tProjects(`status.${value}`)}
            </option>
          ))}
        </SelectField>
      </div>
      <p ref={noticeRef} tabIndex={-1} role="status" className="reih-status-notice">
        {notice}
      </p>
      <DataTable
        caption={t('title')}
        hideCaption
        columns={columns}
        rows={list.data?.items}
        rowKey={(row) => row.id}
        pending={list.isPending}
        error={list.error}
        onRetry={() => void list.refetch()}
        empty={status ? t('noMatch') : t('empty')}
        server={{ page, total: total ?? 0, onPage: setPage }}
      />
      <VerifyDialog
        project={verifying}
        open={verifying !== null}
        onClose={() => setVerifying(null)}
        onVerified={(saved) =>
          setNotice(t.rich('verified', { name: localName(saved, locale), ...richTags }))
        }
      />
    </>
  );
}
