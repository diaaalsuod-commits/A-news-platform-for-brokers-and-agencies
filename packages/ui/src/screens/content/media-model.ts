import {
  type Media,
  MEDIA_MAX_BYTES,
  MEDIA_MIME_TYPES,
  mediaFileField,
  type MediaType,
  mediaUploadFieldsSchema,
  type MediaUploadFields,
} from '@reih/contracts';
import { z } from 'zod';
import { ApiError } from '../../api/errors';

/*
 * The Media tab (FR-DAT-06, BR-14) without React: the upload and edit forms, the browser's quick
 * file check, the multipart body, and the PATCHes of Move up / Move down. The API stays the
 * authority on every rule.
 */

const upload = mediaUploadFieldsSchema.shape;

/** An empty display order is left out, so the API uses its default (0). */
const optionalOrder = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
  upload.displayOrder,
);

/** The upload form's text fields: the contract's own rules (source and license note required). */
export const mediaUploadFormSchema = z.object({
  type: upload.type,
  title: upload.title,
  displayOrder: optionalOrder,
  sourceNote: upload.sourceNote,
  licenseNote: upload.licenseNote,
});
export type MediaUploadFormInput = z.input<typeof mediaUploadFormSchema>;

export function mediaUploadDefaults(): {
  type: MediaType;
  title: string;
  displayOrder: string;
  sourceNote: string;
  licenseNote: string;
} {
  return { type: 'image', title: '', displayOrder: '', sourceNote: '', licenseNote: '' };
}

/** The edit dialog: every field the API lets change (the type is fixed), all sent. */
export const mediaEditFormSchema = z.object({
  title: upload.title,
  displayOrder: z
    .string()
    .trim()
    .min(1)
    .regex(/^\d{1,4}$/)
    .transform(Number),
  sourceNote: upload.sourceNote,
  licenseNote: upload.licenseNote,
});

export function mediaEditDefaults(media: Media) {
  return {
    title: media.title,
    displayOrder: String(media.displayOrder),
    sourceNote: media.sourceNote,
    licenseNote: media.licenseNote,
  };
}

/** The file picker's accept list for a media type. */
export function mediaAccept(type: MediaType): string {
  return MEDIA_MIME_TYPES[type].join(',');
}

/**
 * The browser's quick check of a chosen file against the type's MIME types and size limit, for a
 * message before any byte is sent; null when it looks right. The browser's file.type comes from
 * the name, so the API still judges the real type by the bytes.
 */
export function checkMediaFile(
  type: MediaType,
  file: { type: string; size: number } | null,
): 'chooseFile' | 'wrongType' | 'tooLarge' | null {
  if (!file) return 'chooseFile';
  if (!(MEDIA_MIME_TYPES[type] as readonly string[]).includes(file.type)) return 'wrongType';
  if (file.size > MEDIA_MAX_BYTES[type]) return 'tooLarge';
  return null;
}

/**
 * The multipart body: the text fields first, the file last (docs/decisions.md 2026-11-14: a file
 * part sent first is refused with 400). An unset display order is not sent.
 */
export function mediaFormData(fields: MediaUploadFields, file: Blob, fileName: string): FormData {
  const form = new FormData();
  form.append('type', fields.type);
  form.append('title', fields.title);
  if (fields.displayOrder !== undefined) form.append('displayOrder', String(fields.displayOrder));
  form.append('sourceNote', fields.sourceNote);
  form.append('licenseNote', fields.licenseNote);
  form.append(mediaFileField, file, fileName);
  return form;
}

/**
 * Move up (-1) or Move down (+1) as the PATCHes it takes, one per item whose displayOrder changes.
 * When every item has its own display order, the two neighbours swap theirs (two PATCHes).
 * Otherwise (two items share an order, as every upload without one does) the list in its new
 * order is numbered 0, 1, 2…, because the API breaks ties by creation time, which a swap could not
 * change. At either end nothing moves.
 */
export function reorderPatches(
  items: readonly Pick<Media, 'id' | 'displayOrder'>[],
  index: number,
  offset: -1 | 1,
): { id: string; displayOrder: number }[] {
  const target = index + offset;
  if (index < 0 || index >= items.length || target < 0 || target >= items.length) return [];
  const moving = items[index]!;
  const neighbour = items[target]!;
  const orders = new Set(items.map((item) => item.displayOrder));
  if (orders.size === items.length) {
    return [
      { id: moving.id, displayOrder: neighbour.displayOrder },
      { id: neighbour.id, displayOrder: moving.displayOrder },
    ];
  }
  const reordered = [...items];
  [reordered[index], reordered[target]] = [neighbour, moving];
  return reordered.flatMap((item, position) =>
    item.displayOrder === position ? [] : [{ id: item.id, displayOrder: position }],
  );
}

/**
 * FR-DAT-05, BR-14: the refusal of a delete that would leave a published project without a
 * licensed image (422 PUBLISH_BLOCKED with licensed_image_missing), which the Media tab explains.
 */
export function isLicensedImageBlock(error: unknown): boolean {
  if (!(error instanceof ApiError) || error.code !== 'PUBLISH_BLOCKED') return false;
  const blockers = (error.details as { blockers?: unknown }).blockers;
  return Array.isArray(blockers) && blockers.includes('licensed_image_missing');
}

/**
 * A file size for display, in Latin digits (inside Arabic text it goes in <bdi dir="ltr">):
 * bytes below 1 KB, then KB, then MB with one decimal. Display only, so float math is fine here.
 */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
