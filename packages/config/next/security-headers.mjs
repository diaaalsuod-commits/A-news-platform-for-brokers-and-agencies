/**
 * The one outside host the web apps talk to: OpenFreeMap's style, tiles, glyphs and sprites (NFR-15). The
 * same host as MAP_STYLE_URL in packages/ui/src/map/tiles.ts; a test there compares them.
 */
export const MAP_HOST = 'https://tiles.openfreemap.org';

/**
 * The security headers of every page and file of both web apps (NFR-08, docs/security.md).
 *
 * Inline scripts are allowed, an accepted risk: Next.js writes them into each page, and a code per
 * request would stop the pages from being built ahead. No code of ours writes HTML from data. The map
 * downloads everything with fetch and draws some images from blob: addresses. The development server
 * needs eval for its error overlay and hot reload; production never gets it. HSTS is not here: it
 * belongs to the real server's Caddy (P0.3), not to the local sites.
 *
 * `microphone` allows it to the site itself: broker-web, where a question to the assistant can be spoken
 * (FR-AIA-06). The browser still asks the user first.
 *
 * @param {{ development: boolean, microphone?: boolean }} options
 * @returns {{ key: string, value: string }[]}
 */
export function webSecurityHeaders({ development, microphone = false }) {
  const policy = {
    'default-src': ["'self'"],
    'script-src': ["'self'", "'unsafe-inline'", ...(development ? ["'unsafe-eval'"] : [])],
    'style-src': ["'self'", "'unsafe-inline'"],
    'img-src': ["'self'", 'data:', 'blob:'],
    'connect-src': ["'self'", MAP_HOST],
    'object-src': ["'none'"],
    'frame-src': ["'none'"],
    'frame-ancestors': ["'none'"],
    'base-uri': ["'self'"],
    'form-action': ["'self'"],
  };
  return [
    {
      key: 'Content-Security-Policy',
      value: Object.entries(policy)
        .map(([name, sources]) => `${name} ${sources.join(' ')}`)
        .join('; '),
    },
    {
      key: 'Permissions-Policy',
      value: `camera=(), microphone=(${microphone ? 'self' : ''}), geolocation=()`,
    },
    { key: 'Referrer-Policy', value: 'same-origin' },
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    // A document or WhatsApp opens in a tab of its own, so popups are allowed.
    { key: 'Cross-Origin-Opener-Policy', value: 'same-origin-allow-popups' },
    { key: 'Cross-Origin-Resource-Policy', value: 'same-origin' },
  ];
}
