import { MEDIA_MAX_BYTES, MEDIA_MIME_TYPES, mediaTypeValues } from '@reih/contracts';
import { describe, expect, it } from 'vitest';
import { kindsOf, uploadRuleOf } from '../../../src/policies/content/media.policy.js';

describe('media upload rules (FR-DAT-06)', () => {
  it('FR-DAT-06 each media type accepts the file kinds of its MIME types in contracts', () => {
    expect(Object.fromEntries(mediaTypeValues.map((type) => [type, uploadRuleOf(type)]))).toEqual({
      image: { allowed: ['jpeg', 'png', 'webp'], maxBytes: MEDIA_MAX_BYTES.image },
      floor_plan: { allowed: ['pdf'], maxBytes: MEDIA_MAX_BYTES.floor_plan },
      brochure: { allowed: ['pdf'], maxBytes: MEDIA_MAX_BYTES.brochure },
      master_plan: { allowed: ['pdf'], maxBytes: MEDIA_MAX_BYTES.master_plan },
      video: { allowed: ['mp4'], maxBytes: MEDIA_MAX_BYTES.video },
    });
    for (const type of mediaTypeValues) {
      expect(uploadRuleOf(type).allowed).toHaveLength(MEDIA_MIME_TYPES[type].length);
    }
  });

  it('FR-DAT-06 a MIME type no detector knows is refused when the rules load', () => {
    expect(() => kindsOf(['image/gif'])).toThrow('No file kind detects image/gif');
    expect(kindsOf(['application/pdf', 'video/mp4'])).toEqual(['pdf', 'mp4']);
  });
});
