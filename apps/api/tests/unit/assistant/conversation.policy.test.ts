import type { AssistantModelOutput } from '@reih/contracts';
import { describe, expect, it } from 'vitest';
import {
  EMPTY_SEARCH,
  mergeSearch,
  type PlaceRef,
  type Search,
  searchByName,
} from '../../../src/policies/assistant/conversation.policy.js';

const mezzeh: PlaceRef = {
  id: '6a1f3c1e-0000-4000-8000-000000000001',
  nameAr: 'المزة',
  nameEn: 'Mezzeh',
  level: 'district',
  governorateId: '6a1f3c1e-0000-4000-8000-000000000002',
  center: { lng: 36.24, lat: 33.5 },
};
const answer = (
  set: AssistantModelOutput['set'],
  more: Partial<AssistantModelOutput> = {},
): AssistantModelOutput => ({
  intent: 'SEARCH_UNITS',
  mode: 'REFINE',
  set,
  clear: [],
  topic: null,
  price_unit: 'UNSPECIFIED',
  price_currency: 'NOT_SAID',
  ...more,
});
const upTo30: Search = {
  ...EMPTY_SEARCH,
  places: [mezzeh],
  propertyType: 'apartment',
  price: { min: null, max: 30_000_000, unit: 'UNSPECIFIED', currency: 'SYP' },
};
const euros: Search = {
  ...EMPTY_SEARCH,
  price: { min: 90_000, max: 150_000, unit: 'UNSPECIFIED', currency: 'EUR' },
};

describe('FR-AIA-02 the filters of a conversation', () => {
  it('«وبثلاث غرف؟» keeps the district and the price and adds three bedrooms or more', () => {
    expect(mergeSearch(upTo30, answer({ bedrooms_min: 3 }))).toEqual({
      ...upTo30,
      bedroomsMin: 3,
    });
  });

  it('NEW starts from nothing', () => {
    expect(mergeSearch(upTo30, answer({ stage: 'READY' }, { mode: 'NEW' }))).toEqual({
      ...EMPTY_SEARCH,
      stage: 'READY',
    });
  });

  it.each([
    ['price', 'price'],
    ['property_type', 'propertyType'],
  ] as const)('clear "%s" drops that filter alone', (word, field) => {
    expect(mergeSearch(upTo30, answer({}, { clear: [word] }))).toEqual({
      ...upTo30,
      [field]: null,
    });
  });

  it('clear "place" drops every place', () => {
    expect(mergeSearch(upTo30, answer({}, { clear: ['place'] })).places).toEqual([]);
  });

  it('a filter given as null changes nothing', () => {
    expect(mergeSearch(upTo30, answer({ price_max: null, stage: null }))).toEqual(upTo30);
  });

  it('a new number of rooms replaces a studio whole', () => {
    const studio = { ...upTo30, bedroomsMin: 0, bedroomsMax: 0 };
    expect(mergeSearch(studio, answer({ bedrooms_min: 3 }))).toMatchObject({
      bedroomsMin: 3,
      bedroomsMax: null,
    });
  });

  it('a new bound keeps the other one while the two make a range', () => {
    const sized = { ...EMPTY_SEARCH, areaMin: 80, areaMax: 120 };
    expect(mergeSearch(sized, answer({ area_min_m2: 100 }))).toMatchObject({
      areaMin: 100,
      areaMax: 120,
    });
    expect(mergeSearch(sized, answer({ area_min_m2: 150 }))).toMatchObject({
      areaMin: 150,
      areaMax: null,
    });
    expect(mergeSearch(sized, answer({ area_max_m2: 60 }))).toMatchObject({
      areaMin: null,
      areaMax: 60,
    });
  });

  it('"by 2027" after "in 2028" leaves no 2028 behind', () => {
    const in2028 = {
      ...EMPTY_SEARCH,
      handoverFrom: { year: 2028, quarter: null },
      handoverTo: { year: 2028, quarter: null },
    };
    expect(
      mergeSearch(in2028, answer({ handover_to_year: 2027, handover_to_quarter: 2 })),
    ).toMatchObject({ handoverFrom: null, handoverTo: { year: 2027, quarter: 2 } });
  });

  describe('the price', () => {
    it('without a currency word stays in the currency of the conversation', () => {
      expect(mergeSearch(euros, answer({ price_max: 120_000 })).price).toEqual({
        min: 90_000,
        max: 120_000,
        unit: 'UNSPECIFIED',
        currency: 'EUR',
      });
    });

    it('without a currency word is in SYP when the conversation has no price', () => {
      expect(mergeSearch(EMPTY_SEARCH, answer({ price_max: 5 })).price?.currency).toBe('SYP');
    });

    it('in another currency keeps no bound of the first one', () => {
      const merged = mergeSearch(
        euros,
        answer({ price_max: 20_000_000 }, { price_currency: 'SYP' }),
      );
      expect(merged.price).toEqual({
        min: null,
        max: 20_000_000,
        unit: 'UNSPECIFIED',
        currency: 'SYP',
      });
    });

    it('stays in old pounds in a follow-up, and old pounds are Syrian', () => {
      const old = mergeSearch(
        EMPTY_SEARCH,
        answer({ price_max: 3e9 }, { price_unit: 'OLD_POUND' }),
      );
      expect(old.price).toMatchObject({ unit: 'OLD_POUND', currency: 'SYP' });
      expect(mergeSearch(old, answer({ price_max: 2e9 })).price).toMatchObject({
        max: 2e9,
        unit: 'OLD_POUND',
      });
    });

    it('"I meant old pounds" corrects the unit and keeps the amount', () => {
      const merged = mergeSearch(upTo30, answer({}, { price_unit: 'OLD_POUND' }));
      expect(merged.price).toMatchObject({ max: 30_000_000, unit: 'OLD_POUND' });
      const afterEuros = mergeSearch(euros, answer({}, { price_unit: 'OLD_POUND' }));
      expect(afterEuros.price).toMatchObject({ currency: 'SYP', unit: 'OLD_POUND' });
    });
  });
});

describe('NFR-18 what the model sees of a conversation', () => {
  it('names and numbers, and no id', () => {
    const state = searchByName({ ...upTo30, bedroomsMin: 3 });
    expect(state).toEqual({
      places: ['المزة'],
      property_type: 'apartment',
      bedrooms_min: 3,
      price_max: 30_000_000,
      price_currency: 'SYP',
    });
    expect(JSON.stringify(state)).not.toMatch(/[0-9a-f]{8}-/);
  });

  it('nothing for a new conversation', () => {
    expect(searchByName(EMPTY_SEARCH)).toBeNull();
  });
});
