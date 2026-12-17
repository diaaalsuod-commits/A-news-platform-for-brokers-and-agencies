'use client';

import type {
  CatalogDetail,
  UpdateCatalogItemRequest,
  UpdateCatalogRequest,
} from '@reih/contracts';
import { useTranslations } from 'next-intl';
import { type ReactNode, useLayoutEffect, useRef, useState } from 'react';
import { ApiError } from '../../api/errors';
import { useErrorText } from '../../api/hooks';
import { AuthGate, LoadState } from '../../components/shell';
import { richTags } from '../../components/text';
import { useCatalog, useCatalogActions } from '../../hooks/use-catalogs';
import { Link } from '../../navigation';
import {
  dropItem,
  inOrder,
  type MoveDirection,
  moveItem,
  shownOrder,
} from '../../view-models/catalog-order-model';
import { ListRate } from '../project/unit-parts';
import { RenameCatalogDialog } from './catalog-dialogs';
import {
  type Dragging,
  type ItemCallbacks,
  type LevelOrder,
  moveButtonSelector,
  ProjectItem,
} from './catalog-items';
import { CatalogSettingsPanel } from './catalog-settings';
import { GenerateButton, useGeneration, VersionsPanel } from './catalog-versions';
import { CATALOG_ROLES, userTags } from './parts';

/**
 * FR-CAT-01 to FR-CAT-06 (reference 10): one catalog of the broker, its items grouped by project,
 * their order, plans and notes, the settings and the PDF versions. Another user's catalog, or a
 * deleted one, is "not found" (BR-12).
 */
export function CatalogBuilderScreen({ catalogId }: { catalogId: string }) {
  return (
    <AuthGate roles={CATALOG_ROLES} wide>
      {() => <CatalogBuilder catalogId={catalogId} />}
    </AuthGate>
  );
}

export function CatalogBuilder({ catalogId }: { catalogId: string }) {
  const t = useTranslations('catalogs.builder');
  const catalog = useCatalog(catalogId);
  if (catalog.error instanceof ApiError && catalog.error.status === 404) {
    return (
      <div role="alert" className="reih-alert" data-tone="error">
        <p>{t('notFound')}</p>
        <Link href="/catalogs">{t('backToLibrary')}</Link>
      </div>
    );
  }
  return (
    <LoadState
      pending={catalog.isPending}
      error={catalog.data ? null : catalog.error}
      onRetry={() => void catalog.refetch()}
    >
      {catalog.data && <LoadedBuilder catalog={catalog.data} />}
    </LoadState>
  );
}

/** The builder with Generate and the versions panel, which share one generation state. */
function LoadedBuilder({ catalog }: { catalog: CatalogDetail }) {
  const generation = useGeneration(catalog);
  return (
    <BuilderView
      catalog={catalog}
      generate={<GenerateButton generation={generation} />}
      versions={<VersionsPanel generation={generation} />}
    />
  );
}

type Notice = { tone: 'status' | 'error'; text: ReactNode } | null;

/** The builder with its catalog loaded (exported for its component test). */
export function BuilderView({
  catalog,
  versions,
  generate,
}: {
  catalog: CatalogDetail;
  /** The PDF versions panel (FR-CAT-05, FR-CAT-06). */
  versions?: ReactNode;
  /** The Generate PDF button of the title row. */
  generate?: ReactNode;
}) {
  const t = useTranslations('catalogs');
  const tBuilder = useTranslations('catalogs.builder');
  const errorText = useErrorText();
  const actions = useCatalogActions();
  const [notice, setNotice] = useState<Notice>(null);
  const [renaming, setRenaming] = useState(false);
  const [dragging, setDragging] = useState<Dragging | null>(null);
  // The order just sent, by level ('' is the projects), shown until the reloaded catalog has it.
  const [sent, setSent] = useState<Record<string, string[]>>({});
  const focusAfterMove = useRef<string | null>(null);
  const itemsHeading = useRef<HTMLHeadingElement>(null);

  // NFR-14: after a move with a button, the focus stays on that button in its new place.
  useLayoutEffect(() => {
    if (!focusAfterMove.current) return;
    document.querySelector<HTMLElement>(focusAfterMove.current)?.focus();
    focusAfterMove.current = null;
  });

  const announce = (text: ReactNode) => setNotice({ tone: 'status', text });
  const fail = (error: unknown) => setNotice({ tone: 'error', text: errorText(error) });

  const projectIds = shownOrder(
    catalog.projects.map((project) => project.itemId),
    sent[''] ?? null,
  );
  const projects = inOrder(catalog.projects, projectIds, (project) => project.itemId);

  /** Sends a level's new order (PUT /items/order) and says where the moved item is now. */
  const reorder = async (
    level: string | null,
    ids: string[],
    moved: { itemId: string; name: string },
    focus?: string,
  ) => {
    const key = level ?? '';
    setSent((current) => ({ ...current, [key]: ids }));
    if (focus) focusAfterMove.current = focus;
    setNotice(null);
    try {
      await actions.reorder(catalog.id, { projectItemId: level, itemIds: ids });
      announce(
        tBuilder.rich('moved', {
          name: moved.name,
          position: ids.indexOf(moved.itemId) + 1,
          count: ids.length,
          ...userTags,
        }),
      );
    } catch (error) {
      // 409 ORDER_OUT_OF_DATE: the catalog changed meanwhile; the reload shows its real order.
      fail(error);
    } finally {
      setSent((current) => {
        const next = { ...current };
        delete next[key];
        return next;
      });
    }
  };

  const nameOf = (level: string | null, itemId: string): string => {
    if (level === null) return catalog.projects.find((item) => item.itemId === itemId)?.name ?? '';
    const unit = catalog.projects
      .find((item) => item.itemId === level)
      ?.units.find((item) => item.itemId === itemId);
    return unit ? tBuilder('unitName', { number: unit.unitNumber }) : '';
  };

  const levelOrder = (level: string | null, ids: string[]): LevelOrder => ({
    level,
    ids,
    dragging,
    onDragStart: setDragging,
    onDragEnd: () => setDragging(null),
    onMove: (itemId: string, direction: MoveDirection) => {
      const next = moveItem(ids, itemId, direction);
      if (next) {
        void reorder(
          level,
          next,
          { itemId, name: nameOf(level, itemId) },
          moveButtonSelector(itemId, direction),
        );
      }
    },
    onDrop: (dragged: string, target: string, place: 'before' | 'after') => {
      const next = dropItem(ids, dragged, target, place);
      if (next) void reorder(level, next, { itemId: dragged, name: nameOf(level, dragged) });
    },
  });

  const callbacks: ItemCallbacks = {
    onUpdate: async (itemId: string, body: UpdateCatalogItemRequest, saved: ReactNode) => {
      setNotice(null);
      try {
        await actions.updateItem(catalog.id, itemId, body);
        announce(saved);
      } catch (error) {
        fail(error);
      }
    },
    onRemove: (itemId: string, name: string) => {
      setNotice(null);
      void actions
        .removeItem(catalog.id, itemId)
        .then(() => {
          announce(tBuilder.rich('removed', { name, ...userTags }));
          // The removed item took its buttons with it: the focus goes to the list's heading.
          itemsHeading.current?.focus();
        })
        .catch(fail);
    },
  };

  const saveSettings = async (change: UpdateCatalogRequest) => {
    setNotice(null);
    try {
      await actions.update(catalog.id, change);
      announce(t('settings.saved'));
    } catch (error) {
      fail(error);
      throw error;
    }
  };

  return (
    <div className="reih-catalog-builder">
      <p className="reih-back">
        <Link href="/catalogs">{tBuilder('back')}</Link>
        {' · '}
        <span className="reih-muted" data-counter="items">
          {t.rich('counts', {
            projects: catalog.projectCount,
            units: catalog.unitCount,
            ...richTags,
          })}
        </span>
      </p>
      <div className="reih-page-head">
        <div className="reih-page-title">
          <h1>
            <bdi>{catalog.title}</bdi>
          </h1>
          <p className="reih-muted">
            {catalog.clientName
              ? tBuilder.rich('client', { name: catalog.clientName, ...userTags })
              : tBuilder('noClient')}{' '}
            <button type="button" className="reih-link-button" onClick={() => setRenaming(true)}>
              {tBuilder('rename')}
            </button>
          </p>
        </div>
        {generate && <div className="reih-actions">{generate}</div>}
      </div>
      <p role="status" className="reih-status-notice">
        {notice?.tone === 'status' ? notice.text : null}
      </p>
      {notice?.tone === 'error' && (
        <div role="alert" className="reih-alert" data-tone="error">
          {notice.text}
        </div>
      )}
      <div className="reih-split">
        <div className="reih-split-wide reih-stack">
          <h2 ref={itemsHeading} tabIndex={-1} className="reih-visually-hidden">
            {tBuilder('items')}
          </h2>
          <ListRate rate={catalog.rate} />
          {projects.length === 0 && <p className="reih-empty">{tBuilder('empty')}</p>}
          {projects.map((project, index) => {
            const unitIds = shownOrder(
              project.units.map((unit) => unit.itemId),
              sent[project.itemId] ?? null,
            );
            return (
              <ProjectItem
                key={project.itemId}
                catalogId={catalog.id}
                item={project}
                position={index + 1}
                areaUnit={catalog.areaUnit}
                order={levelOrder(null, projectIds)}
                unitOrder={levelOrder(project.itemId, unitIds)}
                units={inOrder(project.units, unitIds, (unit) => unit.itemId)}
                callbacks={callbacks}
              />
            );
          })}
          <Link href="/map" className="reih-catalog-add-more">
            {tBuilder('addMore')}
          </Link>
        </div>
        <aside className="reih-split-narrow reih-stack">
          <CatalogSettingsPanel settings={catalog.settings} onSave={saveSettings} />
          {versions}
        </aside>
      </div>
      <RenameCatalogDialog
        catalog={renaming ? catalog : null}
        onClose={() => setRenaming(false)}
        onRenamed={(saved) =>
          announce(t.rich('library.renamed', { title: saved.title, ...userTags }))
        }
      />
    </div>
  );
}
