import { randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { request as httpRequest } from 'node:http';
import type { AddressInfo, Server } from 'node:net';
import { join } from 'node:path';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { FileStorage, SignedUrls } from '../../../src/support/files/index.js';
import { API_PREFIX } from '../../../src/app.setup.js';
import { useIdentityApp } from '../../support/identity-app.js';

const CONTENT = Buffer.from(Array.from({ length: 1000 }, (_, i) => i % 256));

/** GET /files/*key: downloads by signed link, without a session (SRS 3.2, NFR-08). */
describe('signed file downloads (SRS 3.2, FR-PRJ-06, NFR-08)', () => {
  const h = useIdentityApp();
  let urls: SignedUrls;

  beforeAll(async () => {
    urls = h.app.get(SignedUrls);
    await new Promise<void>((resolve) => (h.server() as Server).listen(0, '127.0.0.1', resolve));
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  function stored(extension: string, content: Buffer | string = CONTENT): string {
    const key = `project-media/${randomUUID()}.${extension}`;
    mkdirSync(join(h.filesDir, 'project-media'), { recursive: true });
    writeFileSync(join(h.filesDir, key), content);
    return key;
  }
  /** A signed link as the tests' helper takes it, without /api/v1. */
  const link = (key: string, options?: { download: boolean }) =>
    urls.sign(key, options).slice(`/${API_PREFIX}`.length);

  /** The path exactly as given: an HTTP client library would tidy "..". */
  const raw = (path: string) =>
    new Promise<number>((resolve, reject) => {
      const { port } = (h.server() as Server).address() as AddressInfo;
      httpRequest({ host: '127.0.0.1', port, path, method: 'GET' }, (response) => {
        response.resume();
        resolve(response.statusCode ?? 0);
      })
        .on('error', reject)
        .end();
    });

  it('FR-PRJ-06 a signed link serves the file with no session, shown or saved', async () => {
    const key = stored('pdf');
    const shown = await h.get(link(key)).buffer(true);
    expect(shown.status).toBe(200);
    expect(shown.headers).toMatchObject({
      'content-type': 'application/pdf',
      'content-length': '1000',
      'content-disposition': 'inline',
      'x-content-type-options': 'nosniff',
      'accept-ranges': 'bytes',
    });
    expect((shown.body as Buffer).equals(CONTENT)).toBe(true);

    const saved = await h.get(link(key, { download: true })).buffer(true);
    expect(saved.status).toBe(200);
    expect(saved.headers['content-disposition']).toBe('attachment');
    expect(saved.headers['content-type']).toBe('application/pdf');
    expect((saved.body as Buffer).equals(CONTENT)).toBe(true);
  });

  it('NFR-08 an SVG logo carries the CSP that runs nothing', async () => {
    const response = await h.get(link(stored('svg', '<svg xmlns="http://www.w3.org/2000/svg"/>')));
    expect(response.headers['content-security-policy']).toContain("default-src 'none'");
    expect(response.headers['content-type']).toContain('image/svg+xml');
  });

  it('SRS 3.2 the browser may keep a file only while its link lasts', async () => {
    const path = link(stored('png'));
    const { headers } = await h.get(path);
    const maxAge = Number(/^private, max-age=(\d+)$/.exec(headers['cache-control'] as string)?.[1]);
    const left = Number(new URLSearchParams(path.split('?')[1]).get('expires')) - Date.now() / 1000;
    expect(maxAge).toBeGreaterThanOrEqual(Math.floor(left));
    expect(maxAge).toBeLessThanOrEqual(Math.ceil(left) + 1);
    expect(maxAge).toBeLessThanOrEqual(600);
  });

  it('SRS 3.2 an expired, changed or unsigned link is refused with 403', async () => {
    const key = stored('pdf');
    const path = link(key);
    const [file, query] = path.split('?') as [string, string];
    const params = new URLSearchParams(query);
    const signature = params.get('signature') as string;
    const expires = params.get('expires') as string;
    const other = signature.startsWith('A') ? 'B' : 'A';

    for (const changed of [
      file,
      `${file}?expires=${expires}`,
      `${file}?expires=${expires}&signature=${other}${signature.slice(1)}`,
      `${file}?expires=${expires}&signature=short`,
      `${file}?expires=${Number(expires) + 300}&signature=${signature}`,
      `${file}?expires=${expires}&signature=${signature}&signature=${signature}`,
      `/files/${stored('pdf')}?${query}`,
    ]) {
      const response = await h.get(changed);
      expect(response.status, changed).toBe(403);
      expect(response.body.error.code).toBe('FORBIDDEN');
    }

    vi.spyOn(Date, 'now').mockReturnValue(Number(expires) * 1000);
    expect((await h.get(path)).status).toBe(403);
  });

  it('NFR-08 a key that is not a stored key is refused before the disk is touched', async () => {
    const files = h.app.get(FileStorage);
    const touched = [
      vi.spyOn(files, 'sizeOf'),
      vi.spyOn(files, 'openRead'),
      vi.spyOn(files, 'openDownload'),
    ];
    const base = `/${API_PREFIX}/files`;
    const name = `${randomUUID()}.pdf`;
    const signed = (key: string, written = key) => {
      // Signed with the real secret: the key form alone must stop it.
      const query = urls.sign(key).split('?')[1] as string;
      return `${base}/${written}?${query}`;
    };
    for (const path of [
      signed(`../${name}`),
      signed(`project-media/../../${name}`),
      signed(`../${name}`, `..%2F${name}`),
      signed(`../${name}`, `%2e%2e/${name}`),
      signed(`../${name}`, `%2e%2e%2f${name}`),
      signed(`project-media/${name}`, `project-media%2F${name}`),
      signed(`..\\${name}`, `..%5C${name}`),
      signed(`project-media\\${name}`, `project-media\\${name}`),
      signed(`/etc/${name}`, `%2Fetc/${name}`),
      signed(`/etc/${name}`, `/etc/${name}`),
      signed(`C:/Windows/${name}`),
      signed(`project-media/${name}\0.pdf`, `project-media/${name}%00.pdf`),
      signed('project-media/notes.pdf'),
      signed('.env'),
      signed(`project-media/${randomUUID()}.html`),
      `${base}/project-media/%E0%A4%A?expires=1&signature=x`,
      `${base}/`,
    ]) {
      expect([400, 404], path).toContain(await raw(path));
    }
    for (const spy of touched) expect(spy).not.toHaveBeenCalled();
  });

  it('a signed link to a file that is missing on disk answers 404', async () => {
    const response = await h.get(link(`project-media/${randomUUID()}.pdf`));
    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('NOT_FOUND');
  });

  it('FR-PRJ-06 a video is sent in the parts a player asks for', async () => {
    const path = link(stored('mp4'));
    for (const [range, start, end] of [
      ['bytes=0-99', 0, 99],
      ['bytes=500-', 500, 999],
      ['bytes=-10', 990, 999],
    ] as const) {
      const response = await h.get(path).set('Range', range).buffer(true);
      expect(response.status, range).toBe(206);
      expect(response.headers).toMatchObject({
        'content-type': 'video/mp4',
        'content-range': `bytes ${start}-${end}/1000`,
        'content-length': String(end - start + 1),
      });
      const body = response.body as Buffer;
      expect(body.equals(CONTENT.subarray(start, end + 1)), range).toBe(true);
    }

    const beyond = await h.get(path).set('Range', 'bytes=1000-');
    expect(beyond.status).toBe(416);
    expect(beyond.headers['content-range']).toBe('bytes */1000');

    const conditional = await h.get(path).set('Range', 'bytes=0-9').set('If-Range', '"old"');
    expect(conditional.status).toBe(200);
    expect(conditional.headers['content-length']).toBe('1000');
  });

  it('NFR-08 the signature of a link never reaches the log', async () => {
    const path = link(stored('png'));
    const signature = new URLSearchParams(path.split('?')[1]).get('signature') as string;
    const [file] = path.split('?') as [string];
    await h.get(path).expect(200);
    await h.get(`${file}?expires=1&signature=${signature}`).expect(403);
    await vi.waitFor(() => {
      const lines = h.logLines.filter((line) => line.includes(file));
      expect(lines.length).toBeGreaterThanOrEqual(2);
      for (const line of lines) expect(line).toContain('signature=[Redacted]');
    });
    expect(h.logLines.join('\n')).not.toContain(signature);
  });
});
