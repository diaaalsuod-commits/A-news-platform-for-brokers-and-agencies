import { publishBlockerValues } from '@reih/contracts';
import { messages } from '@reih/i18n';
import { describe, expect, it } from 'vitest';
import { ApiError } from '../api/errors';
import { PROJECT_TABS } from './project-tabs-model';
import { PUBLISH_BLOCKER_FIX, publishBlockersOf } from './publish-blockers-model';

describe('publishing checklist (FR-DAT-05)', () => {
  it.each(publishBlockerValues)(
    'FR-DAT-05 %s has a place to fix it and a label in en and ar',
    (code) => {
      const fix = PUBLISH_BLOCKER_FIX[code];
      expect(fix).toBeDefined();
      if (fix.kind === 'tab') expect(PROJECT_TABS).toContain(fix.tab);
      for (const lang of ['en', 'ar'] as const) {
        const label = (messages[lang].content.projects.publish.blockers as Record<string, string>)[
          code
        ];
        expect(label, `${lang} label of ${code}`).toMatch(/\S/);
      }
    },
  );

  it('FR-DAT-05 sends each item to the tab or dialog that fixes it', () => {
    expect(PUBLISH_BLOCKER_FIX.developer_archived).toEqual({ kind: 'tab', tab: 'details' });
    expect(PUBLISH_BLOCKER_FIX.location_outside_market).toEqual({ kind: 'tab', tab: 'details' });
    expect(PUBLISH_BLOCKER_FIX.expected_handover_missing).toEqual({ kind: 'tab', tab: 'details' });
    expect(PUBLISH_BLOCKER_FIX.licensed_image_missing).toEqual({ kind: 'tab', tab: 'media' });
    expect(PUBLISH_BLOCKER_FIX.verification_missing).toEqual({ kind: 'verify' });
  });

  it('has no label for a code the contracts do not know', () => {
    const labels = Object.keys(messages.en.content.projects.publish.blockers).sort();
    expect(labels).toEqual([...publishBlockerValues].sort());
    expect(Object.keys(messages.ar.content.projects.publish.blockers).sort()).toEqual(labels);
  });

  it('FR-DAT-05 reads the blockers of a 422 PUBLISH_BLOCKED in the API order', () => {
    const error = new ApiError('PUBLISH_BLOCKED', 422, {
      blockers: ['developer_archived', 'licensed_image_missing', 'verification_missing'],
    });
    expect(publishBlockersOf(error)).toEqual([
      'developer_archived',
      'licensed_image_missing',
      'verification_missing',
    ]);
  });

  it('leaves out a code this build does not know, and gives null when none is known', () => {
    const blocked = (blockers: unknown) => new ApiError('PUBLISH_BLOCKED', 422, { blockers });
    expect(publishBlockersOf(blocked(['future_code', 'verification_missing']))).toEqual([
      'verification_missing',
    ]);
    expect(publishBlockersOf(blocked(['future_code']))).toBeNull();
    expect(publishBlockersOf(blocked([]))).toBeNull();
    expect(publishBlockersOf(blocked('verification_missing'))).toBeNull();
  });

  it('gives null for any other error', () => {
    expect(publishBlockersOf(new ApiError('PROJECT_ALREADY_PUBLISHED', 409))).toBeNull();
    expect(publishBlockersOf(new ApiError('VALIDATION_FAILED', 400, { blockers: [] }))).toBeNull();
    expect(publishBlockersOf(new Error('PUBLISH_BLOCKED'))).toBeNull();
    expect(publishBlockersOf(null)).toBeNull();
  });
});
