import { type PublishBlocker, publishBlockerSchema } from '@reih/contracts';
import { ApiError } from '../api/errors';
import type { ProjectTab } from './project-tabs-model';

/** Where an operator fixes a missing item: a tab of the project, or the Verify dialog. */
export type BlockerFix = { kind: 'tab'; tab: ProjectTab } | { kind: 'verify' };

/**
 * FR-DAT-05: every publishing blocker and where it is fixed. A Record over PublishBlocker, so a new
 * code in packages/contracts without a place here fails typecheck; its label is
 * content.projects.publish.blockers.<code>, which a unit test checks in both languages.
 */
export const PUBLISH_BLOCKER_FIX: Record<PublishBlocker, BlockerFix> = {
  developer_missing: { kind: 'tab', tab: 'details' },
  developer_archived: { kind: 'tab', tab: 'details' },
  community_missing: { kind: 'tab', tab: 'details' },
  location_missing: { kind: 'tab', tab: 'details' },
  location_outside_market: { kind: 'tab', tab: 'details' },
  stage_missing: { kind: 'tab', tab: 'details' },
  expected_handover_missing: { kind: 'tab', tab: 'details' },
  licensed_image_missing: { kind: 'tab', tab: 'media' },
  verification_missing: { kind: 'verify' },
};

/**
 * The blockers of a 422 PUBLISH_BLOCKED, in the API's order, or null for any other error. A code
 * this build does not know is left out; when none is known the caller shows the error's message.
 */
export function publishBlockersOf(error: unknown): PublishBlocker[] | null {
  if (!(error instanceof ApiError) || error.code !== 'PUBLISH_BLOCKED') return null;
  const blockers = (error.details as { blockers?: unknown } | undefined)?.blockers;
  if (!Array.isArray(blockers)) return null;
  const known = blockers.flatMap((code) => {
    const parsed = publishBlockerSchema.safeParse(code);
    return parsed.success ? [parsed.data] : [];
  });
  return known.length > 0 ? known : null;
}
