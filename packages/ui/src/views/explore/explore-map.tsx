'use client';

import type { MapProjectFeature } from '@reih/contracts';
import type { GeoJSONSource, Map as MapLibreMap, Marker } from 'maplibre-gl';
import { type Ref, useEffect, useImperativeHandle, useRef } from 'react';
import { loadMapLibre } from '../../map/load-maplibre';
import { MAP_STYLE_URL } from '../../map/tiles';
import { bboxParam, MAX_ZOOM, MIN_ZOOM, type MapView } from '../../view-models/explore-model';
import {
  clusterSize,
  clusterZoom,
  diffMarkers,
  type MarkerItem,
  markerItems,
  projectLook,
  type ProjectMarker,
} from '../../view-models/marker-model';

const SOURCE = 'projects';
/** Change G: one deeper than the deepest map zoom, so a cluster can still stand at MAX_ZOOM. */
const SOURCE_MAX_ZOOM = MAX_ZOOM + 1;
const CLUSTER_RADIUS = 50;
/** Answer: reload 250 ms after the map stops moving. */
const VIEW_DEBOUNCE_MS = 250;

export type MapLoadState = 'loading' | 'ready' | 'error';

/** The texts of the markers, from the page's messages. */
export interface MarkerText {
  cluster: (count: number) => { text: string; label: string };
  project: (item: ProjectMarker) => { text: string; label: string };
}

export interface ExploreMapHandle {
  zoomBy: (delta: number) => void;
  centerOn: (lng: number, lat: number, zoom?: number) => void;
  /** Puts the focus on a project's marker; false when it is not on screen (inside a cluster). */
  focusProject: (id: string) => boolean;
}

interface ShownMarker {
  item: MarkerItem;
  marker: Marker;
  element: HTMLButtonElement;
}

/**
 * FR-MAP-01 to FR-MAP-04: the MapLibre map of the explorer. The projects go into one GeoJSON source
 * with cluster: true; clusters and projects are drawn as HTML buttons placed from that source,
 * kept by id and changed only when they change (change G). Rotation and pitch are off, so the
 * bounds are the rectangle on screen (change F). maplibre-gl is loaded only here
 * (load-maplibre.ts, with its worker fix).
 */
export function ExploreMap({
  ref,
  initialView,
  features,
  selectedId,
  text,
  onSelect,
  onView,
  onState,
  attempt,
}: {
  ref?: Ref<ExploreMapHandle>;
  initialView: MapView;
  features: readonly MapProjectFeature[] | undefined;
  selectedId: string | null;
  text: MarkerText;
  onSelect: (id: string) => void;
  /** The view and its box, at load and 250 ms after each move. */
  onView: (view: MapView, bbox: string) => void;
  onState: (state: MapLoadState) => void;
  /** Changing it builds the map again (Retry after a style that could not load). */
  attempt: number;
}) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibreMap | null>(null);
  const shown = useRef(new Map<string, ShownMarker>());
  const byId = useRef(new Map<string, MapProjectFeature>());
  const ready = useRef(false);
  // The map's handlers are set once; these keep them reading the latest props.
  const latest = useRef({ text, onSelect, onView, onState, selectedId, features });
  latest.current = { text, onSelect, onView, onState, selectedId, features };
  const syncRef = useRef<() => void>(() => undefined);

  useImperativeHandle(ref, () => ({
    zoomBy: (delta) => {
      const current = map.current;
      if (current) current.easeTo({ zoom: current.getZoom() + delta });
    },
    centerOn: (lng, lat, zoom) => {
      const current = map.current;
      if (!current) return;
      current.easeTo({ center: [lng, lat], zoom: zoom ?? current.getZoom() });
    },
    focusProject: (id) => {
      const entry = shown.current.get(`p${id}`);
      if (!entry) return false;
      entry.element.focus();
      return true;
    },
  }));

  useEffect(() => {
    let cancelled = false;
    let created: MapLibreMap | null = null;
    let viewTimer: ReturnType<typeof setTimeout> | undefined;
    const markers = shown.current;
    ready.current = false;
    latest.current.onState('loading');

    const reportView = () => {
      const current = map.current;
      if (!current) return;
      const center = current.getCenter();
      const bounds = current.getBounds();
      latest.current.onView(
        { lng: center.lng, lat: center.lat, zoom: current.getZoom() },
        bboxParam({
          west: bounds.getWest(),
          south: bounds.getSouth(),
          east: bounds.getEast(),
          north: bounds.getNorth(),
        }),
      );
    };

    loadMapLibre()
      .then((maplibre) => {
        if (cancelled || !container.current) return;
        created = new maplibre.Map({
          container: container.current,
          style: MAP_STYLE_URL,
          center: [initialView.lng, initialView.lat],
          zoom: initialView.zoom,
          minZoom: MIN_ZOOM,
          maxZoom: MAX_ZOOM,
          maxPitch: 0,
          attributionControl: false,
          dragRotate: false,
          pitchWithRotate: false,
          touchPitch: false,
        });
        const current = created;
        map.current = current;
        current.touchZoomRotate.disableRotation();
        current.keyboard.disableRotation();
        current.addControl(new maplibre.AttributionControl({ compact: false }), 'bottom-right');

        const element = (item: MarkerItem): HTMLButtonElement => {
          const button = document.createElement('button');
          button.type = 'button';
          button.addEventListener('click', (event) => {
            event.stopPropagation();
            const entry = markers.get(item.key);
            if (!entry) return;
            if (entry.item.kind === 'project') {
              latest.current.onSelect(entry.item.id);
              return;
            }
            const { clusterId } = entry.item;
            const source = current.getSource<GeoJSONSource>(SOURCE);
            void source
              ?.getClusterExpansionZoom(clusterId)
              .catch(() => MAX_ZOOM)
              .then((zoom) => {
                if (!markers.has(item.key) && !map.current) return;
                current.easeTo({
                  center: [entry.item.lng, entry.item.lat],
                  zoom: clusterZoom(zoom, current.getZoom(), MAX_ZOOM),
                });
              });
          });
          return button;
        };

        const paint = (entry: ShownMarker) => {
          const { item, element: button } = entry;
          // classList, never className: MapLibre's own classes (maplibregl-marker, which places the
          // element absolutely) are on the same element, and losing them stacks the markers.
          button.classList.add('reih-marker');
          button.classList.toggle('reih-cluster', item.kind === 'cluster');
          button.classList.toggle('reih-pin', item.kind !== 'cluster');
          if (item.kind === 'cluster') {
            const { text: label, label: name } = latest.current.text.cluster(item.count);
            button.dataset.size = clusterSize(item.count);
            button.textContent = label;
            button.setAttribute('aria-label', name);
            button.removeAttribute('aria-pressed');
            return;
          }
          const look = projectLook(item);
          const { text: label, label: name } = latest.current.text.project(item);
          button.dataset.look = look;
          button.dataset.projectId = item.id;
          button.textContent = look === 'price' ? label : '';
          button.setAttribute('aria-label', name);
          button.setAttribute('aria-pressed', String(latest.current.selectedId === item.id));
        };

        const sync = () => {
          if (!ready.current || !current.getSource(SOURCE)) return;
          const items = markerItems(current.querySourceFeatures(SOURCE), byId.current);
          const { add, update, remove } = diffMarkers(
            new Map([...markers].map(([key, entry]) => [key, entry.item])),
            items,
          );
          for (const key of remove) {
            const entry = markers.get(key);
            // Keep the focus on the map when the focused marker goes away.
            if (entry && entry.element === document.activeElement) container.current?.focus();
            entry?.marker.remove();
            markers.delete(key);
          }
          for (const item of update) {
            const entry = markers.get(item.key);
            if (!entry) continue;
            entry.item = item;
            entry.marker.setLngLat([item.lng, item.lat]);
            paint(entry);
          }
          for (const item of add) {
            const button = element(item);
            const marker = new maplibre.Marker({ element: button, anchor: 'center' })
              .setLngLat([item.lng, item.lat])
              .addTo(current);
            const entry = { item, marker, element: button };
            markers.set(item.key, entry);
            paint(entry);
          }
          container.current?.setAttribute('data-markers', String(markers.size));
        };
        syncRef.current = () => {
          for (const entry of markers.values()) paint(entry);
          sync();
        };

        let styleLoaded = false;
        current.once('style.load', () => {
          styleLoaded = true;
        });
        current.on('error', () => {
          // A style that cannot be fetched or read: the map cannot work. A tile that fails later
          // leaves the rest of the map usable.
          if (!styleLoaded && !cancelled) latest.current.onState('error');
        });
        current.once('load', () => {
          if (cancelled) return;
          current.addSource(SOURCE, {
            type: 'geojson',
            data: { type: 'FeatureCollection', features: [...(latest.current.features ?? [])] },
            cluster: true,
            clusterRadius: CLUSTER_RADIUS,
            clusterMaxZoom: MAX_ZOOM,
            maxzoom: SOURCE_MAX_ZOOM,
          });
          // An invisible layer, so MapLibre loads the source's tiles for querySourceFeatures.
          current.addLayer({
            id: `${SOURCE}-index`,
            type: 'circle',
            source: SOURCE,
            paint: { 'circle-radius': 0, 'circle-opacity': 0 },
          });
          ready.current = true;
          latest.current.onState('ready');
          reportView();
        });
        current.on('sourcedata', (event) => {
          if (event.sourceId === SOURCE && event.isSourceLoaded) sync();
        });
        current.on('moveend', () => {
          sync();
          clearTimeout(viewTimer);
          viewTimer = setTimeout(reportView, VIEW_DEBOUNCE_MS);
        });
      })
      .catch(() => {
        if (!cancelled) latest.current.onState('error');
      });

    return () => {
      cancelled = true;
      clearTimeout(viewTimer);
      for (const entry of markers.values()) entry.marker.remove();
      markers.clear();
      map.current = null;
      ready.current = false;
      created?.remove();
    };
    // initialView is read once, when the map is built.
  }, [attempt]);

  // New data: the source changes, the markers follow when its tiles are ready.
  useEffect(() => {
    byId.current = new Map((features ?? []).map((feature) => [feature.properties.id, feature]));
    const current = map.current;
    if (!ready.current || !current) return;
    current
      .getSource<GeoJSONSource>(SOURCE)
      ?.setData({ type: 'FeatureCollection', features: [...(features ?? [])] });
  }, [features]);

  // The selected pin and the texts (a language switch) are repainted in place.
  useEffect(() => {
    syncRef.current();
  }, [selectedId, text]);

  return <div ref={container} className="reih-explore-canvas" tabIndex={-1} />;
}
