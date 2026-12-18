import { describe, expect, it } from 'vitest';
import { pickedPoint, pointFromFields, roundCoordinate } from './map-model';

describe('map model (FR-DAT-03, FR-DAT-04)', () => {
  it('rounds a coordinate to six decimals', () => {
    expect(roundCoordinate(55.123456789)).toBe(55.123457);
    expect(roundCoordinate(-0.0000004)).toBe(-0);
  });

  it('a clicked point is rounded and its longitude wrapped into -180..180', () => {
    expect(pickedPoint({ lng: 36.2919456789, lat: 33.5132493123 })).toEqual({
      lng: 36.291946,
      lat: 33.513249,
    });
    expect(pickedPoint({ lng: 396.29, lat: 33.51 }).lng).toBeCloseTo(36.29, 6);
  });

  it('a point comes from the fields only when both are valid WGS 84 numbers', () => {
    expect(pointFromFields(36.29, 33.51)).toEqual({ lng: 36.29, lat: 33.51 });
    expect(pointFromFields('36.29', '33.51')).toEqual({ lng: 36.29, lat: 33.51 });
    expect(pointFromFields(undefined, 33.51)).toBeNull();
    expect(pointFromFields('', '33.51')).toBeNull();
    expect(pointFromFields(36.29, Number.NaN)).toBeNull();
    expect(pointFromFields(181, 33)).toBeNull();
    expect(pointFromFields(36, -91)).toBeNull();
    // Outside Syria is still a point; the API refuses it with outside_market (FR-LOC-04).
    expect(pointFromFields(2.35, 48.85)).toEqual({ lng: 2.35, lat: 48.85 });
  });
});
