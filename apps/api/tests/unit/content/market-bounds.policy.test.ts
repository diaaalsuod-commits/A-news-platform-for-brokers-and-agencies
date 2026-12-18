import { describe, expect, it } from 'vitest';
import {
  isInsideMarket,
  MARKET_BOUNDS,
} from '../../../src/policies/content/market-bounds.policy.js';

type Place = [name: string, lng: number, lat: number];

/** The centers the reference seed gives the 14 governorates (content.seeder.ts). */
const SEEDED_GOVERNORATES: Place[] = [
  ['Damascus', 36.2919, 33.5132],
  ['Rural Damascus', 36.4, 33.57],
  ['Aleppo', 37.1343, 36.2021],
  ['Homs', 36.7234, 34.7308],
  ['Hama', 36.7578, 35.1318],
  ['Latakia', 35.7804, 35.5317],
  ['Tartus', 35.8866, 34.889],
  ['Idlib', 36.6339, 35.9306],
  ['Daraa', 36.1063, 32.6189],
  ['As-Suwayda', 36.5662, 32.709],
  ['Quneitra', 35.8247, 33.1259],
  ['Deir ez-Zor', 40.1408, 35.3359],
  ['Raqqa', 39.013, 35.9528],
  ['Al-Hasakah', 40.748, 36.5024],
];
/** In the north-west, longitude and latitude are close enough for both orders to be in the box. */
const INSIDE_BOTH_WAYS = ['Aleppo', 'Latakia', 'Idlib'];

describe('Syria bounding box', () => {
  it('FR-LOC-04 the box is 35.5 to 42.5 east and 32.2 to 37.4 north', () => {
    expect(MARKET_BOUNDS).toEqual({ west: 35.5, east: 42.5, south: 32.2, north: 37.4 });
  });

  it.each(SEEDED_GOVERNORATES)('FR-LOC-04 the seeded center of %s is inside', (_name, lng, lat) => {
    expect(isInsideMarket({ lng, lat })).toBe(true);
  });

  it.each(SEEDED_GOVERNORATES.filter(([name]) => !INSIDE_BOTH_WAYS.includes(name)))(
    'FR-DAT-03 the center of %s with lng and lat swapped falls outside and is refused',
    (_name, lng, lat) => {
      expect(isInsideMarket({ lng: lat, lat: lng })).toBe(false);
    },
  );

  it('the limit of a box: a swapped pair of the north-west still falls inside it', () => {
    // Recorded in docs/decisions.md (S6): the operator picks the point on the map and sees the marker.
    for (const [name, lng, lat] of SEEDED_GOVERNORATES) {
      const swapped = isInsideMarket({ lng: lat, lat: lng });
      expect(swapped, name).toBe(INSIDE_BOTH_WAYS.includes(name));
    }
  });

  it('FR-LOC-04 the edges are inside and a point just past each edge is outside', () => {
    const { west, east, south, north } = MARKET_BOUNDS;
    expect(isInsideMarket({ lng: west, lat: south })).toBe(true);
    expect(isInsideMarket({ lng: east, lat: north })).toBe(true);
    for (const point of [
      { lng: west - 0.01, lat: 35 },
      { lng: east + 0.01, lat: 35 },
      { lng: 38, lat: south - 0.01 },
      { lng: 38, lat: north + 0.01 },
    ]) {
      expect(isInsideMarket(point), JSON.stringify(point)).toBe(false);
    }
  });

  it('FR-LOC-04 places outside Syria are refused', () => {
    for (const [name, lng, lat] of [
      ['Amman', 35.9283, 31.9539],
      ['Baghdad', 44.3661, 33.3152],
      ['Nicosia', 33.3823, 35.1856],
      ['Ankara', 32.8597, 39.9334],
      ['Null Island', 0, 0],
      ['London', -0.1276, 51.5072],
    ] as Place[]) {
      expect(isInsideMarket({ lng, lat }), name).toBe(false);
    }
  });

  it('a box is not the border: a neighbouring town inside the box still passes', () => {
    // Baalbek, Lebanon. Only a boundary polygon could refuse it.
    expect(isInsideMarket({ lng: 36.2181, lat: 34.0047 })).toBe(true);
  });

  it('refuses values that are not finite numbers', () => {
    expect(isInsideMarket({ lng: Number.NaN, lat: 35 })).toBe(false);
    expect(isInsideMarket({ lng: 36, lat: Number.POSITIVE_INFINITY })).toBe(false);
  });
});
