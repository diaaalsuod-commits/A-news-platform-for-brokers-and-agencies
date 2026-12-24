import { MAP_HOST, webSecurityHeaders } from '@reih/config/next/security-headers';
import { describe, expect, it } from 'vitest';
import { MAP_STYLE_URL } from './map/tiles';

const headersOf = (development: boolean) =>
  Object.fromEntries(webSecurityHeaders({ development }).map(({ key, value }) => [key, value]));

/** The policy as { directive: [sources] }. */
const policyOf = (development: boolean) => {
  const parts = (headersOf(development)['Content-Security-Policy'] ?? '').split('; ');
  return Object.fromEntries(
    parts.map((part) => {
      const [name = '', ...sources] = part.split(' ');
      return [name, sources] as const;
    }),
  );
};

describe('security headers of both web apps (NFR-08)', () => {
  it('NFR-08 the production policy: inline scripts only, no eval, no frame, no plugin', () => {
    expect(policyOf(false)).toEqual({
      'default-src': ["'self'"],
      'script-src': ["'self'", "'unsafe-inline'"],
      'style-src': ["'self'", "'unsafe-inline'"],
      'img-src': ["'self'", 'data:', 'blob:'],
      'connect-src': ["'self'", 'https://tiles.openfreemap.org'],
      'object-src': ["'none'"],
      'frame-src': ["'none'"],
      'frame-ancestors': ["'none'"],
      'base-uri': ["'self'"],
      'form-action': ["'self'"],
    });
  });

  it('NFR-08 development adds eval for scripts, and changes nothing else', () => {
    const { 'script-src': production, ...rest } = policyOf(false);
    const { 'script-src': development, ...same } = policyOf(true);
    expect(development).toEqual([...(production ?? []), "'unsafe-eval'"]);
    expect(same).toEqual(rest);
  });

  it('NFR-15 the one outside host is the one of the map style', () => {
    expect(new URL(MAP_STYLE_URL).origin).toBe(MAP_HOST);
  });

  it('NFR-08 FR-AIA-06 the microphone for an app that asks for it, and for its own pages only', () => {
    const headers = webSecurityHeaders({ development: false, microphone: true });
    expect(headers.find(({ key }) => key === 'Permissions-Policy')?.value).toBe(
      'camera=(), microphone=(self), geolocation=()',
    );
  });

  it('NFR-08 no camera, microphone or location otherwise, and no HSTS on the local sites', () => {
    const headers = headersOf(false);
    expect(headers['Permissions-Policy']).toBe('camera=(), microphone=(), geolocation=()');
    expect(headers['X-Content-Type-Options']).toBe('nosniff');
    expect(headers['Referrer-Policy']).toBe('same-origin');
    expect(headers).not.toHaveProperty('Strict-Transport-Security');
  });
});
