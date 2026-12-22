import type { NextFunction, Request, Response } from 'express';

/**
 * The headers of every answer of the API (NFR-08), errors included. A handler that sets one of them
 * wins: photos, logos and signed files keep their own Cache-Control and Content-Security-Policy.
 */
export const API_HEADERS = {
  // Answers carry personal data and signed links, so no cache keeps them.
  'Cache-Control': 'no-store',
  // An answer is data: opened as a page it loads nothing, and no page may show it in a frame.
  'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
} as const;

export function securityHeaders(_request: Request, response: Response, next: NextFunction): void {
  response.set(API_HEADERS);
  next();
}
