import { describe, expect, it } from 'vitest';
import {
  FILTER_IDS_MAX,
  mapFiltersSchema,
  mapProjectsQuerySchema,
  searchQuerySchema,
} from './explore.js';

const A = '0b0f6f0e-3c58-4a8e-9d2b-0c7a6f3f1a11';
const B = '1c1f6f0e-3c58-4a8e-9d2b-0c7a6f3f1a22';
const BBOX = '36.0,33.2,36.5,33.7';

const parse = (query: Record<string, unknown>) =>
  mapProjectsQuerySchema.safeParse({ bbox: BBOX, ...query });

describe('map query (FR-MAP-04)', () => {
  it('FR-MAP-04 the box is minLng,minLat,maxLng,maxLat', () => {
    expect(parse({}).data?.bbox).toEqual({ minLng: 36, minLat: 33.2, maxLng: 36.5, maxLat: 33.7 });
    expect(parse({ bbox: '-180,-90,180,90' }).success).toBe(true);
    expect(parse({ bbox: '55,25,55,25' }).success).toBe(true);
  });

  it.each([
    ['', 'empty'],
    ['55,25,56', 'three numbers'],
    ['55,25,56,26,1', 'five numbers'],
    ['56,25,55,26', 'west after east'],
    ['55,26,56,25', 'south after north'],
    ['-181,25,56,26', 'longitude out of range'],
    ['55,25,56,91', 'latitude out of range'],
    ['55,25,56,1e1', 'exponent'],
    ['55,25,abc,26', 'text'],
  ])('FR-MAP-04 refuses the box %j (%s)', (bbox) => {
    expect(parse({ bbox }).success).toBe(false);
  });

  it('FR-MAP-04 the box is required', () => {
    expect(mapProjectsQuerySchema.safeParse({}).success).toBe(false);
  });

  it('FR-FLT-02 FR-FLT-03 id lists: comma-separated, repeated keys, or both; empty is none', () => {
    expect(parse({ districtIds: `${A},${B}` }).data?.districtIds).toEqual([A, B]);
    expect(parse({ developerIds: [A, B] }).data?.developerIds).toEqual([A, B]);
    expect(parse({ governorateIds: [`${A},${B}`, A] }).data?.governorateIds).toEqual([A, B, A]);
    expect(parse({ layoutIds: '' }).data?.layoutIds).toEqual([]);
    expect(parse({}).data?.layoutIds).toBeUndefined();
    expect(parse({ districtIds: 'not-a-uuid' }).success).toBe(false);
    expect(parse({ developerIds: Array(FILTER_IDS_MAX + 1).fill(A) }).success).toBe(false);
  });

  it('FR-FLT-04 BR-03 amounts are decimal strings in the display currency, SYP by default', () => {
    const data = parse({ priceMin: '1000000', priceMax: '2500000.50', currency: 'usd' }).data;
    expect(data).toMatchObject({ priceMin: '1000000', priceMax: '2500000.50', currency: 'USD' });
    expect(parse({}).data?.currency).toBe('SYP');
    expect(parse({ priceMin: '1.234' }).success).toBe(false);
    expect(parse({ priceMin: '-1' }).success).toBe(false);
    expect(parse({ priceMin: '1e6' }).success).toBe(false);
    expect(parse({ currency: 'US' }).success).toBe(false);
  });

  it('FR-FLT-04 FR-FLT-07 a minimum above the maximum is refused', () => {
    expect(parse({ priceMin: '3', priceMax: '2' }).success).toBe(false);
    expect(parse({ priceMin: '2', priceMax: '2' }).success).toBe(true);
    expect(parse({ sizeMin: '120', sizeMax: '80.5' }).success).toBe(false);
  });

  it('FR-FLT-05 handover bounds are a year and quarter; Ready is true or false', () => {
    const data = parse({ handoverFrom: '2027Q1', handoverTo: '2028Q4', ready: 'true' }).data;
    expect(data).toMatchObject({
      handoverFrom: { year: 2027, quarter: 1 },
      handoverTo: { year: 2028, quarter: 4 },
      ready: true,
    });
    expect(parse({ handoverFrom: '2027Q5' }).success).toBe(false);
    expect(parse({ handoverFrom: '2027-Q1' }).success).toBe(false);
    expect(parse({ handoverFrom: '2028Q1', handoverTo: '2027Q4' }).success).toBe(false);
    expect(parse({ ready: 'yes' }).success).toBe(false);
  });

  it('FR-FLT-06 FR-FLT-07 stages and sizes; BR-04 a size is in m² and no unit is read', () => {
    const data = parse({ stages: 'upcoming,ready', sizeMin: '80.5', areaUnit: 'sqft' }).data;
    expect(data).toMatchObject({
      stages: ['upcoming', 'ready'],
      sizeMin: '80.5',
    });
    expect(data).not.toHaveProperty('areaUnit');
    expect(parse({ stages: 'launched' }).success).toBe(false);
  });

  it('the filters alone parse without a box (kept by the map screen)', () => {
    expect(mapFiltersSchema.safeParse({ stages: ['upcoming'] }).success).toBe(true);
  });
});

describe('search query (FR-FLT-01)', () => {
  it('FR-FLT-01 suggestions start after 2 characters', () => {
    expect(searchQuerySchema.safeParse({ q: 'ma' }).success).toBe(true);
    expect(searchQuerySchema.safeParse({ q: ' m ' }).success).toBe(false);
    expect(searchQuerySchema.safeParse({ q: 'x'.repeat(101) }).success).toBe(false);
    expect(searchQuerySchema.safeParse({}).success).toBe(false);
  });
});
