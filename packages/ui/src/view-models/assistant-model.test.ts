import type { AssistantMap } from '@reih/contracts';
import { describe, expect, it } from 'vitest';
import { ApiError } from '../api/errors';
import { fitsMap, limitOf, mapFilters, mapViewOf } from './assistant-model';
import { EMPTY_FILTERS, filterIssues } from './explore-model';

const ID = (digit: string) => `00000000-0000-4000-8000-00000000000${digit}`;
const map = (over: Partial<AssistantMap> = {}): AssistantMap => ({
  locations: [],
  view: null,
  developerId: null,
  currency: 'SYP',
  priceMin: null,
  priceMax: null,
  handoverFrom: null,
  handoverTo: null,
  stages: [],
  propertyTypeIds: [],
  layoutIds: [],
  sizeMin: null,
  sizeMax: null,
  ...over,
});
const syp = { currency: 'SYP' };

describe('FR-AIA-01 "Show on map"', () => {
  it('replaces the filters of the map with those of the answer', () => {
    const filters = mapFilters(
      map({
        locations: [{ governorateId: ID('1'), districtIds: [ID('2'), ID('3')] }],
        developerId: ID('4'),
        priceMax: '36000000',
        handoverTo: '2027Q4',
        stages: ['ready'],
        propertyTypeIds: [ID('5')],
        layoutIds: [ID('6')],
        sizeMin: '90',
      }),
    );
    expect(filters).toEqual({
      ...EMPTY_FILTERS,
      location: [{ governorateId: ID('1'), districtIds: [ID('2'), ID('3')] }],
      developerIds: [ID('4')],
      priceMax: '36000000',
      handoverTo: '2027Q4',
      stages: ['ready'],
      propertyTypeIds: [ID('5')],
      layoutIds: [ID('6')],
      sizeMin: '90',
    });
    expect(filterIssues(filters, syp)).toEqual({});
    expect(mapFilters(map())).toEqual(EMPTY_FILTERS);
  });

  it('goes to the place, close enough to see it and far enough to see all of it', () => {
    const zoom = (area: 'district' | 'nearby' | 'governorate', side: number) =>
      mapViewOf(map({ view: { lng: 36.2, lat: 33.5, area } }), side);
    expect(zoom('district', 700)).toEqual({ lng: 36.2, lat: 33.5, zoom: 13 });
    expect(zoom('nearby', 700).zoom).toBe(11);
    expect(zoom('governorate', 700).zoom).toBe(9);
    expect(zoom('governorate', 390).zoom).toBe(8);
  });

  it('shows the whole country when no place was named, and never fails without a size', () => {
    expect(mapViewOf(map(), 700)).toEqual({ lng: 39, lat: 34.8, zoom: 6 });
    expect(mapViewOf(map(), 0).zoom).toBe(4);
  });

  it('BR-03 is not offered when its price is in another currency than the filters', () => {
    expect(fitsMap(map({ priceMax: '10' }), syp)).toBe(true);
    expect(fitsMap(map({ priceMax: '10' }), { currency: 'EUR' })).toBe(false);
    expect(fitsMap(map({ priceMin: '10', currency: 'EUR' }), syp)).toBe(false);
    expect(fitsMap(map(), { currency: 'EUR' })).toBe(true);
  });
});

describe('FR-AIA-07 the limits', () => {
  it('the hour says when to try again, the day does not', () => {
    expect(limitOf(new ApiError('TOO_MANY_REQUESTS', 429, {}, 90))).toEqual({ minutes: 2 });
    expect(limitOf(new ApiError('TOO_MANY_REQUESTS', 429, {}, null))).toBe('day');
    expect(limitOf(new ApiError('SERVICE_UNAVAILABLE', 503))).toBeNull();
    expect(limitOf(new TypeError('x'))).toBeNull();
  });
});
