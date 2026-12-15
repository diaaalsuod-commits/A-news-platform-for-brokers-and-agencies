'use client';

import {
  type MeResponse,
  projectUnitSortValues,
  type ProjectUnit,
  unitStatusValues,
} from '@reih/contracts';
import { useTranslations } from 'next-intl';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { z } from 'zod';
import { type Column, DataTable } from '../../components/data-table';
import { Dialog } from '../../components/dialog';
import { SelectField } from '../../components/forms';
import { Link } from '../../navigation';
import { AuthGate, LoadState, PageHeader, TopbarControls } from '../../components/shell';
import { readTab, writeTab } from '../../utils/tab-storage';
import { Ltr, richTags } from '../../components/text';
import type { DisplayPrefs } from '../../view-models/explore-model';
import { PreferenceButtons } from '../explore/preference-buttons';
import { FreshnessBadge, StageBadges } from './project-badges';
import {
  parseUnitsList,
  serializeUnitsList,
  UNITS_PAGE_SIZE,
  UNITS_STORAGE_KEY,
  type UnitsListState,
  unitsListSearch,
} from '../../view-models/project-model';
import { SellerSection } from './seller-section';
import { UnitCard } from './unit-card';
import { ListRate, UnitArea, UnitPrice, UnitStatusBadge, UnitSummary } from './unit-parts';
import { useReveals } from '../../hooks/use-reveals';
import { useIsPhone } from '../../hooks/use-is-phone';
import { isGone, useProjectCard, useProjectUnits } from '../../hooks/use-project-card';

/** FR-UNT-03, FR-PRJ-08: the full units list of a project, with the unit card beside it. */
export function ProjectUnitsScreen({ projectId }: { projectId: string }) {
  const t = useTranslations('project');
  return (
    <AuthGate roles={['broker', 'agency_admin']} wide>
      {(me) => (
        <>
          <p className="reih-back">
            <Link href="/map">{t('units.back')}</Link>
          </p>
          {z.uuid().safeParse(projectId).success ? (
            <ProjectUnits key={projectId} projectId={projectId} me={me} />
          ) : (
            <Gone />
          )}
        </>
      )}
    </AuthGate>
  );
}

/** BR-08: a project that is not published, or an address that names none. */
function Gone() {
  const t = useTranslations('project');
  return (
    <div role="alert" className="reih-alert" data-tone="info">
      <p>{t('gone')}</p>
    </div>
  );
}

function ProjectUnits({ projectId, me }: { projectId: string; me: MeResponse }) {
  const t = useTranslations('project.units');
  const tStatus = useTranslations('content.projects.units.status');
  const tCount = useTranslations('content.projects.units');
  const tUnits = useTranslations('units');
  const phone = useIsPhone();
  const cardTitleId = useId();
  const table = useRef<HTMLDivElement>(null);
  const prefs: DisplayPrefs = useMemo(
    () => ({ currency: me.preferences.currency, areaUnit: me.preferences.areaUnit }),
    [me.preferences.currency, me.preferences.areaUnit],
  );
  const [list, setList] = useState<UnitsListState>(() =>
    parseUnitsList(readTab(UNITS_STORAGE_KEY), projectId),
  );
  /** A unit chosen here takes the focus; a card that comes back with the page does not. */
  const [chosen, setChosen] = useState(false);
  // FR-CNT-01: gone with this page.
  const reveals = useReveals(projectId);
  const [contactRequest, setContactRequest] = useState(0);

  // SRS 3.1: the sort, the status, the page and the open unit stay after a language switch.
  useEffect(() => {
    writeTab(UNITS_STORAGE_KEY, serializeUnitsList(projectId, list));
  }, [projectId, list]);

  const project = useProjectCard(projectId, prefs);
  const units = useProjectUnits(projectId, unitsListSearch(list), prefs);
  const data = units.data;
  // A new sort or status starts at the first page.
  const change = (next: Partial<UnitsListState>) =>
    setList((current) => ({ ...current, page: 1, ...next }));

  if (isGone(project.error) || isGone(units.error)) return <Gone />;

  const header = project.card ?? data?.project;
  const areaUnit = tUnits(data?.areaUnit ?? prefs.areaUnit);
  const select = (unit: ProjectUnit) => {
    setChosen(true);
    setList((current) => ({ ...current, unitId: unit.id }));
  };
  const unitColumn: Column<ProjectUnit> = {
    key: 'unit',
    header: t('facts.unit'),
    cell: (unit) => (
      <>
        <button
          type="button"
          className="reih-link-button"
          aria-current={unit.id === list.unitId ? 'true' : undefined}
          onClick={() => select(unit)}
        >
          <span className="reih-visually-hidden">{t('facts.unit')} </span>
          <Ltr>{unit.unitNumber}</Ltr>
        </button>
        {phone && (
          <span className="reih-unit-row-note">
            <bdi>{unit.layout.name}</bdi>
            {' · '}
            <UnitSummary unit={unit} areaUnit={data!.areaUnit} />
          </span>
        )}
      </>
    ),
  };
  const priceColumn: Column<ProjectUnit> = {
    key: 'price',
    header: t('facts.price'),
    cell: (unit) => <UnitPrice price={unit.price} />,
  };
  const statusColumn: Column<ProjectUnit> = {
    key: 'status',
    header: t('facts.status'),
    cell: (unit) => <UnitStatusBadge status={unit.status} />,
  };
  // NFR-07: on a phone the facts go under the unit number, so the list fits without scrolling.
  const columns: Column<ProjectUnit>[] = phone
    ? [unitColumn, priceColumn, statusColumn]
    : [
        unitColumn,
        {
          key: 'layout',
          header: t('facts.layout'),
          cell: (unit) => <bdi>{unit.layout.name}</bdi>,
        },
        {
          key: 'floor',
          header: t('facts.floor'),
          cell: (unit) => (unit.floorLabel ? <Ltr>{unit.floorLabel}</Ltr> : '—'),
        },
        {
          key: 'size',
          header: t('facts.size'),
          cell: (unit) => <UnitArea size={unit.size} areaUnit={data!.areaUnit} />,
        },
        {
          key: 'view',
          header: t('facts.view'),
          cell: (unit) => (unit.view ? <bdi>{unit.view}</bdi> : '—'),
        },
        priceColumn,
        {
          key: 'pricePerArea',
          header: t('facts.pricePerArea', { unit: areaUnit }),
          cell: (unit) => (unit.pricePerArea ? <UnitPrice price={unit.pricePerArea} /> : '—'),
        },
        statusColumn,
      ];

  const unitCard = list.unitId !== null && (
    <UnitCard
      key={list.unitId}
      projectId={projectId}
      unitId={list.unitId}
      prefs={prefs}
      heading="h2"
      takeFocus={chosen}
      onContact={() => {
        // On a phone the card is a dialog over the page: it closes first.
        if (phone) setList((current) => ({ ...current, unitId: null }));
        setContactRequest((count) => count + 1);
      }}
    />
  );
  return (
    <>
      <TopbarControls>
        <PreferenceButtons me={me} />
      </TopbarControls>
      <PageHeader
        title={header ? t('listTitle', { name: header.name }) : t('fullList')}
        meta={
          header && (
            <>
              {project.card && (
                <p className="reih-card-place">
                  <bdi>{project.card.developer.name}</bdi> ·{' '}
                  <bdi>{project.card.community.name}</bdi>
                </p>
              )}
              <div className="reih-card-badges">
                <StageBadges stage={header.stage} expectedLaunchDate={header.expectedLaunchDate} />
                {project.card && <FreshnessBadge verification={project.card.verification} />}
              </div>
            </>
          )
        }
      />
      <div className="reih-split">
        <section
          className="reih-split-wide reih-units-list"
          aria-label={t('fullList')}
          aria-busy={units.isFetching}
          ref={table}
          tabIndex={-1}
        >
          <div className="reih-toolbar reih-units-toolbar">
            <SelectField
              label={t('status')}
              value={list.status}
              onChange={(event) =>
                change({ status: event.target.value as UnitsListState['status'] })
              }
            >
              {unitStatusValues.map((status) => (
                <option key={status} value={status}>
                  {tStatus(status)}
                </option>
              ))}
              <option value="all">{t('allStatuses')}</option>
            </SelectField>
            <SelectField
              label={t('sort')}
              value={list.sort}
              onChange={(event) => change({ sort: event.target.value as UnitsListState['sort'] })}
            >
              {projectUnitSortValues.map((sort) => (
                <option key={sort} value={sort}>
                  {t(`sortBy.${sort}`)}
                </option>
              ))}
            </SelectField>
            <button
              type="button"
              aria-label={t('orderLabel', {
                order: t(list.order === 'asc' ? 'ascending' : 'descending'),
              })}
              onClick={() => change({ order: list.order === 'asc' ? 'desc' : 'asc' })}
            >
              {t(list.order === 'asc' ? 'ascending' : 'descending')}
              <span aria-hidden="true">{list.order === 'asc' ? '↑' : '↓'}</span>
            </button>
          </div>
          <div className="reih-units-count">
            <p aria-live="polite">
              {data &&
                data.total > 0 &&
                tCount.rich('count', {
                  count: data.total,
                  ...richTags,
                })}
            </p>
            <ListRate rate={data?.rate ?? null} />
          </div>
          <DataTable
            caption={t('fullList')}
            hideCaption
            columns={columns}
            rows={data?.items}
            rowKey={(unit) => unit.id}
            pending={units.isPending}
            error={data ? null : units.error}
            onRetry={() => {
              table.current?.focus();
              void units.refetch();
            }}
            empty={list.status === 'all' ? t('empty') : t('noMatch')}
            pageSize={UNITS_PAGE_SIZE}
            server={{
              page: list.page,
              total: data?.total ?? 0,
              onPage: (page) => setList((current) => ({ ...current, page })),
            }}
            selectedKey={list.unitId}
          />
        </section>
        <div className="reih-split-narrow reih-stack">
          {!phone && (
            <section className="reih-card reih-units-side" aria-labelledby={cardTitleId}>
              <span id={cardTitleId} className="reih-visually-hidden">
                {t('cardTitle')}
              </span>
              {unitCard || <p className="reih-muted">{t('choose')}</p>}
            </section>
          )}
          <section className="reih-card">
            <LoadState
              pending={project.pending}
              error={project.card ? null : project.error}
              onRetry={() => void project.reload()}
            >
              {project.card && (
                <SellerSection
                  seller={project.card.seller}
                  reveals={reveals}
                  reload={project.reload}
                  focusRequest={contactRequest}
                />
              )}
            </LoadState>
          </section>
        </div>
      </div>
      <Dialog
        open={phone && list.unitId !== null}
        onClose={() => setList((current) => ({ ...current, unitId: null }))}
        title={t('cardTitle')}
        sheet
      >
        {unitCard}
      </Dialog>
    </>
  );
}
