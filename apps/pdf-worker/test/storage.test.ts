import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { filesRoot } from '../src/env.js';
import { isStoredKey, PageServer } from '../src/render/page-server.js';
import { fontsDir, vendorDir } from '../src/render/assets.js';
import { PdfFiles, TEMP_DIRECTORY } from '../src/storage/pdf-files.js';

const VERSION = '9e7d8f0a-0a1b-4c2d-9e3f-4a5b6c7d8e9f';
const KEY = 'project-media/0b8a9c1e-1d2f-4a3b-8c4d-5e6f7a8b9c0d.png';

describe('PDF files and the page server (FR-CAT-06, NFR-08)', () => {
  let root: string;
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'reih-storage-'));
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  it('FR-CAT-06 each run writes its own whole PDF under catalog-pdfs/<version>/, as the API names files', async () => {
    const files = new PdfFiles(root);
    const one = await files.write(VERSION, Buffer.from('%PDF-1.7 one'));
    const two = await files.write(VERSION, Buffer.from('%PDF-1.7 two'));
    for (const key of [one, two]) {
      expect(key.startsWith(`catalog-pdfs/${VERSION}/`)).toBe(true);
      expect(isStoredKey(key)).toBe(true);
    }
    expect(two).not.toBe(one);
    expect(readFileSync(join(root, one), 'utf8')).toBe('%PDF-1.7 one');
    expect(readFileSync(join(root, two), 'utf8')).toBe('%PDF-1.7 two');
    await files.remove(two);
    expect([existsSync(join(root, one)), existsSync(join(root, two))]).toEqual([true, false]);
  });

  it('FR-CAT-05 temporary files a stopped worker left are removed after an hour', async () => {
    const files = new PdfFiles(root);
    mkdirSync(join(root, TEMP_DIRECTORY));
    const old = join(root, TEMP_DIRECTORY, 'old');
    const fresh = join(root, TEMP_DIRECTORY, 'fresh');
    writeFileSync(old, 'x');
    writeFileSync(fresh, 'x');
    const hoursAgo = Date.now() / 1000 - 2 * 3600;
    utimesSync(old, hoursAgo, hoursAgo);
    expect(await files.sweepTemp()).toBe(1);
    expect([existsSync(old), existsSync(fresh)]).toEqual([false, true]);
  });

  it('NFR-08 a stored key is folder/uuid.ext and nothing else', () => {
    expect(isStoredKey(KEY)).toBe(true);
    for (const bad of [
      '../etc/passwd',
      '/abs/0b8a9c1e-1d2f-4a3b-8c4d-5e6f7a8b9c0d.png',
      'a\\b.png',
      'x.png',
    ]) {
      expect(isStoredKey(bad), bad).toBe(false);
    }
  });

  it('NFR-08 a page gets only the stored files its snapshot names; any other is refused and noted', async () => {
    mkdirSync(join(root, 'project-media'));
    writeFileSync(join(root, KEY), 'png');
    const other = 'project-media/1c9b0d2f-2e3a-4b4c-9d5e-6f7a8b9c0d1e.png';
    writeFileSync(join(root, other), 'png');
    const server = new PageServer({ filesRoot: root, fontsDir, vendorDir });
    await server.start();
    const missing = new Set<string>();
    const page = server.open({ html: '<p>x</p>', fileKeys: new Set([KEY]), missing });
    try {
      const get = (path: string) => fetch(`${page.base}${path}`);
      expect((await get('catalog.html')).status).toBe(200);
      expect((await get(`files/${KEY}`)).status).toBe(200);
      expect((await get(`files/${other}`)).status).toBe(404);
      expect((await get('files/..%2F..%2Fetc%2Fpasswd')).status).toBe(404);
      expect((await get('fonts/ibm-plex-sans-arabic-arabic-400-normal.woff2')).status).toBe(200);
      expect((await get('fonts/LICENSE-IBM-Plex-Sans')).status).toBe(404);
      expect((await get('vendor/maplibre-gl.mjs')).status).toBe(200);
      expect([...missing]).toEqual([other, '../../etc/passwd']);
      page.close();
      expect((await get('catalog.html')).status).toBe(404);
    } finally {
      await server.stop();
    }
  });

  it("FR-CAT-05 a relative FILES_DIR is the API's folder, so both use the same files", () => {
    expect(filesRoot('./.data/files').replaceAll('\\', '/')).toMatch(/apps\/api\/\.data\/files$/);
    const absolute = join(root, 'files');
    expect(filesRoot(absolute)).toBe(absolute);
  });
});
