import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';
import { languageProxy } from './proxy';
import { LOCALE_COOKIE } from './routing';

const open = (path: string, headers: Record<string, string>) =>
  languageProxy(
    new NextRequest(`https://app.localhost${path}`, {
      headers: { 'sec-fetch-dest': 'document', ...headers },
    }),
  );
const target = (response: Response) =>
  new URL(response.headers.get('location') as string, 'https://app.localhost').pathname;

describe('the language of a visit before login (FR-ACC-06, D-04)', () => {
  it.each(['en-US,en;q=0.9', 'ar-SY,ar;q=0.9', 'fr-FR', ''])(
    'FR-ACC-06 a first visit opens in Arabic with the browser language "%s"',
    (language) => {
      const response = open('/', language ? { 'accept-language': language } : {});
      expect(response.status).toBe(307);
      expect(target(response)).toBe('/ar');
    },
  );

  it('FR-ACC-06 the saved language wins over the default and over the browser', () => {
    expect(
      target(open('/login', { cookie: `${LOCALE_COOKIE}=en`, 'accept-language': 'ar-SY' })),
    ).toBe('/en/login');
    expect(
      target(open('/login', { cookie: `${LOCALE_COOKIE}=ar`, 'accept-language': 'en-US' })),
    ).toBe('/ar/login');
  });

  it('FR-ACC-06 a language in the address is kept, and remembered when it is not the default', () => {
    const english = open('/en/login', { 'accept-language': 'en-US' });
    expect(english.headers.get('location')).toBeNull();
    expect(english.cookies.get(LOCALE_COOKIE)?.value).toBe('en');
    const arabic = open('/ar/login', { 'accept-language': 'en-US' });
    expect(arabic.headers.get('location')).toBeNull();
  });
});
