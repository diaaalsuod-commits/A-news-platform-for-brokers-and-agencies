import createMiddleware from 'next-intl/middleware';
import { NextRequest, type NextResponse } from 'next/server';
import { routing } from './routing';

const handleLanguage = createMiddleware(routing);

/**
 * The proxy of both web apps. FR-ACC-06 (owner decision of 2026-12-18): a first visit opens in Arabic
 * whatever the browser's language is, and a saved choice (the cookie) wins. next-intl would ask the
 * Accept-Language header between the two, so the request it sees has none. localeDetection: false is
 * not the same: it would ignore the cookie as well.
 */
export function languageProxy(request: NextRequest): NextResponse {
  const headers = new Headers(request.headers);
  headers.delete('accept-language');
  return handleLanguage(new NextRequest(request, { headers }));
}
