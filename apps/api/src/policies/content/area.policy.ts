import type { Issue } from './issues.js';
import { isInsideMarket, type LngLat } from './market-bounds.policy.js';

export type AreaLevel = 'governorate' | 'district';

/**
 * FR-DAT-03: a district must belong to a governorate, and a governorate belongs to nothing. This checks
 * the request; that the parent exists and is a governorate is checked against the stored area.
 */
export function parentIssue(level: AreaLevel, parentId: string | null | undefined): Issue | null {
  if (level === 'district' && !parentId) return { path: 'parentId', code: 'required' };
  if (level === 'governorate' && parentId) return { path: 'parentId', code: 'not_allowed' };
  return null;
}

/** FR-DAT-03: the parent a district names must be a governorate that exists. */
export function parentAreaIssue(parent: { level: AreaLevel } | null): Issue | null {
  if (!parent) return { path: 'parentId', code: 'not_found' };
  if (parent.level !== 'governorate') return { path: 'parentId', code: 'not_governorate' };
  return null;
}

/** FR-DAT-03, FR-LOC-04: the center point lies inside the UAE. */
export function centerIssue(center: LngLat): Issue | null {
  return isInsideMarket(center) ? null : { path: 'center', code: 'outside_market' };
}
