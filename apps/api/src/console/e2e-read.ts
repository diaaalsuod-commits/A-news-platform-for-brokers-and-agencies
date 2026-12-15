import { parseArgs } from 'node:util';
import { z } from 'zod';
import type { PublishedMedia, PublishedProject } from '../services/content/index.js';
import { SeedRefused } from '../database/seeders/seed-helpers.js';

/** Printed before the JSON result, so a caller can find it in the output. */
export const E2E_READ_PROJECT_MARKER = 'E2E_READ_PROJECT';

/** What e2e:read-project prints: the project as brokers' read model returns it, or null. */
export interface E2eReadProjectResult {
  project: PublishedProject | null;
  media: PublishedMedia[];
}

/** The two methods of ProjectReadModel the command calls. */
export interface PublishedProjectReader {
  findPublished(projectId: string): Promise<PublishedProject | null>;
  listPublishedMedia(projectId: string): Promise<PublishedMedia[]>;
}

/** --id <uuid>, checked before anything connects; anything else is refused. */
export function parseProjectIdArg(args: string[]): string {
  let id: string | undefined;
  try {
    ({
      values: { id },
    } = parseArgs({ args, options: { id: { type: 'string' } }, strict: true }));
  } catch {
    throw new SeedRefused('Usage: e2e:read-project --id <project uuid>');
  }
  const parsed = z.uuid().safeParse(id);
  if (!parsed.success) {
    throw new SeedRefused('Usage: e2e:read-project --id <project uuid>');
  }
  return parsed.data;
}

/**
 * The project through ProjectReadModel (published only, BR-08) with its licensed media (BR-14). A
 * project that is not published gives { project: null, media: [] }, which is a result, not an error.
 */
export async function readPublishedProject(
  reader: PublishedProjectReader,
  projectId: string,
): Promise<E2eReadProjectResult> {
  const project = await reader.findPublished(projectId);
  if (!project) {
    return { project: null, media: [] };
  }
  return { project, media: await reader.listPublishedMedia(projectId) };
}

export function formatReadProjectLine(result: E2eReadProjectResult): string {
  return `${E2E_READ_PROJECT_MARKER} ${JSON.stringify(result)}\n`;
}
