'use client';

import type { CatalogSummary } from '@reih/contracts';
import { useTranslations } from 'next-intl';
import { type FormEvent, type ReactNode, useEffect, useRef, useState } from 'react';
import { useErrorText } from '../../api/hooks';
import { type Column, DataTable } from '../../components/data-table';
import { Dialog } from '../../components/dialog';
import { TextField } from '../../components/forms';
import { DateTime } from '../../components/dates';
import { AuthGate, PageHeader } from '../../components/shell';
import { richTags } from '../../components/text';
import { useCatalogActions, useCatalogList } from '../../hooks/use-catalogs';
import { Link, useRouter } from '../../navigation';
import { lastGeneratedAt, rowActions, rowStatus } from '../../view-models/catalog-library-model';
import { pageCount, TABLE_PAGE_SIZE } from '../../view-models/table-model';
import {
  CreateCatalogDialog,
  DeleteCatalogDialog,
  DuplicateCatalogDialog,
  RenameCatalogDialog,
} from './catalog-dialogs';
import { CATALOG_ROLES, CatalogStatusBadge, userTags } from './parts';

/**
 * FR-CAT-07, BR-12 (reference 09): the broker's own catalogs, newest change first, with search,
 * rename, duplicate, delete, generate again and download, and the last generation date and status.
 * The API lists only the user's catalogs, so another user's never appear here.
 */
export function CatalogLibraryScreen() {
  const t = useTranslations('catalogs');
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  return (
    <AuthGate roles={CATALOG_ROLES} wide>
      {() => (
        <>
          <PageHeader
            title={t('title')}
            meta={<p className="reih-muted">{t('private')}</p>}
            actions={
              <button type="button" className="reih-primary" onClick={() => setCreating(true)}>
                {t('new')}
              </button>
            }
          />
          <CatalogLibrary />
          <CreateCatalogDialog
            open={creating}
            onClose={() => setCreating(false)}
            onCreated={(catalog) => {
              setCreating(false);
              router.push(`/catalogs/${catalog.id}`);
            }}
          />
        </>
      )}
    </AuthGate>
  );
}

type Notice = { tone: 'status'; text: ReactNode } | { tone: 'error'; text: ReactNode };

/** The search, the table and its dialogs (exported for its component test). */
export function CatalogLibrary() {
  const t = useTranslations('catalogs');
  const tLibrary = useTranslations('catalogs.library');
  const errorText = useErrorText();
  const actions = useCatalogActions();
  const [draft, setDraft] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [menuFor, setMenuFor] = useState<CatalogSummary | null>(null);
  const [renaming, setRenaming] = useState<CatalogSummary | null>(null);
  const [duplicating, setDuplicating] = useState<CatalogSummary | null>(null);
  const [deleting, setDeleting] = useState<CatalogSummary | null>(null);
  const list = useCatalogList(q, page, TABLE_PAGE_SIZE);
  const total = list.data?.total;
  const noticeRef = useRef<HTMLParagraphElement>(null);

  // Deleting the last row of the last page leaves that page empty: show the page before it.
  useEffect(() => {
    if (total === undefined || list.isPlaceholderData) return;
    const last = Math.max(1, pageCount(total));
    if (page > last) setPage(last);
  }, [total, page, list.isPlaceholderData]);

  // A deleted row takes its buttons with it: the focus moves to the message about it. It moves in
  // an effect of this list, which runs after the confirmation's own effects: closing a modal
  // <dialog> gives the focus back to its opener (the deleted row's button), and would take it
  // from the message if the message took it first.
  const [focusNotice, setFocusNotice] = useState(false);
  useEffect(() => {
    if (!focusNotice || deleting) return;
    noticeRef.current?.focus();
    setFocusNotice(false);
  }, [focusNotice, deleting]);
  const announce = (next: Notice, focus = false) => {
    setNotice(next);
    if (focus) setFocusNotice(true);
  };

  const search = (event: FormEvent) => {
    event.preventDefault();
    setQ(draft.trim());
    setPage(1);
  };

  const generate = async (row: CatalogSummary) => {
    setBusy(row.id);
    setNotice(null);
    try {
      await actions.generate(row.id);
      announce({
        tone: 'status',
        text: tLibrary.rich('started', { title: row.title, ...userTags }),
      });
    } catch (error) {
      announce({ tone: 'error', text: errorText(error) });
    } finally {
      setBusy(null);
    }
  };

  const download = async (row: CatalogSummary) => {
    if (!row.lastVersion) return;
    setNotice(null);
    try {
      await actions.download(row.id, row.lastVersion.versionNo);
    } catch {
      announce({ tone: 'error', text: t('versions.downloadFailed') });
    }
  };

  const columns: Column<CatalogSummary>[] = [
    {
      key: 'catalog',
      header: tLibrary('columns.catalog'),
      cell: (row) => (
        <div className="reih-catalog-cell">
          <Link href={`/catalogs/${row.id}`}>
            <b>
              <bdi>{row.title}</bdi>
            </b>
          </Link>
          <span className="reih-muted reih-small">
            {row.clientName ? <bdi>{row.clientName}</bdi> : <span aria-hidden="true">—</span>}
          </span>
        </div>
      ),
    },
    {
      key: 'items',
      header: tLibrary('columns.items'),
      cell: (row) =>
        t.rich('counts', { projects: row.projectCount, units: row.unitCount, ...richTags }),
    },
    {
      key: 'lastGenerated',
      header: tLibrary('columns.lastGenerated'),
      cell: (row) => {
        const at = lastGeneratedAt(row.lastVersion);
        return at ? <DateTime iso={at} /> : tLibrary('never');
      },
    },
    {
      key: 'status',
      header: tLibrary('columns.status'),
      cell: (row) => (
        <CatalogStatusBadge
          status={rowStatus(row.lastVersion)}
          progress={row.lastVersion?.progress}
        />
      ),
    },
    {
      key: 'actions',
      header: tLibrary('columns.actions'),
      cell: (row) => {
        const can = rowActions(row.lastVersion);
        return (
          <div className="reih-row-actions">
            <button
              type="button"
              disabled={!can.canDownload}
              aria-label={tLibrary('downloadLabel', { title: row.title })}
              onClick={() => void download(row)}
            >
              {tLibrary('download')}
            </button>
            <button
              type="button"
              disabled={!can.canGenerate || busy === row.id}
              aria-busy={busy === row.id}
              aria-label={tLibrary(`${can.generateLabel}Label`, { title: row.title })}
              onClick={() => void generate(row)}
            >
              {tLibrary(can.generateLabel)}
            </button>
            <button
              type="button"
              aria-label={tLibrary('moreLabel', { title: row.title })}
              aria-haspopup="dialog"
              onClick={() => {
                setNotice(null);
                setMenuFor(row);
              }}
            >
              <span aria-hidden="true">⋯</span>
            </button>
          </div>
        );
      },
    },
  ];

  const searched = q !== '';
  return (
    <>
      <form method="post" className="reih-toolbar" role="search" onSubmit={search}>
        <TextField
          label={tLibrary('search')}
          type="search"
          placeholder={tLibrary('searchHint')}
          maxLength={200}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
        />
        <button type="submit">{tLibrary('searchButton')}</button>
      </form>
      <p ref={noticeRef} tabIndex={-1} role="status" className="reih-status-notice">
        {notice?.tone === 'status' ? notice.text : null}
      </p>
      {notice?.tone === 'error' && (
        <div role="alert" className="reih-alert" data-tone="error">
          {notice.text}
        </div>
      )}
      {!searched && total === 0 && !list.isPlaceholderData ? (
        <section className="reih-card reih-catalog-empty">
          <h2>{tLibrary('empty')}</h2>
          <p className="reih-muted">{tLibrary('emptyBody')}</p>
          <Link href="/map" className="reih-button-link">
            {tLibrary('goToMap')}
          </Link>
        </section>
      ) : (
        <DataTable
          caption={t('title')}
          hideCaption
          columns={columns}
          rows={list.data?.items}
          rowKey={(row) => row.id}
          pending={list.isPending}
          error={list.data ? null : list.error}
          onRetry={() => void list.refetch()}
          empty={tLibrary('noMatch')}
          server={{ page, total: total ?? 0, onPage: setPage }}
        />
      )}
      <MoreActions
        catalog={menuFor}
        onClose={() => setMenuFor(null)}
        onRename={(row) => setRenaming(row)}
        onDuplicate={(row) => setDuplicating(row)}
        onDelete={(row) => setDeleting(row)}
      />
      <RenameCatalogDialog
        catalog={renaming}
        onClose={() => setRenaming(null)}
        onRenamed={(saved) =>
          announce({
            tone: 'status',
            text: tLibrary.rich('renamed', { title: saved.title, ...userTags }),
          })
        }
      />
      <DuplicateCatalogDialog
        catalog={duplicating}
        onClose={() => setDuplicating(null)}
        onDuplicated={(copy) => {
          setPage(1);
          announce({
            tone: 'status',
            text: tLibrary.rich('duplicated', { title: copy.title, ...userTags }),
          });
        }}
      />
      <DeleteCatalogDialog
        catalog={deleting}
        onClose={() => setDeleting(null)}
        onDeleted={(title) =>
          announce({ tone: 'status', text: tLibrary.rich('deleted', { title, ...userTags }) }, true)
        }
      />
    </>
  );
}

/**
 * Rename, duplicate and delete of one row (reference 09's "⋯" menu). A small modal dialog rather
 * than a menu under the button: the table scrolls inside its box, which would cut a menu off.
 */
function MoreActions({
  catalog,
  onClose,
  onRename,
  onDuplicate,
  onDelete,
}: {
  catalog: CatalogSummary | null;
  onClose: () => void;
  onRename: (catalog: CatalogSummary) => void;
  onDuplicate: (catalog: CatalogSummary) => void;
  onDelete: (catalog: CatalogSummary) => void;
}) {
  const t = useTranslations('catalogs.library');
  const choose = (action: (row: CatalogSummary) => void) => () => {
    if (!catalog) return;
    onClose();
    action(catalog);
  };
  return (
    <Dialog
      open={catalog !== null}
      onClose={onClose}
      title={catalog ? t('moreLabel', { title: catalog.title }) : t('more')}
    >
      <div className="reih-menu-list">
        <button type="button" onClick={choose(onRename)}>
          {t('rename')}
        </button>
        <button type="button" onClick={choose(onDuplicate)}>
          {t('duplicate')}
        </button>
        <button type="button" className="reih-danger" onClick={choose(onDelete)}>
          {t('delete')}
        </button>
      </div>
    </Dialog>
  );
}
