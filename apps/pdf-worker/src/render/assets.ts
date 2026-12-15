import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';

/**
 * The embedded fonts: IBM Plex Sans and IBM Plex Sans Arabic (SIL OFL 1.1), the files the web apps
 * use, read from packages/ui/fonts in the repository (no copy, Phase 7 plan Q13). This file is two
 * levels below apps/pdf-worker in src/ and in dist/ alike. The Docker image must carry that folder.
 */
export const fontsDir = resolve(import.meta.dirname, '../../../../packages/ui/fonts');

/** maplibre-gl's dist folder: the module, its worker and its stylesheet. */
export const vendorDir = resolve(
  dirname(createRequire(import.meta.url).resolve('maplibre-gl/package.json')),
  'dist',
);
