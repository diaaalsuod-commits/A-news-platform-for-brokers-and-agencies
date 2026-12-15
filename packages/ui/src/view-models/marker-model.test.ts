import type { MapProjectFeature } from '@reih/contracts';
import { describe, expect, it } from 'vitest';
import {
  clusterSize,
  clusterZoom,
  diffMarkers,
  type MarkerItem,
  markerItems,
  projectLook,
  type SourceFeature,
} from './marker-model';

const A = '00000000-0000-4000-8000-00000000000a';
const B = '00000000-0000-4000-8000-00000000000b';

const project = (
  id: string,
  lng: number,
  lat: number,
  patch: Partial<MapProjectFeature['properties']> = {},
): MapProjectFeature => ({
  type: 'Feature',
  geometry: { type: 'Point', coordinates: [lng, lat] },
  properties: {
    id,
    name: `Project ${id.slice(-1)}`,
    stage: 'under_construction',
    minPriceAed: '1450000.00',
    ...patch,
  },
});

const tilePoint = (id: string, lng: number, lat: number): SourceFeature => ({
  geometry: { type: 'Point', coordinates: [lng, lat] },
  properties: { id },
});
const tileCluster = (
  clusterId: number,
  count: number,
  lng: number,
  lat: number,
): SourceFeature => ({
  geometry: { type: 'Point', coordinates: [lng, lat] },
  properties: { cluster: true, cluster_id: clusterId, point_count: count },
});

describe('markers from the clustered source (FR-MAP-02, FR-MAP-03)', () => {
  const byId = new Map([
    [A, project(A, 55.1, 25.1)],
    [B, project(B, 55.2, 25.2, { stage: 'upcoming', minPriceAed: null })],
  ]);

  it('FR-MAP-03 one marker per cluster and per project, even when two tiles return the same one', () => {
    const items = markerItems(
      [
        tileCluster(7, 12, 55.3, 25.3),
        tileCluster(7, 12, 55.3, 25.3),
        tilePoint(A, 55.10001, 25.10001),
        tilePoint(A, 55.10001, 25.10001),
        tilePoint(B, 55.2, 25.2),
      ],
      byId,
    );
    expect(items.map((item) => item.key)).toEqual(['c7', `p${A}`, `p${B}`]);
    expect(items[0]).toMatchObject({ kind: 'cluster', count: 12 });
  });

  it("FR-MAP-02 a project is placed at the API's point with its own name, stage and price", () => {
    const [item] = markerItems([tilePoint(A, 55.10001, 25.10001)], byId);
    expect(item).toMatchObject({
      lng: 55.1,
      lat: 25.1,
      name: 'Project a',
      minPriceAed: '1450000.00',
    });
  });

  it('a point the answer does not hold (an older tile) is left out', () => {
    expect(markerItems([tilePoint('00000000-0000-4000-8000-0000000000ff', 1, 1)], byId)).toEqual(
      [],
    );
  });

  it('BR-06 an upcoming project is the amber diamond, a project with no price a dot', () => {
    expect(projectLook({ stage: 'upcoming', minPriceAed: '1.00' })).toBe('upcoming');
    expect(projectLook({ stage: 'ready', minPriceAed: null })).toBe('dot');
    expect(projectLook({ stage: 'ready', minPriceAed: '900000.00' })).toBe('price');
  });
});

describe('markers updated by id, not recreated (change G)', () => {
  const cluster = (key: string, count: number): MarkerItem => ({
    key,
    kind: 'cluster',
    clusterId: Number(key.slice(1)),
    count,
    lng: 1,
    lat: 1,
  });

  it('change G only new markers are added, changed ones updated, gone ones removed', () => {
    const current = new Map([
      ['c1', cluster('c1', 5)],
      ['c2', cluster('c2', 9)],
      ['c3', cluster('c3', 2)],
    ]);
    const { add, update, remove } = diffMarkers(current, [
      cluster('c1', 5),
      cluster('c2', 10),
      cluster('c4', 3),
    ]);
    expect(add.map((item) => item.key)).toEqual(['c4']);
    expect(update.map((item) => item.key)).toEqual(['c2']);
    expect(remove).toEqual(['c3']);
  });
});

describe('cluster click (FR-MAP-03, change G)', () => {
  it('FR-MAP-03 zooms to where the cluster splits', () => {
    expect(clusterZoom(13, 10, 18)).toBe(13);
  });

  it('change G a cluster that cannot split (same spot) zooms to the maximum and stays', () => {
    expect(clusterZoom(19, 15, 18)).toBe(18);
    expect(clusterZoom(Number.NaN, 15, 18)).toBe(18);
    expect(clusterZoom(18, 18, 18)).toBe(18);
  });

  it('FR-MAP-03 a click always zooms in at least one level while it can', () => {
    expect(clusterZoom(10, 10, 18)).toBe(11);
  });

  it('cluster circles grow with their count, as in reference 05', () => {
    expect([clusterSize(9), clusterSize(24), clusterSize(150)]).toEqual(['sm', 'md', 'lg']);
  });
});
