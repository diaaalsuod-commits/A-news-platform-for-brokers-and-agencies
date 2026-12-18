import { mapProjectsQuerySchema } from '@reih/contracts';
import { describe, expect, it } from 'vitest';
import {
  appliedPriceFilter,
  hasPriceFilter,
  quarterOrdinal,
  toCriteria,
} from '../../../src/policies/explore/criteria.policy.js';

const A = '0b0f6f0e-3c58-4a8e-9d2b-0c7a6f3f1a11';
const USD = { code: 'USD', sypPerUnit: '3.6725', effectiveDate: '2026-12-01' };

const query = (more: Record<string, unknown> = {}) =>
  mapProjectsQuerySchema.parse({ bbox: '55,25,55.5,25.5', ...more });

describe('toCriteria', () => {
  it('FR-FLT-09 no filter: every group is empty or null', () => {
    expect(toCriteria(query(), null)).toEqual({
      bbox: { minLng: 55, minLat: 25, maxLng: 55.5, maxLat: 25.5 },
      governorateIds: [],
      districtIds: [],
      developerIds: [],
      stages: [],
      handover: null,
      unit: null,
    });
  });

  it('FR-FLT-04 BR-03 a price in SYP is kept as typed', () => {
    const criteria = toCriteria(query({ priceMax: '2000000' }), null);
    expect(criteria.unit).toMatchObject({ priceMinSyp: null, priceMaxSyp: '2000000' });
  });

  it('FR-FLT-04 BR-03 a price in another currency is converted exactly with the rate', () => {
    const criteria = toCriteria(
      query({ priceMin: '100.01', priceMax: '1000000', currency: 'USD' }),
      USD,
    );
    expect(criteria.unit).toMatchObject({ priceMinSyp: '367.286725', priceMaxSyp: '3672500' });
  });

  it('FR-FLT-07 BR-04 a size in ft² becomes m²; in m² it is kept', () => {
    expect(toCriteria(query({ sizeMin: '1076.39', areaUnit: 'sqft' }), null).unit?.sizeMinSqm).toBe(
      '100.0000000000',
    );
    expect(toCriteria(query({ sizeMax: '85.5' }), null).unit?.sizeMaxSqm).toBe('85.5');
  });

  it('BR-09 any unit field makes one unit filter group', () => {
    expect(toCriteria(query({ layoutIds: A }), null).unit).toEqual({
      priceMinSyp: null,
      priceMaxSyp: null,
      propertyTypeIds: [],
      layoutIds: [A],
      sizeMinSqm: null,
      sizeMaxSqm: null,
    });
    expect(toCriteria(query({ layoutIds: '' }), null).unit).toBeNull();
  });

  it('FR-FLT-05 handover bounds become ordinals; Ready alone or with a range', () => {
    expect(toCriteria(query({ handoverFrom: '2027Q1' }), null).handover).toEqual({
      from: 2027 * 4,
      to: null,
      ready: false,
    });
    expect(toCriteria(query({ ready: 'true' }), null).handover).toEqual({
      from: null,
      to: null,
      ready: true,
    });
    expect(toCriteria(query({ ready: 'false' }), null).handover).toBeNull();
    expect(quarterOrdinal({ year: 2028, quarter: 4 })).toBe(2028 * 4 + 3);
  });

  it('FR-FLT-02 FR-FLT-03 FR-FLT-06 lists pass through', () => {
    const criteria = toCriteria(
      query({ governorateIds: A, districtIds: A, developerIds: A, stages: 'upcoming' }),
      null,
    );
    expect(criteria).toMatchObject({
      governorateIds: [A],
      districtIds: [A],
      developerIds: [A],
      stages: ['upcoming'],
    });
  });
});

describe('price filter helpers', () => {
  it('BR-03 the rate is needed only when a price is given', () => {
    expect(hasPriceFilter(query())).toBe(false);
    expect(hasPriceFilter(query({ priceMin: '1' }))).toBe(true);
  });

  it('FR-LOC-01 the applied filter is echoed only for another currency with a price', () => {
    const priced = toCriteria(query({ priceMax: '1000000', currency: 'USD' }), USD);
    expect(appliedPriceFilter(priced, USD)).toEqual({
      currency: 'USD',
      sypPerUnit: '3.6725',
      effectiveDate: '2026-12-01',
      minSyp: null,
      maxSyp: '3672500',
    });
    expect(appliedPriceFilter(toCriteria(query({ priceMax: '1' }), null), null)).toBeNull();
    expect(appliedPriceFilter(toCriteria(query({ layoutIds: A }), USD), USD)).toBeNull();
  });
});
