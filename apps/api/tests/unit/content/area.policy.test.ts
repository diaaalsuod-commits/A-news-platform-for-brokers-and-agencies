import { describe, expect, it } from 'vitest';
import {
  centerIssue,
  parentAreaIssue,
  parentIssue,
} from '../../../src/policies/content/area.policy.js';

const GOVERNORATE_ID = '0b0f6f0e-3c58-4a8e-9d2b-0c7a6f3f1a11';

describe('area rules', () => {
  it('FR-DAT-03 a district must name its governorate', () => {
    expect(parentIssue('district', GOVERNORATE_ID)).toBeNull();
    expect(parentIssue('district', null)).toEqual({ path: 'parentId', code: 'required' });
    expect(parentIssue('district', undefined)).toEqual({ path: 'parentId', code: 'required' });
  });

  it('FR-DAT-03 a governorate has no parent', () => {
    expect(parentIssue('governorate', null)).toBeNull();
    expect(parentIssue('governorate', undefined)).toBeNull();
    expect(parentIssue('governorate', GOVERNORATE_ID)).toEqual({
      path: 'parentId',
      code: 'not_allowed',
    });
  });

  it('FR-DAT-03 the parent must exist and be a governorate, never another district', () => {
    expect(parentAreaIssue({ level: 'governorate' })).toBeNull();
    expect(parentAreaIssue(null)).toEqual({ path: 'parentId', code: 'not_found' });
    expect(parentAreaIssue({ level: 'district' })).toEqual({
      path: 'parentId',
      code: 'not_governorate',
    });
  });

  it('FR-DAT-03 FR-LOC-04 the center must lie inside Syria; a pair swapped out of the box does not', () => {
    expect(centerIssue({ lng: 36.2919, lat: 33.5132 })).toBeNull();
    expect(centerIssue({ lng: 33.5132, lat: 36.2919 })).toEqual({
      path: 'center',
      code: 'outside_market',
    });
    expect(centerIssue({ lng: 200, lat: 95 })).toEqual({ path: 'center', code: 'outside_market' });
  });
});
