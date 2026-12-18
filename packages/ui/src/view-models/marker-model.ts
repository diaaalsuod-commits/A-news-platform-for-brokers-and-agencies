import type { MapProjectFeature, ProjectStage } from '@reih/contracts';

/*
 * The HTML markers of the map explorer (FR-MAP-02, FR-MAP-03, change G) as pure functions: what
 * the clustered source holds becomes one marker per cluster or project, deduplicated, and a new
 * set is compared with the markers on screen so only the changes touch the page.
 */

/** A cluster of projects (FR-MAP-03). */
export interface ClusterMarker {
  key: string;
  kind: 'cluster';
  clusterId: number;
  count: number;
  lng: number;
  lat: number;
}

/** One project: a price pill, a dot when it has no price, or the amber diamond when upcoming. */
export interface ProjectMarker {
  key: string;
  kind: 'project';
  id: string;
  name: string;
  stage: ProjectStage;
  minPriceSyp: string | null;
  lng: number;
  lat: number;
}

export type MarkerItem = ClusterMarker | ProjectMarker;

/** What MapLibre's querySourceFeatures gives: GeoJSON-like features with properties. */
export interface SourceFeature {
  geometry: { type: string; coordinates?: unknown };
  properties: Record<string, unknown> | null;
}

const point = (feature: SourceFeature): [number, number] | null => {
  const coordinates = feature.geometry.coordinates;
  if (feature.geometry.type !== 'Point' || !Array.isArray(coordinates)) return null;
  const [lng, lat] = coordinates as unknown[];
  return typeof lng === 'number' && typeof lat === 'number' ? [lng, lat] : null;
};

/**
 * One marker per cluster and per project. A feature near a tile edge comes back from more than one
 * tile, so markers are keyed by cluster id or project id. A project's position and properties come
 * from the API's answer (byId), not from the tile, whose coordinates are rounded to its grid.
 */
export function markerItems(
  features: readonly SourceFeature[],
  byId: ReadonlyMap<string, MapProjectFeature>,
): MarkerItem[] {
  const items = new Map<string, MarkerItem>();
  for (const feature of features) {
    const properties = feature.properties ?? {};
    if (properties.cluster === true || typeof properties.cluster_id === 'number') {
      const clusterId = Number(properties.cluster_id);
      const at = point(feature);
      if (!Number.isFinite(clusterId) || !at) continue;
      const key = `c${clusterId}`;
      if (!items.has(key)) {
        items.set(key, {
          key,
          kind: 'cluster',
          clusterId,
          count: Number(properties.point_count) || 0,
          lng: at[0],
          lat: at[1],
        });
      }
      continue;
    }
    const id = typeof properties.id === 'string' ? properties.id : null;
    const project = id ? byId.get(id) : undefined;
    if (!id || !project || items.has(`p${id}`)) continue;
    const [lng, lat] = project.geometry.coordinates;
    items.set(`p${id}`, {
      key: `p${id}`,
      kind: 'project',
      id,
      name: project.properties.name,
      stage: project.properties.stage,
      minPriceSyp: project.properties.minPriceSyp,
      lng,
      lat,
    });
  }
  return [...items.values()];
}

/** The markers to add, to change and to remove, so unchanged markers stay as they are. */
export function diffMarkers(
  current: ReadonlyMap<string, MarkerItem>,
  next: readonly MarkerItem[],
): { add: MarkerItem[]; update: MarkerItem[]; remove: string[] } {
  const add: MarkerItem[] = [];
  const update: MarkerItem[] = [];
  const keep = new Set<string>();
  for (const item of next) {
    keep.add(item.key);
    const before = current.get(item.key);
    if (!before) add.push(item);
    else if (!sameMarker(before, item)) update.push(item);
  }
  const remove = [...current.keys()].filter((key) => !keep.has(key));
  return { add, update, remove };
}

function sameMarker(a: MarkerItem, b: MarkerItem): boolean {
  if (a.lng !== b.lng || a.lat !== b.lat) return false;
  if (a.kind === 'cluster' && b.kind === 'cluster') return a.count === b.count;
  if (a.kind === 'project' && b.kind === 'project') {
    return a.name === b.name && a.stage === b.stage && a.minPriceSyp === b.minPriceSyp;
  }
  return false;
}

/** How a project is drawn: upcoming first (BR-06), then a price pill, else a plain dot. */
export function projectLook(
  item: Pick<ProjectMarker, 'stage' | 'minPriceSyp'>,
): 'upcoming' | 'price' | 'dot' {
  if (item.stage === 'upcoming') return 'upcoming';
  return item.minPriceSyp === null ? 'dot' : 'price';
}

/**
 * Change G: a cluster click zooms to where it splits, but never past the map's deepest zoom; a
 * cluster of projects on the same spot (or still standing at the deepest zoom) is zoomed to the
 * maximum and keeps its count.
 */
export function clusterZoom(expansionZoom: number, currentZoom: number, maxZoom: number): number {
  const target = Number.isFinite(expansionZoom) ? expansionZoom : maxZoom;
  return Math.min(maxZoom, Math.max(target, Math.min(currentZoom + 1, maxZoom)));
}

/** The size class of a cluster circle, by its count (reference 05: 42 and 50 px). */
export function clusterSize(count: number): 'sm' | 'md' | 'lg' {
  if (count >= 100) return 'lg';
  if (count >= 10) return 'md';
  return 'sm';
}
