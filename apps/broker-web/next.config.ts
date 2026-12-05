import { loadAppUrls } from '@reih/config/next/app-urls';
import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

// Only APP_URL and OPS_URL come from the root .env; no other value reaches this app.
loadAppUrls(new URL('../../.env', import.meta.url));

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

const config: NextConfig = {
  transpilePackages: ['@reih/ui'],
  // Off in both apps, as in the Operations Dashboard, where the dev-mode indicator covered the
  // sidebar's controls; build errors still open Next's overlay (docs/decisions.md, D2a).
  devIndicators: false,
  // Pages are opened through Caddy, not directly on the dev port.
  allowedDevOrigins: ['app.localhost'],
};

export default withNextIntl(config);
