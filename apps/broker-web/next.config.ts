import { loadAppUrls } from '@reih/config/next/app-urls';
import { webSecurityHeaders } from '@reih/config/next/security-headers';
import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

// Only APP_URL and OPS_URL come from the root .env; no other value reaches this app.
loadAppUrls(new URL('../../.env', import.meta.url));

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

const config: NextConfig = {
  transpilePackages: ['@reih/ui'],
  // NFR-08: the pages do not name the framework, and every page and file has the same headers.
  poweredByHeader: false,
  // A file that does not exist, outside /ar and /en (the proxy leaves addresses with a dot alone): the
  // "not found" page in the language the apps open in (D-04). A pass-through app/layout.tsx with a
  // not-found.tsx beside it is not the way: `next dev` then reloads some pages for ever (docs/decisions.md).
  rewrites: async () => [
    { source: '/:path((?!ar/|en/|api/|_next/).*\\..*)', destination: '/ar/:path' },
  ],
  headers: async () => [
    {
      source: '/:path*',
      headers: webSecurityHeaders({
        development: process.env.NODE_ENV === 'development',
        microphone: true,
      }),
    },
  ],
  // Off in both apps, as in the Operations Dashboard, where the dev-mode indicator covered the
  // sidebar's controls; build errors still open Next's overlay (docs/decisions.md, D2a).
  devIndicators: false,
  // Pages are opened through Caddy, not directly on the dev port.
  allowedDevOrigins: ['app.localhost'],
};

export default withNextIntl(config);
