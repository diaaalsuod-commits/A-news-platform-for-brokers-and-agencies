import type * as MapLibre from 'maplibre-gl';

export type MapLibreModule = typeof MapLibre;

let loading: Promise<MapLibreModule> | null = null;

/**
 * MapLibre 6 starts its workers from maplibre-gl-worker.mjs beside its own file
 * (new URL('./maplibre-gl-worker.mjs', import.meta.url)). Bundled by Next, its own file is a chunk
 * under /_next/static/chunks/ with no worker beside it, so the request answered 404 and every map
 * logged "Worker failed to load" and drew no tiles. This new URL(…, import.meta.url) makes the
 * bundler copy the worker file and give its served address, which setWorkerUrl hands to MapLibre
 * (docs/decisions.md, 2026-12-05).
 */
function workerUrl(): string {
  return new URL('maplibre-gl/dist/maplibre-gl-worker.mjs', import.meta.url).href;
}

/**
 * maplibre-gl and its stylesheet, fetched only when a map is shown (P4.4 rule 3): no page without
 * a map downloads them. A static import of maplibre-gl is refused by the lint rule in
 * packages/config/eslint/base.mjs; this dynamic import is the only way in. A failed load is
 * forgotten, so Retry fetches again.
 */
export function loadMapLibre(): Promise<MapLibreModule> {
  loading ??= Promise.all([import('maplibre-gl'), import('maplibre-gl/dist/maplibre-gl.css')]).then(
    ([module]) => {
      module.setWorkerUrl(workerUrl());
      return module;
    },
    (error: unknown) => {
      loading = null;
      throw error;
    },
  );
  return loading;
}
