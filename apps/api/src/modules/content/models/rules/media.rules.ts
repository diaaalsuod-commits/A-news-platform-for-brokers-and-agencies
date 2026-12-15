import { MEDIA_MAX_BYTES, MEDIA_MIME_TYPES, type MediaType } from '@reih/contracts';
// file-types.ts itself, not the shared/files index, so this pure file loads no Nest provider.
import { type FileKind, fileKinds } from '../../../../support/files/file-types.js';

/** Folder under FILES_DIR; each file gets a new random name there, never the client's. */
export const MEDIA_DIRECTORY = 'project-media';

const KIND_OF_MIME_TYPE = new Map<string, FileKind>(
  Object.entries(fileKinds).map(([kind, { mimeType }]) => [mimeType, kind as FileKind]),
);

/**
 * FR-DAT-06: the file kinds of contracts' MEDIA_MIME_TYPES, judged by the file's bytes. A MIME type
 * with no detected kind stops the application when this file loads, so the list the browsers
 * check and the list the API enforces cannot drift apart.
 */
export function kindsOf(mimeTypes: readonly string[]): FileKind[] {
  return mimeTypes.map((mimeType) => {
    const kind = KIND_OF_MIME_TYPE.get(mimeType);
    if (!kind) throw new Error(`No file kind detects ${mimeType}`);
    return kind;
  });
}

const MEDIA_KINDS: Record<MediaType, readonly FileKind[]> = {
  image: kindsOf(MEDIA_MIME_TYPES.image),
  floor_plan: kindsOf(MEDIA_MIME_TYPES.floor_plan),
  brochure: kindsOf(MEDIA_MIME_TYPES.brochure),
  master_plan: kindsOf(MEDIA_MIME_TYPES.master_plan),
  video: kindsOf(MEDIA_MIME_TYPES.video),
};

/** FR-DAT-06: what an upload of this media type may be, and how large. */
export function uploadRuleOf(type: MediaType): { allowed: readonly FileKind[]; maxBytes: number } {
  return { allowed: MEDIA_KINDS[type], maxBytes: MEDIA_MAX_BYTES[type] };
}

/** Behind the session, for Data Operators; the signed public link waits for its own endpoint. */
export function mediaFileUrl(projectId: string, mediaId: string): string {
  return `/api/v1/content/projects/${projectId}/media/${mediaId}/file`;
}
