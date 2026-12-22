import { createHmac, timingSafeEqual } from 'node:crypto';
import { extname } from 'node:path';
import { Inject, Injectable } from '@nestjs/common';
import { ENV, type Env } from '../../config/index.js';
import { fileKinds } from './file-types.js';

/**
 * Links end on a fixed five-minute boundary, five to ten minutes ahead (SRS 3.2: short-lived), so
 * opening the same card again gives the same links and the browser's cache works.
 */
const EXPIRY_STEP_SECONDS = 5 * 60;
const MIN_TTL_SECONDS = 5 * 60;
const DOWNLOAD_PATH = '/api/v1/files';

/** Keeps a downloaded SVG from running anything, even when opened directly (NFR-08). */
export const SVG_CONTENT_SECURITY_POLICY =
  "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'";

/**
 * Every other file. Only framing is refused: a stricter policy would also stop the browser's own PDF
 * and video viewers when the file is opened in a tab (FR-PRJ-06).
 */
export const FILE_CONTENT_SECURITY_POLICY = "frame-ancestors 'none'";

/** Short-lived download links (SRS 3.2). The signature is the authentication of the download. */
@Injectable()
export class SignedUrls {
  private readonly secret: string;

  constructor(@Inject(ENV) env: Env) {
    this.secret = env.URL_SIGNING_SECRET;
  }

  /**
   * A path on the API that works from either web app for five to ten minutes. With download, the
   * browser saves the file instead of showing it; that choice is not part of the signature.
   */
  sign(key: string, { download = false } = {}): string {
    const earliest = Date.now() / 1000 + MIN_TTL_SECONDS;
    const expires = String(Math.ceil(earliest / EXPIRY_STEP_SECONDS) * EXPIRY_STEP_SECONDS);
    const path = key.split('/').map(encodeURIComponent).join('/');
    const link = `${DOWNLOAD_PATH}/${path}?expires=${expires}&signature=${this.signatureOf(key, expires)}`;
    return download ? `${link}&download=1` : link;
  }

  verify(key: string, expires: string | undefined, signature: string | undefined): boolean {
    if (!expires || !signature || !/^\d+$/.test(expires)) {
      return false;
    }
    const given = Buffer.from(signature);
    const expected = Buffer.from(this.signatureOf(key, expires));
    return (
      given.length === expected.length &&
      timingSafeEqual(given, expected) &&
      Number(expires) > Date.now() / 1000
    );
  }

  private signatureOf(key: string, expires: string): string {
    return createHmac('sha256', this.secret).update(`${key}\n${expires}`).digest('base64url');
  }
}

/** The headers a download of this file must carry, whichever endpoint serves it. */
export function downloadHeaders(key: string): Record<string, string> {
  const extension = extname(key).slice(1).toLowerCase();
  const kind = Object.values(fileKinds).find((type) => type.extension === extension);
  return {
    'Content-Type': kind?.mimeType ?? 'application/octet-stream',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy':
      extension === fileKinds.svg.extension
        ? SVG_CONTENT_SECURITY_POLICY
        : FILE_CONTENT_SECURITY_POLICY,
  };
}
