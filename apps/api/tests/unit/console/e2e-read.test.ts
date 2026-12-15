import { describe, expect, it, vi } from 'vitest';
import type { PublishedMedia, PublishedProject } from '../../../src/services/content/index.js';
import { SeedRefused } from '../../../src/database/seeders/seed-helpers.js';
import {
  E2E_READ_PROJECT_MARKER,
  formatReadProjectLine,
  parseProjectIdArg,
  readPublishedProject,
} from '../../../src/console/e2e-read.js';

const ID = '0b9c2a64-3c1e-4c55-9a77-5d2f1f0e8a11';

describe('e2e:read-project arguments', () => {
  it('takes --id <uuid>', () => {
    expect(parseProjectIdArg(['--id', ID])).toBe(ID);
    expect(parseProjectIdArg([`--id=${ID}`])).toBe(ID);
  });

  it.each([[[]], [['--id']], [['--id', 'not-a-uuid']], [['--id', ID, '--other', 'x']], [[ID]]])(
    'refuses %j',
    (args) => {
      expect(() => parseProjectIdArg(args)).toThrow(SeedRefused);
      expect(() => parseProjectIdArg(args)).toThrow(/--id <project uuid>/);
    },
  );
});

describe('e2e:read-project result', () => {
  const project = { id: ID, nameEn: 'Published' } as unknown as PublishedProject;
  const media = [{ id: 'm1', type: 'image' }] as unknown as PublishedMedia[];

  it('returns the published project with its licensed media from the read model', async () => {
    const reader = {
      findPublished: vi.fn().mockResolvedValue(project),
      listPublishedMedia: vi.fn().mockResolvedValue(media),
    };
    await expect(readPublishedProject(reader, ID)).resolves.toEqual({ project, media });
    expect(reader.findPublished).toHaveBeenCalledWith(ID);
    expect(reader.listPublishedMedia).toHaveBeenCalledWith(ID);
  });

  it('returns { project: null, media: [] } for a project that is not published', async () => {
    const reader = {
      findPublished: vi.fn().mockResolvedValue(null),
      listPublishedMedia: vi.fn(),
    };
    await expect(readPublishedProject(reader, ID)).resolves.toEqual({ project: null, media: [] });
    expect(reader.listPublishedMedia).not.toHaveBeenCalled();
  });

  it('prints one line: the marker, then the JSON', () => {
    expect(formatReadProjectLine({ project: null, media: [] })).toBe(
      `${E2E_READ_PROJECT_MARKER} {"project":null,"media":[]}\n`,
    );
  });
});
