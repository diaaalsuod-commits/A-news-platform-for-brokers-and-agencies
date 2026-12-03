import {
  type Media,
  MEDIA_MAX_BYTES,
  mediaUploadFieldsSchema,
  updateMediaRequestSchema,
} from '@reih/contracts';
import { describe, expect, it } from 'vitest';
import { ApiError } from '../../api/errors';
import {
  checkMediaFile,
  formatBytes,
  isLicensedImageBlock,
  mediaAccept,
  mediaEditDefaults,
  mediaEditFormSchema,
  mediaFormData,
  mediaUploadDefaults,
  mediaUploadFormSchema,
  reorderPatches,
} from './media-model';

const media = (id: string, displayOrder: number) => ({ id, displayOrder });

describe('media tab model (FR-DAT-06, BR-14)', () => {
  it('FR-DAT-06 the browser checks the file against the type of media chosen', () => {
    expect(checkMediaFile('image', null)).toBe('chooseFile');
    for (const type of ['image/jpeg', 'image/png', 'image/webp']) {
      expect(checkMediaFile('image', { type, size: 1000 }), type).toBeNull();
    }
    expect(checkMediaFile('image', { type: 'application/pdf', size: 1000 })).toBe('wrongType');
    expect(checkMediaFile('image', { type: 'image/gif', size: 1000 })).toBe('wrongType');
    expect(checkMediaFile('image', { type: '', size: 1000 })).toBe('wrongType');
    expect(checkMediaFile('brochure', { type: 'application/pdf', size: 1000 })).toBeNull();
    expect(checkMediaFile('video', { type: 'video/quicktime', size: 1000 })).toBe('wrongType');
  });

  it("FR-DAT-06 a file over the type's limit is refused before it is sent; at the limit it goes", () => {
    const png = (size: number) => ({ type: 'image/png', size });
    expect(checkMediaFile('image', png(MEDIA_MAX_BYTES.image))).toBeNull();
    expect(checkMediaFile('image', png(MEDIA_MAX_BYTES.image + 1))).toBe('tooLarge');
    expect(checkMediaFile('video', { type: 'video/mp4', size: MEDIA_MAX_BYTES.video + 1 })).toBe(
      'tooLarge',
    );
  });

  it("FR-DAT-06 the file picker offers the type's MIME types", () => {
    expect(mediaAccept('image')).toBe('image/jpeg,image/png,image/webp');
    expect(mediaAccept('floor_plan')).toBe('application/pdf');
    expect(mediaAccept('video')).toBe('video/mp4');
  });

  it('BR-14 the upload form needs a title, a source note and a license note', () => {
    const result = mediaUploadFormSchema.safeParse(mediaUploadDefaults());
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => issue.path.join('.')).sort()).toEqual([
      'licenseNote',
      'sourceNote',
      'title',
    ]);
    const blank = mediaUploadFormSchema.safeParse({
      ...mediaUploadDefaults(),
      title: 'Lobby',
      sourceNote: '   ',
      licenseNote: 'Own photo',
    });
    expect(blank.error?.issues.map((issue) => issue.path.join('.'))).toEqual(['sourceNote']);
  });

  it('FR-DAT-06 an empty display order is left out; a number is checked as the API does', () => {
    const base = { ...mediaUploadDefaults(), title: ' Lobby ', sourceNote: 'S', licenseNote: 'L' };
    expect(mediaUploadFormSchema.parse(base)).toEqual({
      type: 'image',
      title: 'Lobby',
      sourceNote: 'S',
      licenseNote: 'L',
    });
    expect(mediaUploadFormSchema.parse({ ...base, displayOrder: '12' }).displayOrder).toBe(12);
    for (const displayOrder of ['-1', '1.5', '10000', 'abc']) {
      expect(mediaUploadFormSchema.safeParse({ ...base, displayOrder }).success, displayOrder).toBe(
        false,
      );
    }
  });

  it('FR-DAT-06 the body sends the text fields first and the file last', () => {
    const fields = mediaUploadFormSchema.parse({
      type: 'brochure',
      title: 'Brochure',
      displayOrder: '3',
      sourceNote: 'From the developer',
      licenseNote: 'Licensed for marketing',
    });
    const form = mediaFormData(fields, new Blob(['%PDF-']), 'brochure.pdf');
    expect([...form.keys()]).toEqual([
      'type',
      'title',
      'displayOrder',
      'sourceNote',
      'licenseNote',
      'file',
    ]);
    expect((form.get('file') as File).name).toBe('brochure.pdf');
    // The text fields are exactly what the API's multipart schema reads.
    const text = Object.fromEntries([...form.entries()].filter(([key]) => key !== 'file'));
    expect(mediaUploadFieldsSchema.safeParse(text).success).toBe(true);

    const withoutOrder = mediaFormData({ ...fields, displayOrder: undefined }, new Blob(), 'a.pdf');
    expect([...withoutOrder.keys()]).not.toContain('displayOrder');
  });

  it('FR-DAT-06 the edit dialog sends every field it shows, as the PATCH schema takes', () => {
    const stored = {
      title: 'Lobby',
      displayOrder: 2,
      sourceNote: 'S',
      licenseNote: 'L',
    } as Media;
    const defaults = mediaEditDefaults(stored);
    expect(defaults).toEqual({
      title: 'Lobby',
      displayOrder: '2',
      sourceNote: 'S',
      licenseNote: 'L',
    });
    const body = mediaEditFormSchema.parse({ ...defaults, displayOrder: ' 7 ' });
    expect(body).toEqual({ title: 'Lobby', displayOrder: 7, sourceNote: 'S', licenseNote: 'L' });
    expect(updateMediaRequestSchema.safeParse(body).success).toBe(true);
    expect(
      mediaEditFormSchema.safeParse({ ...defaults, displayOrder: '' }).error?.issues[0]?.code,
    ).toBe('too_small');
  });

  it('FR-DAT-06 Move up and Move down swap two distinct orders: two PATCHes', () => {
    const items = [media('a', 10), media('b', 20), media('c', 30)];
    expect(reorderPatches(items, 1, -1)).toEqual([
      { id: 'b', displayOrder: 10 },
      { id: 'a', displayOrder: 20 },
    ]);
    expect(reorderPatches(items, 1, 1)).toEqual([
      { id: 'b', displayOrder: 30 },
      { id: 'c', displayOrder: 20 },
    ]);
  });

  it('FR-DAT-06 with shared orders the new order is numbered 0, 1, 2…; unchanged items are not sent', () => {
    // Three uploads without an order: all 0, shown by creation time.
    expect(reorderPatches([media('a', 0), media('b', 0), media('c', 0)], 2, -1)).toEqual([
      { id: 'c', displayOrder: 1 },
      { id: 'b', displayOrder: 2 },
    ]);
    expect(reorderPatches([media('a', 0), media('b', 1), media('c', 1)], 0, 1)).toEqual([
      { id: 'b', displayOrder: 0 },
      { id: 'a', displayOrder: 1 },
      { id: 'c', displayOrder: 2 },
    ]);
  });

  it('FR-DAT-06 nothing moves past either end', () => {
    const items = [media('a', 0), media('b', 1)];
    expect(reorderPatches(items, 0, -1)).toEqual([]);
    expect(reorderPatches(items, 1, 1)).toEqual([]);
    expect(reorderPatches([], 0, 1)).toEqual([]);
  });

  it('FR-DAT-05 BR-14 a delete refused for the last licensed image is told apart', () => {
    const blocked = (blockers: unknown) => new ApiError('PUBLISH_BLOCKED', 422, { blockers });
    expect(isLicensedImageBlock(blocked(['licensed_image_missing']))).toBe(true);
    expect(isLicensedImageBlock(blocked(['verification_missing']))).toBe(false);
    expect(isLicensedImageBlock(blocked(undefined))).toBe(false);
    expect(isLicensedImageBlock(new ApiError('PROJECT_ARCHIVED', 409))).toBe(false);
    expect(isLicensedImageBlock(new Error('PUBLISH_BLOCKED'))).toBe(false);
  });

  it('shows file sizes in B, KB and MB', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes(MEDIA_MAX_BYTES.image)).toBe('10.0 MB');
  });
});
