import { describe, expect, it } from 'vitest';
import {
  activeCount,
  bboxParam,
  clearGroup,
  compactSyp,
  EMPTY_FILTERS,
  EXPLORE_STORAGE_KEY,
  type ExploreFilters,
  filterIssues,
  filterQuery,
  filterSearch,
  filterTags,
  groupAmount,
  groupCount,
  moveActive,
  parseState,
  removeTag,
  serializeState,
  toggleDistrict,
  toggleGovernorate,
} from './explore-model';

const DUBAI = '00000000-0000-4000-8000-000000000001';
const SHARJAH = '00000000-0000-4000-8000-000000000002';
const MARINA = '00000000-0000-4000-8000-000000000011';
const CREEK = '00000000-0000-4000-8000-000000000012';
const DEV = '00000000-0000-4000-8000-000000000021';
const STUDIO = '00000000-0000-4000-8000-000000000031';
const APARTMENT = '00000000-0000-4000-8000-000000000041';
const SYP = { currency: 'SYP', areaUnit: 'sqm' as const };
const USD_FT = { currency: 'USD', areaUnit: 'sqft' as const };

const filters = (patch: Partial<ExploreFilters>): ExploreFilters => ({
  ...EMPTY_FILTERS,
  ...patch,
});

describe('explore filters → API query (FR-FLT-02 to FR-FLT-07)', () => {
  it('FR-FLT-09 no filter sends nothing but the box', () => {
    expect(filterQuery(EMPTY_FILTERS, SYP)).toEqual({});
    expect(filterSearch(EMPTY_FILTERS, SYP)).toBe('');
  });

  it('FR-FLT-02 a governorate goes alone only when none of its districts is ticked', () => {
    const query = filterQuery(
      filters({
        location: [
          { governorateId: DUBAI, districtIds: [MARINA, CREEK] },
          { governorateId: SHARJAH, districtIds: [] },
        ],
      }),
      SYP,
    );
    expect(query).toEqual({ governorateIds: SHARJAH, districtIds: `${MARINA},${CREEK}` });
  });

  it('FR-FLT-04 BR-03 a price goes with the display currency; FR-FLT-07 BR-04 a size with the area unit', () => {
    expect(filterQuery(filters({ priceMax: '800000' }), USD_FT)).toEqual({
      priceMax: '800000',
      currency: 'USD',
    });
    expect(filterQuery(filters({ sizeMin: '900' }), USD_FT)).toEqual({
      sizeMin: '900',
      areaUnit: 'sqft',
    });
  });

  it('FR-FLT-05 FR-FLT-06 handover, Ready and stages', () => {
    expect(
      filterQuery(
        filters({
          handoverFrom: '2027Q1',
          handoverTo: '2028Q4',
          ready: true,
          stages: ['upcoming'],
        }),
        SYP,
      ),
    ).toEqual({ handoverFrom: '2027Q1', handoverTo: '2028Q4', ready: 'true', stages: 'upcoming' });
  });

  it('equal filters give the same search text, keys in a fixed order (one cache entry)', () => {
    const one = filters({ developerIds: [DEV], stages: ['ready'], layoutIds: [STUDIO] });
    expect(filterSearch(one, SYP)).toBe(`developerIds=${DEV}&layoutIds=${STUDIO}&stages=ready`);
  });
});

describe('explore filters checked with the contracts (FR-FLT-04, FR-FLT-05, FR-FLT-07)', () => {
  it('FR-FLT-04 a minimum above the maximum and a malformed amount are refused, as the API would', () => {
    expect(filterIssues(filters({ priceMin: '3000000', priceMax: '1000000' }), SYP)).toEqual({
      priceMax: 'less_than_min',
    });
    expect(filterIssues(filters({ priceMin: '1,000' }), SYP)).toEqual({ priceMin: 'invalid' });
    expect(filterIssues(filters({ priceMin: '1000.555' }), SYP)).toEqual({ priceMin: 'invalid' });
  });

  it('FR-FLT-05 a handover range that ends before it starts is refused', () => {
    expect(filterIssues(filters({ handoverFrom: '2028Q1', handoverTo: '2027Q4' }), SYP)).toEqual({
      handoverTo: 'before_from',
    });
  });

  it('FR-FLT-07 sizes follow the same rules', () => {
    expect(filterIssues(filters({ sizeMin: '200', sizeMax: '100' }), SYP)).toEqual({
      sizeMax: 'less_than_min',
    });
    expect(filterIssues(filters({ sizeMin: '80.5', sizeMax: '120' }), SYP)).toEqual({});
  });
});

describe('chips and tags (FR-FLT-09)', () => {
  const full = filters({
    location: [
      { governorateId: DUBAI, districtIds: [MARINA, CREEK] },
      { governorateId: SHARJAH, districtIds: [] },
    ],
    developerIds: [DEV],
    priceMin: '1000000',
    handoverTo: '2028Q4',
    ready: true,
    stages: ['upcoming', 'ready'],
    propertyTypeIds: [APARTMENT],
    layoutIds: [STUDIO],
    sizeMax: '120',
  });

  it('FR-FLT-09 every chip counts its choices, and the tags match the counts', () => {
    expect(groupCount(full, 'location')).toBe(3);
    expect(groupCount(full, 'developer')).toBe(1);
    expect(groupCount(full, 'price')).toBe(1);
    expect(groupCount(full, 'handover')).toBe(2);
    expect(groupCount(full, 'stage')).toBe(2);
    expect(groupCount(full, 'unit')).toBe(3);
    expect(activeCount(full)).toBe(12);
    expect(filterTags(full)).toHaveLength(12);
    expect(activeCount(EMPTY_FILTERS)).toBe(0);
  });

  it('FR-FLT-09 removing a tag removes that choice only', () => {
    const tags = filterTags(full);
    const marina = tags.find((tag) => tag.kind === 'district' && tag.districtId === MARINA)!;
    expect(removeTag(full, marina).location).toEqual([
      { governorateId: DUBAI, districtIds: [CREEK] },
      { governorateId: SHARJAH, districtIds: [] },
    ]);
    const ready = tags.find((tag) => tag.kind === 'ready')!;
    expect(removeTag(full, ready)).toEqual({ ...full, ready: false });
    for (const tag of tags) {
      expect(activeCount(removeTag(full, tag))).toBe(activeCount(full) - 1);
    }
  });

  it('FR-FLT-09 Clear in a popover clears its group only', () => {
    const cleared = clearGroup(full, 'unit');
    expect(groupCount(cleared, 'unit')).toBe(0);
    expect(activeCount(cleared)).toBe(9);
    expect(clearGroup(full, 'handover')).toMatchObject({
      handoverFrom: '',
      handoverTo: '',
      ready: false,
    });
  });

  it('FR-FLT-02 unticking a governorate drops its districts; ticking a district ticks its governorate', () => {
    const one = toggleDistrict([], DUBAI, MARINA, true);
    expect(one).toEqual([{ governorateId: DUBAI, districtIds: [MARINA] }]);
    expect(toggleGovernorate(one, DUBAI, false)).toEqual([]);
    expect(toggleDistrict(one, DUBAI, MARINA, false)).toEqual([
      { governorateId: DUBAI, districtIds: [] },
    ]);
  });
});

describe('the box of the map (FR-MAP-04)', () => {
  it('FR-MAP-04 rounds outwards to six decimals so a project on the edge stays inside', () => {
    expect(
      bboxParam({ west: 55.1234567, south: 25.0000001, east: 55.3000001, north: 25.2999999 }),
    ).toBe('55.123456,25,55.300001,25.3');
  });

  it('FR-MAP-04 keeps the box inside WGS 84', () => {
    expect(bboxParam({ west: -200, south: -95, east: 200, north: 95 })).toBe('-180,-90,180,90');
  });
});

describe('kept for the tab (answer 9)', () => {
  const state = {
    filters: filters({ priceMax: '800000', sizeMin: '900', stages: ['ready' as const] }),
    view: { lng: 55.27, lat: 25.2, zoom: 12 },
    project: { id: MARINA, tab: 'units' as const, unitId: MARINA, full: true },
  };

  it('SRS 3.1 the open card comes back too; a state saved before it existed still works', () => {
    const before = JSON.parse(serializeState(state, USD_FT)) as Record<string, unknown>;
    delete before.project;
    expect(parseState(JSON.stringify(before), USD_FT)).toEqual({ ...state, project: null });
    const badTab = { ...before, project: { ...state.project, tab: 'history' } };
    expect(parseState(JSON.stringify(badTab), USD_FT)).toEqual({ ...state, project: null });
  });

  it('answer 9 the filters and the view come back as they were saved', () => {
    expect(parseState(serializeState(state, USD_FT), USD_FT)).toEqual(state);
  });

  it('answer 9 nothing saved, broken JSON or invalid data starts with no filter and no view', () => {
    const start = { filters: EMPTY_FILTERS, view: null, project: null };
    expect(parseState(null, SYP)).toEqual(start);
    expect(parseState('{not json', SYP)).toEqual(start);
    expect(parseState(JSON.stringify({ filters: { location: 'Dubai' } }), SYP)).toEqual(start);
    const badView = JSON.parse(serializeState(state, USD_FT)) as Record<string, unknown>;
    badView.view = { lng: 55, lat: 25, zoom: 99 };
    expect(parseState(JSON.stringify(badView), USD_FT)).toEqual(start);
  });

  it('FR-FLT-02 a location saved before the governorates (reih.explore.v1) is not read', () => {
    expect(EXPLORE_STORAGE_KEY).toBe('reih.explore.v2');
    const old = JSON.parse(serializeState(state, SYP)) as { filters: object };
    old.filters = { ...old.filters, location: [{ emirateId: DUBAI, communityIds: [MARINA] }] };
    expect(parseState(JSON.stringify(old), SYP).filters).toEqual(EMPTY_FILTERS);
  });

  it('answer 9 filters the contracts refuse are dropped, the view is kept', () => {
    const reversed = serializeState(
      { ...state, filters: filters({ priceMin: '9', priceMax: '1' }) },
      SYP,
    );
    expect(parseState(reversed, SYP)).toEqual({ ...state, filters: EMPTY_FILTERS });
  });

  it('answer 8 a price saved in another currency and a size in the other unit are dropped', () => {
    const restored = parseState(serializeState(state, USD_FT), SYP);
    expect(restored.filters).toEqual({ ...state.filters, priceMax: '', sizeMin: '' });
  });
});

describe('prices on the pins (answer 2, BR-03)', () => {
  it('answer 2 millions keep two decimals, thousands none, as in reference 05', () => {
    expect(compactSyp('1450000.00')).toBe('1.45M');
    expect(compactSyp('1100000')).toBe('1.10M');
    expect(compactSyp('850000')).toBe('850K');
    expect(compactSyp('2500000000')).toBe('2.50B');
    expect(compactSyp('950')).toBe('950');
  });

  it('BR-03 rounds half up on whole fils, with no float error', () => {
    expect(compactSyp('1454999.99')).toBe('1.45M');
    expect(compactSyp('1455000.00')).toBe('1.46M');
    expect(compactSyp('999999999999.99')).toBe('1000.00B');
    expect(compactSyp('0.10')).toBe('0');
  });

  it('answer 2 a value that rounds to 1,000 of a unit is shown in the next one', () => {
    expect(compactSyp('999500')).toBe('1.00M');
    expect(compactSyp('994999')).toBe('995K');
  });

  it('a text that is not a price gives null', () => {
    expect(compactSyp('abc')).toBeNull();
    expect(compactSyp('1.234')).toBeNull();
  });
});

describe('search keyboard (FR-FLT-01, NFR-14)', () => {
  it('NFR-14 Down goes to the first suggestion, Up to the last, both wrap', () => {
    expect(moveActive(-1, 3, 1)).toBe(0);
    expect(moveActive(-1, 3, -1)).toBe(2);
    expect(moveActive(2, 3, 1)).toBe(0);
    expect(moveActive(0, 3, -1)).toBe(2);
    expect(moveActive(1, 3, 1)).toBe(2);
    expect(moveActive(0, 0, 1)).toBe(-1);
  });
});

describe('amounts in the tags (BR-03, BR-04)', () => {
  it('BR-03 groups the whole part and keeps the typed decimals, as text', () => {
    expect(groupAmount('1000000')).toBe('1,000,000');
    expect(groupAmount('2938000.5')).toBe('2,938,000.5');
    expect(groupAmount('85.5')).toBe('85.5');
    expect(groupAmount(' 900 ')).toBe('900');
  });
});
