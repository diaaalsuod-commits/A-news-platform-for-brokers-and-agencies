import { randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';

/** What one render serves: its page, and the stored files its snapshot names (and nothing else). */
export interface PageSession {
  html: string;
  /** snapshot.fileKeys: the only stored files this page may load. */
  fileKeys: ReadonlySet<string>;
  /** Keys that were asked for but are not on disk. */
  missing: Set<string>;
}

export interface PageServerOptions {
  filesRoot: string;
  fontsDir: string;
  /** maplibre-gl's dist folder. */
  vendorDir: string;
}

/** The fonts and MapLibre files a page may load, by name: nothing else of those folders. */
export const FONT_FILES = [
  'ibm-plex-sans-latin-400-normal.woff2',
  'ibm-plex-sans-latin-600-normal.woff2',
  'ibm-plex-sans-latin-700-normal.woff2',
  'ibm-plex-sans-arabic-arabic-400-normal.woff2',
  'ibm-plex-sans-arabic-arabic-600-normal.woff2',
  'ibm-plex-sans-arabic-arabic-700-normal.woff2',
] as const;
const VENDOR_FILES = [
  'maplibre-gl.mjs',
  'maplibre-gl-shared.mjs',
  'maplibre-gl-worker.mjs',
  'maplibre-gl.css',
];

const TYPES: Record<string, string> = {
  html: 'text/html; charset=utf-8',
  mjs: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8',
  woff2: 'font/woff2',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  svg: 'image/svg+xml',
};

/**
 * A key as FileStorage writes it: folder/uuid.ext, with no "..", no absolute path and no
 * backslash. The same rule as apps/api/src/support/files/file-storage.ts (isStoredKey).
 */
export function isStoredKey(key: string): boolean {
  return /^[a-z0-9_-]+(\/[a-z0-9_-]+)*\/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.[a-z0-9]+$/.test(
    key,
  );
}

/**
 * A server on 127.0.0.1 for the pages Chromium prints. Each render gets its own random path, which
 * serves its HTML, the embedded fonts, MapLibre, and the stored files of its own snapshot only.
 * Chromium loads everything from here; every other request is blocked by the renderer, except the
 * map tiles.
 */
export class PageServer {
  private server: Server | null = null;
  private origin = '';
  private readonly sessions = new Map<string, PageSession>();

  constructor(private readonly options: PageServerOptions) {}

  async start(): Promise<string> {
    if (this.server) return this.origin;
    const server = createServer((request, response) => {
      void this.answer(request.url ?? '/', response);
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    this.server = server;
    this.origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    return this.origin;
  }

  /** Registers a page; the returned base URL ends with a slash. */
  open(session: PageSession): { base: string; close: () => void } {
    const token = randomUUID();
    this.sessions.set(token, session);
    return { base: `${this.origin}/r/${token}/`, close: () => this.sessions.delete(token) };
  }

  async stop(): Promise<void> {
    const server = this.server;
    this.server = null;
    if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
  }

  private async answer(url: string, response: ServerResponse): Promise<unknown> {
    const match = /^\/r\/([0-9a-f-]{36})\/(.*)$/.exec(url.split('?')[0] ?? '');
    const session = match ? this.sessions.get(match[1] as string) : undefined;
    const path = match?.[2] ?? '';
    if (!session) return this.notFound(response);
    if (path === 'catalog.html') {
      response.writeHead(200, { 'Content-Type': TYPES.html, 'Cache-Control': 'no-store' });
      response.end(session.html);
      return;
    }
    if (path.startsWith('fonts/')) {
      const name = path.slice('fonts/'.length);
      if (!(FONT_FILES as readonly string[]).includes(name)) return this.notFound(response);
      return this.send(join(this.options.fontsDir, name), response);
    }
    if (path.startsWith('vendor/')) {
      const name = path.slice('vendor/'.length);
      if (!VENDOR_FILES.includes(name)) return this.notFound(response);
      return this.send(join(this.options.vendorDir, name), response);
    }
    if (path.startsWith('files/')) {
      const key = decodeURIComponent(path.slice('files/'.length));
      if (!isStoredKey(key) || !session.fileKeys.has(key)) {
        // A page asked for a file its snapshot does not name: never served, and the render fails.
        session.missing.add(key);
        return this.notFound(response);
      }
      const sent = await this.send(join(this.options.filesRoot, key), response);
      if (!sent) session.missing.add(key);
      return;
    }
    this.notFound(response);
  }

  /** Streams a file; false when it is not there. */
  private async send(path: string, response: ServerResponse): Promise<boolean> {
    try {
      const info = await stat(path);
      if (!info.isFile()) throw new Error('not a file');
    } catch {
      this.notFound(response);
      return false;
    }
    const extension = path.slice(path.lastIndexOf('.') + 1).toLowerCase();
    response.writeHead(200, {
      'Content-Type': TYPES[extension] ?? 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff',
    });
    createReadStream(path).pipe(response);
    return true;
  }

  private notFound(response: ServerResponse): void {
    response.writeHead(404, { 'Content-Type': 'text/plain' });
    response.end('Not found');
  }
}
