'use client';

import {
  type MeResponse,
  mapFilterOptionsResponseSchema,
  mapProjectsResponseSchema,
} from '@reih/contracts';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useApi } from '../../api/hooks';
import { useIsPhone } from '../../hooks/use-is-phone';
import { localName } from '../../utils/names';
import { AuthGate, TopbarControls } from '../../components/shell';
import { readTab, writeTab } from '../../utils/tab-storage';
import { ltrMarkup } from '../../components/text';
import {
  ExploreMap,
  type ExploreMapHandle,
  type MapLoadState,
  type MarkerText,
} from './explore-map';
import {
  activeCount,
  compactSyp,
  type DisplayPrefs,
  MARKET_START_VIEW,
  EMPTY_FILTERS,
  EXPLORE_STORAGE_KEY,
  type ExploreFilters,
  filterSearch,
  type MapView,
  parseState,
  clearPrice,
  serializeState,
  toggled,
} from '../../view-models/explore-model';
import { mapFilters, mapViewOf } from '../../view-models/assistant-model';
import { MapAssistant } from '../assistant/assistant';
import { FilterBar } from './filter-bar';
import { PreferenceButtons } from './preference-buttons';
import type { OpenProject, ProjectTab } from '../../view-models/project-model';
import { type PanelProject, ProjectPanel } from '../project/project-panel';
import { SearchBox } from './search-box';

/** FR-MAP-01 to FR-MAP-04, FR-FLT-01 to FR-FLT-09: the Broker's map explorer (reference 05). */
export function MapExplorerScreen() {
  return (
    <AuthGate roles={['broker', 'agency_admin']} fullBleed>
      {(me) => <MapExplorer me={me} />}
    </AuthGate>
  );
}

/** FR-FLT-01: a picked project is shown close enough to tell it from its neighbours. */
const PROJECT_ZOOM = 15;
/** A picked district: the whole district on screen, roughly. */
const DISTRICT_ZOOM = 13;

function MapExplorer({ me }: { me: MeResponse }) {
  const t = useTranslations('explore');
  const locale = useLocale();
  const api = useApi();
  const prefs: DisplayPrefs = useMemo(
    () => ({ currency: me.preferences.currency }),
    [me.preferences.currency],
  );
  const [initial] = useState(() => parseState(readTab(EXPLORE_STORAGE_KEY), prefs));
  const [filters, setFilters] = useState<ExploreFilters>(initial.filters);
  const [area, setArea] = useState<{ view: MapView; bbox: string } | null>(null);
  const [mapState, setMapState] = useState<MapLoadState>('loading');
  const [attempt, setAttempt] = useState(0);
  /** The open project card, its tab and, on a phone, whether it is full screen. */
  const [open, setOpen] = useState<OpenProject | null>(initial.project);
  /** A card the user opened takes the focus; one that comes back with the page does not. */
  const [opened, setOpened] = useState(false);
  const selectedId = open?.id ?? null;
  /** The pin that gets the focus once the card has closed (change H). */
  const closedId = useRef<string | null>(null);
  /** A project picked in search: what the panel shows until the map has the project too. */
  const [picked, setPicked] = useState<PanelProject | null>(null);
  const mapRef = useRef<ExploreMapHandle>(null);
  const region = useRef<HTMLElement>(null);
  const phone = useIsPhone();

  // Answer 9: the filters, the view and the open card are kept for this tab only, never in the
  // address; a language switch reads them back (SRS 3.1).
  useEffect(() => {
    writeTab(
      EXPLORE_STORAGE_KEY,
      serializeState({ filters, view: area?.view ?? initial.view, project: open }, prefs),
    );
  }, [filters, area, open, prefs, initial.view]);

  const selectProject = (id: string) => {
    setOpened(true);
    setOpen((current) =>
      current?.id === id ? current : { id, tab: 'information', unitId: null, full: false },
    );
  };

  /** FR-AIA-01: a unit, a project or its Seller tab from the assistant; the map does not move (FR-PRJ-01). */
  const openCard = (project: PanelProject, tab: ProjectTab, unitId: string | null = null) => {
    setPicked(project);
    setOpened(true);
    setOpen({ id: project.id, tab, unitId, full: phone });
    // A card that is already there takes the focus only when it is given.
    if (open?.id === project.id) {
      document.querySelector<HTMLElement>('.reih-project-panel h2')?.focus();
    }
  };

  const search = filterSearch(filters, prefs);
  const projects = useQuery({
    // Change E: the language is in the key, so a language switch reloads the names.
    queryKey: ['explore', 'projects', locale, area?.bbox, search],
    queryFn: ({ signal }) =>
      api.get(`/map/projects?bbox=${encodeURIComponent(area!.bbox)}${search ? `&${search}` : ''}`, {
        schema: mapProjectsResponseSchema,
        signal,
      }),
    enabled: area !== null,
    // The markers on screen stay while the next view loads.
    placeholderData: keepPreviousData,
  });

  // FR-FLT-02, FR-FLT-03, FR-FLT-07: the choices of the filters, loaded once for the page.
  const options = useQuery({
    queryKey: ['explore', 'filter-options'],
    queryFn: ({ signal }) =>
      api.get('/map/filter-options', { schema: mapFilterOptionsResponseSchema, signal }),
  });

  const text: MarkerText = useMemo(
    () => ({
      cluster: (count) => ({
        text: String(count),
        label: t('marker.cluster', { count }),
      }),
      project: (item) => {
        const amount = item.minPriceSyp ? compactSyp(item.minPriceSyp) : null;
        const price = amount ? t.markup('marker.price', { amount, ...ltrMarkup }) : '';
        if (item.stage === 'upcoming') {
          return { text: '', label: t('marker.upcoming', { name: item.name }) };
        }
        if (!amount) return { text: '', label: t('marker.noPrice', { name: item.name }) };
        return {
          text: price,
          label: t.markup('marker.project', { name: item.name, price, ...ltrMarkup }),
        };
      },
    }),
    [t],
  );

  // FR-MAP-02: what the map or the search knows of the project, shown until its card has loaded.
  const known: PanelProject | null = useMemo(() => {
    if (selectedId === null) return null;
    const feature = projects.data?.features.find((item) => item.properties.id === selectedId);
    if (feature) return feature.properties;
    return picked?.id === selectedId ? picked : null;
  }, [selectedId, projects.data, picked]);

  const closePanel = () => {
    closedId.current = selectedId;
    setOpen(null);
  };

  // Change H: the focus goes back to the project's pin; the view does not move. After the card has
  // left the page, since a full-screen card keeps the focus inside while it is there.
  useEffect(() => {
    const id = closedId.current;
    if (selectedId !== null || id === null) return;
    closedId.current = null;
    if (!mapRef.current?.focusProject(id)) {
      document.querySelector<HTMLElement>('.reih-explore-canvas')?.focus();
    }
  }, [selectedId]);

  const total = projects.data?.total;
  const failed = projects.isError && !projects.isPlaceholderData;
  const loading = mapState === 'loading' || (area !== null && projects.isFetching);
  const filtered = activeCount(filters) > 0;

  return (
    <>
      <TopbarControls>
        <SearchBox
          onProject={(project) => {
            // FR-FLT-01: the map centres on the project and selects it.
            const zoom = Math.max(area?.view.zoom ?? 0, PROJECT_ZOOM);
            mapRef.current?.centerOn(project.location.lng, project.location.lat, zoom);
            setPicked({
              id: project.id,
              name: localName(project, locale),
              stage: project.stage,
              minPriceSyp: null,
            });
            selectProject(project.id);
          }}
          onDistrict={(district) => {
            // FR-FLT-01: the map moves to the district.
            mapRef.current?.centerOn(district.center.lng, district.center.lat, DISTRICT_ZOOM);
          }}
          onDeveloper={(developer) => {
            // Answer 3: the developer joins the developer filter; the view does not move.
            setFilters((current) => ({
              ...current,
              developerIds: toggled(current.developerIds, developer.id, true),
            }));
          }}
        />
        <PreferenceButtons
          me={me}
          // Answer 8: a price typed in the old currency no longer means the same.
          onCurrencyChanged={() => setFilters(clearPrice)}
        />
      </TopbarControls>
      <h1 className="reih-visually-hidden">{t('title')}</h1>
      <div className="reih-explore">
        <FilterBar
          filters={filters}
          onChange={setFilters}
          options={options.data}
          optionsError={options.error}
          onRetryOptions={() => void options.refetch()}
          prefs={prefs}
          bbox={area?.bbox ?? null}
          total={total}
          priceFilter={projects.data?.priceFilter}
        />
        <section
          ref={region}
          className="reih-explore-map"
          aria-label={t('region')}
          aria-busy={loading}
        >
          <p className="reih-visually-hidden" aria-live="polite">
            {total === undefined ? '' : t('liveCount', { count: total })}
          </p>
          <ExploreMap
            ref={mapRef}
            initialView={initial.view ?? MARKET_START_VIEW}
            features={projects.data?.features}
            selectedId={selectedId}
            text={text}
            onSelect={selectProject}
            onView={(view, bbox) => setArea({ view, bbox })}
            onState={setMapState}
            attempt={attempt}
          />
          <div className="reih-map-zoom">
            <button
              type="button"
              aria-label={t('zoomIn')}
              onClick={() => mapRef.current?.zoomBy(1)}
            >
              +
            </button>
            <button
              type="button"
              aria-label={t('zoomOut')}
              onClick={() => mapRef.current?.zoomBy(-1)}
            >
              −
            </button>
          </div>
          <Legend />
          <MapAssistant
            userId={me.user.id}
            prefs={prefs}
            links={{
              onUnit: ({ project, unitId }) =>
                openCard({ ...project, minPriceSyp: null }, 'units', unitId),
              onProject: ({ id, name }, tab) =>
                openCard({ id, name, stage: undefined, minPriceSyp: null }, tab),
              onMap: (map) => {
                const box = region.current?.getBoundingClientRect();
                const view = mapViewOf(map, Math.min(box?.width ?? 0, box?.height ?? 0));
                setFilters(mapFilters(map));
                mapRef.current?.centerOn(view.lng, view.lat, view.zoom);
              },
            }}
          />
          {open && (
            <ProjectPanel
              open={open}
              known={known}
              prefs={prefs}
              takeFocus={opened}
              onChange={setOpen}
              onClose={closePanel}
            />
          )}
          {mapState === 'error' ? (
            <div className="reih-map-state" role="alert">
              <b>{t('state.mapError')}</b>
              <span>{t('state.errorHint')}</span>
              <button
                type="button"
                className="reih-primary"
                onClick={() => setAttempt((count) => count + 1)}
              >
                {t('state.retry')}
              </button>
            </div>
          ) : failed ? (
            <div className="reih-map-state" role="alert">
              <b>{t('state.dataError')}</b>
              <span>{t('state.errorHint')}</span>
              <button
                type="button"
                className="reih-primary"
                onClick={() => void projects.refetch()}
              >
                {t('state.retry')}
              </button>
            </div>
          ) : total === 0 && !loading ? (
            <div className="reih-map-state">
              <b>{filtered ? t('state.noMatch') : t('state.noProjects')}</b>
              <span>{filtered ? t('state.noMatchHint') : t('state.noProjectsHint')}</span>
              {filtered && (
                <button
                  type="button"
                  className="reih-primary"
                  onClick={() => setFilters(EMPTY_FILTERS)}
                >
                  {t('state.clearAll')}
                </button>
              )}
            </div>
          ) : null}
          {loading && mapState !== 'error' && !failed && (
            <p className="reih-map-loading" role="status">
              <span className="reih-spinner" aria-hidden="true" />
              {t('state.loading')}
            </p>
          )}
        </section>
      </div>
    </>
  );
}

/** What the markers mean (reference 05). */
function Legend() {
  const t = useTranslations('explore.legend');
  return (
    <ul className="reih-map-legend" aria-label={t('title')}>
      <li>
        <span className="reih-legend-pin" aria-hidden="true" />
        {t('project')}
      </li>
      <li>
        <span className="reih-legend-upcoming" aria-hidden="true" />
        {t('upcoming')}
      </li>
      <li>
        <span className="reih-legend-cluster" aria-hidden="true" />
        {t('cluster')}
      </li>
    </ul>
  );
}
