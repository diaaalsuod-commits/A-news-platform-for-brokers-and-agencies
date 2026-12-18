import { type CatalogGenerationError, type CatalogSnapshot, MARKET } from '@reih/contracts';
import { type Browser, chromium, errors } from 'playwright';
import { FONT_FILES, type PageServer, type PageSession } from './page-server.js';
import { catalogHtml } from './templates.js';

/** A failure with the code the version records (FR-CAT-05). Never free text. */
export class RenderError extends Error {
  override readonly name = 'RenderError';

  constructor(readonly code: CatalogGenerationError) {
    super(code);
  }
}

/** Where the maps come from: the style URL, or (tests) a style object and no network at all. */
export interface MapSource {
  style: string | object;
  /** The only origin the page may reach outside the local page server: the tiles. */
  allowedOrigin: string | null;
}

/** The whole page, maps and images included, must be ready within this time. */
export const PAGE_TIMEOUT_MS = 120_000;

const fontFaces = (base: string) =>
  FONT_FILES.map((file) => {
    const arabic = file.includes('-arabic-arabic-');
    const weight = /-(\d00)-/.exec(file)?.[1] ?? '400';
    return `@font-face { font-family: '${arabic ? 'IBM Plex Sans Arabic' : 'IBM Plex Sans'}'; src: url('${base}fonts/${file}') format('woff2'); font-weight: ${weight}; font-style: normal; font-display: block; }`;
  }).join('\n');

/** Page numbers only: the footer cannot load the embedded fonts, and digits need none. */
const FOOTER = `<div style="width:100%;font-size:8px;color:#6b7280;text-align:center;font-family:sans-serif" dir="ltr"><span class="pageNumber"></span> / <span class="totalPages"></span></div>`;

/**
 * FR-CAT-04: prints a catalog to an A4 PDF with headless Chromium (Playwright), from its snapshot
 * only. One browser for the process, one context per catalog.
 */
export class PlaywrightRenderer {
  private browser: Browser | null = null;

  constructor(
    private readonly pages: PageServer,
    private readonly maps: MapSource,
  ) {}

  async render(
    snapshot: CatalogSnapshot,
    onProgress: (progress: number) => Promise<void>,
  ): Promise<Buffer> {
    const origin = await this.pages.start();
    const browser = await this.browserReady();
    const session: PageSession = {
      html: '',
      fileKeys: new Set(snapshot.fileKeys),
      missing: new Set(),
    };
    const page = this.pages.open(session);
    const context = await browser.newContext({
      viewport: { width: 794, height: 1123 },
      // The browser takes a plain language tag: "ar-AE", without the -u-nu-latn extension.
      locale: new Intl.Locale(MARKET.intlLocales[snapshot.language]).baseName,
      timezoneId: MARKET.timeZone,
    });
    try {
      session.html = catalogHtml(snapshot, {
        file: (key) => `${page.base}files/${key.split('/').map(encodeURIComponent).join('/')}`,
        fontFaces: fontFaces(page.base),
        maps: {
          moduleUrl: `${page.base}vendor/maplibre-gl.mjs`,
          cssUrl: `${page.base}vendor/maplibre-gl.css`,
          style: this.maps.style,
        },
      });
      // Nothing leaves the machine but the map tiles.
      await context.route('**/*', (route) => {
        const requested = new URL(route.request().url());
        if (requested.origin === origin) return route.continue();
        if (this.maps.allowedOrigin && requested.origin === this.maps.allowedOrigin) {
          return route.continue();
        }
        return route.abort('blockedbyclient');
      });
      const view = await context.newPage();
      await view.exposeFunction('__progress', (progress: number) => onProgress(progress));
      await view.goto(`${page.base}catalog.html`, { timeout: PAGE_TIMEOUT_MS });
      await view.waitForFunction(() => (globalThis as { __done?: boolean }).__done === true, null, {
        timeout: PAGE_TIMEOUT_MS,
      });
      if (session.missing.size > 0) throw new RenderError('FILE_MISSING');
      const report = await view.evaluate(
        () =>
          (globalThis as unknown as { __report: { error: string | null; stage: string } }).__report,
      );
      if (report.error) {
        throw new RenderError(report.stage === 'map' ? 'MAP_UNAVAILABLE' : 'RENDER_FAILED');
      }
      await onProgress(85);
      return await view.pdf({
        format: 'A4',
        printBackground: true,
        preferCSSPageSize: true,
        displayHeaderFooter: true,
        headerTemplate: '<span></span>',
        footerTemplate: FOOTER,
      });
    } catch (error) {
      if (error instanceof RenderError) throw error;
      if (error instanceof errors.TimeoutError) throw new RenderError('RENDER_TIMEOUT');
      throw new RenderError('RENDER_FAILED');
    } finally {
      page.close();
      await context.close().catch(() => undefined);
    }
  }

  async close(): Promise<void> {
    const browser = this.browser;
    this.browser = null;
    await browser?.close().catch(() => undefined);
    await this.pages.stop();
  }

  private async browserReady(): Promise<Browser> {
    if (!this.browser?.isConnected()) {
      this.browser = await chromium.launch({ headless: true });
    }
    return this.browser;
  }
}
