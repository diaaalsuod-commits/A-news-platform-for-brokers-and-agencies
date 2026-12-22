import { randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Response } from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { SignedUrls } from '../../../src/support/files/index.js';
import { useIdentityApp } from '../../support/identity-app.js';

const PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.alloc(64),
]);

describe('NFR-08 security headers of the API', () => {
  const h = useIdentityApp();
  let session: string;

  beforeAll(async () => {
    session = await h.sessionFor((await h.createUser({ role: 'agency_admin' })).email);
  });

  const expectCommon = (response: Response, what: string) => {
    expect(response.headers['x-content-type-options'], what).toBe('nosniff');
    expect(response.headers['referrer-policy'], what).toBe('no-referrer');
    expect(response.headers['cross-origin-resource-policy'], what).toBe('same-origin');
    expect(response.headers['content-security-policy'], what).toContain("frame-ancestors 'none'");
    expect(response.headers, what).not.toHaveProperty('x-powered-by');
  };

  it('NFR-08 every JSON answer, errors included, is not cached, not framed and names no framework', async () => {
    const answers: [string, number, Response][] = [
      ['health', 200, await h.get('/health')],
      ['the own account', 200, await h.get('/me', session)],
      ['no session', 401, await h.get('/me')],
      ['a wrong role', 403, await h.get('/admin/settings', session)],
      ['an unknown route', 404, await h.get('/nothing-here', session)],
      [
        'a refused body',
        400,
        await h.send('patch', '/me/preferences', { session, body: { a: 1 } }),
      ],
      ['a file with no signature', 403, await h.get(`/files/logos/${randomUUID()}.png`)],
    ];
    for (const [what, status, response] of answers) {
      expect(response.status, what).toBe(status);
      expectCommon(response, what);
      expect(response.headers['cache-control'], what).toBe('no-store');
      expect(response.headers['content-security-policy'], what).toBe(
        "default-src 'none'; frame-ancestors 'none'",
      );
    }
  });

  it('NFR-08 photos, logos and signed files keep their own cache headers and are not framed', async () => {
    const attach = (field: string) => ({ field, content: PNG, filename: 'x.png' });
    await h.send('put', '/me/photo', { session, attach: attach('photo') });
    await h.send('put', '/agency/branding/logo', { session, attach: attach('logo') });
    const key = `project-media/${randomUUID()}.png`;
    mkdirSync(join(h.filesDir, 'project-media'), { recursive: true });
    writeFileSync(join(h.filesDir, key), PNG);
    const link = h.app.get(SignedUrls).sign(key).replace('/api/v1', '');

    for (const [url, cache] of [
      ['/me/photo', /^private$/],
      ['/agency/branding/logo', /^private$/],
      [link, /^private, max-age=\d+$/],
    ] as const) {
      const response = await h.get(url, session);
      expect(response.status, url).toBe(200);
      expectCommon(response, url);
      expect(response.headers['cache-control'], url).toMatch(cache);
      // The browser's own viewers must still open the file in a tab.
      expect(response.headers['content-security-policy'], url).toBe("frame-ancestors 'none'");
    }
  });
});
