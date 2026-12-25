import { describe, expect, it } from 'vitest';
import {
  EMPTY_SEARCH,
  type SaidPrice,
} from '../../../src/policies/assistant/conversation.policy.js';
import {
  mayBeOldPounds,
  raisedRange,
  toDisplayRange,
  toSypRange,
} from '../../../src/policies/assistant/price.policy.js';
import {
  nextProviderDay,
  providerDay,
  userDay,
} from '../../../src/policies/assistant/limits.policy.js';
import { quarterText, unitFilter } from '../../../src/policies/assistant/unit-filter.policy.js';

const price = (over: Partial<SaidPrice>): SaidPrice => ({
  min: null,
  max: null,
  unit: 'UNSPECIFIED',
  currency: 'SYP',
  ...over,
});
const TYPES = [
  { id: 'a', code: 'apartment' },
  { id: 'g', code: 'garden_apartment' },
  { id: 'r', code: 'roof_apartment' },
  { id: 'v', code: 'villa' },
];
const LAYOUTS = [0, 1, 2, 3, 6, 8].map((bedrooms) => ({ id: `${bedrooms}br`, bedrooms }));
const ANY = { min: null, max: null };

describe('BR-03 the price of a question in SYP', () => {
  it('stays as said in new pounds, and is a hundredth in old ones', () => {
    expect(toSypRange(price({ max: 30_000_000 }), null)).toEqual({ min: null, max: '30000000' });
    expect(toSypRange(price({ max: 3_500_000_050, unit: 'OLD_POUND' }), null).max).toBe(
      '35000000.5',
    );
  });

  it('is converted exactly with the rate, with no float', () => {
    expect(toSypRange(price({ min: 100_000, max: 200_000, currency: 'EUR' }), '140.1234')).toEqual({
      min: '14012340',
      max: '28024680',
    });
  });

  it('is nothing when no price was said', () => {
    expect(toSypRange(null, null)).toEqual(ANY);
  });

  it('for the map: in the display currency, the maximum rounded up and the minimum down', () => {
    expect(toDisplayRange({ min: '100', max: '100' }, '3')).toEqual({ min: '33.33', max: '33.34' });
    expect(toDisplayRange({ min: null, max: '35000000.5' }, null)).toEqual({
      min: null,
      max: '35000000.5',
    });
  });

  it('FR-AIA-03 the maximum is raised by 20%, the minimum stays', () => {
    expect(raisedRange({ min: '10', max: '30000000' })).toEqual({ min: '10', max: '36000000' });
    expect(raisedRange({ min: '10', max: null })).toBeNull();
  });
});

describe('an amount that may be in old pounds', () => {
  it('is more than ten times the highest price', () => {
    expect(mayBeOldPounds(price({ max: 1_000_000_001 }), '100000000')).toBe(true);
    expect(mayBeOldPounds(price({ min: 1_000_000_001 }), '100000000')).toBe(true);
    expect(mayBeOldPounds(price({ max: 1_000_000_000 }), '100000000')).toBe(false);
  });

  it('is not asked about when the unit or another currency was said, or there is no price', () => {
    const much = 9_000_000_000;
    expect(mayBeOldPounds(price({ max: much, unit: 'NEW_POUND' }), '1')).toBe(false);
    expect(mayBeOldPounds(price({ max: much, unit: 'OLD_POUND' }), '1')).toBe(false);
    expect(mayBeOldPounds(price({ max: much, currency: 'EUR' }), '1')).toBe(false);
    expect(mayBeOldPounds(price({ max: much }), null)).toBe(false);
    expect(mayBeOldPounds(null, '1')).toBe(false);
  });
});

describe('FR-AIA-01 what content is asked for', () => {
  const filter = (search: Partial<typeof EMPTY_SEARCH>) =>
    unitFilter({ ...EMPTY_SEARCH, ...search }, ANY, TYPES, LAYOUTS);

  it('«شقة» is the three kinds of apartment; a villa is a villa', () => {
    expect(filter({ propertyType: 'apartment' })?.unit.propertyTypeIds).toEqual(['a', 'g', 'r']);
    expect(filter({ propertyType: 'roof_apartment' })?.unit.propertyTypeIds).toEqual(['r']);
    expect(filter({ propertyType: 'villa' })?.unit.propertyTypeIds).toEqual(['v']);
  });

  it('FR-FLT-07 bedrooms become layouts, and six means six or more', () => {
    const layouts = (bedroomsMin: number | null, bedroomsMax: number | null) =>
      filter({ bedroomsMin, bedroomsMax })?.unit.layoutIds;
    expect(layouts(0, 0)).toEqual(['0br']);
    expect(layouts(3, null)).toEqual(['3br', '6br', '8br']);
    expect(layouts(null, 2)).toEqual(['0br', '1br', '2br']);
    expect(layouts(6, 6)).toEqual(['6br', '8br']);
  });

  it('is nothing when no reference item fits, instead of everything', () => {
    expect(filter({ propertyType: 'castle' })).toBeNull();
    expect(filter({ bedroomsMin: 4, bedroomsMax: 5 })).toBeNull();
    expect(filter({})).not.toBeNull();
  });

  it('"in 2027" is its four quarters, "by 2027" everything before too', () => {
    const y2027 = { year: 2027, quarter: null };
    expect(filter({ handoverFrom: y2027, handoverTo: y2027 })?.handover).toEqual({
      from: 2027 * 4,
      to: 2027 * 4 + 3,
      ready: false,
    });
    expect(filter({ handoverTo: { year: 2028, quarter: 2 } })?.handover).toEqual({
      from: null,
      to: 2028 * 4 + 1,
      ready: false,
    });
    expect([quarterText(y2027, 1), quarterText(y2027, 4), quarterText(null, 1)]).toEqual([
      '2027Q1',
      '2027Q4',
      null,
    ]);
  });
});

describe('FR-AIA-07 the days that limits are counted in', () => {
  it('a user has the calendar day of Syria', () => {
    expect(userDay(new Date('2026-12-24T20:59:59Z'))).toBe('2026-12-24');
    expect(userDay(new Date('2026-12-24T21:00:00Z'))).toBe('2026-12-25');
  });

  it("the provider's day starts at midnight in California, in winter and in summer", () => {
    expect(providerDay(new Date('2026-12-24T07:59:59Z'))).toBe('2026-12-23');
    expect(providerDay(new Date('2026-12-24T08:00:00Z'))).toBe('2026-12-24');
    expect(providerDay(new Date('2027-07-01T07:00:00Z'))).toBe('2027-07-01');
  });
});

describe('FR-AIA-07 when the provider counts anew', () => {
  it('is midnight in California: 11:00 in Syria in winter, 10:00 in summer', () => {
    const next = (iso: string) => nextProviderDay(new Date(iso)).toISOString();
    expect(next('2026-12-24T21:00:00Z')).toBe('2026-12-25T08:00:00.000Z');
    expect(next('2026-12-25T07:59:59Z')).toBe('2026-12-25T08:00:00.000Z');
    expect(next('2026-12-25T08:00:00Z')).toBe('2026-12-26T08:00:00.000Z');
    expect(next('2026-07-01T12:00:00Z')).toBe('2026-07-02T07:00:00.000Z');
  });
});
