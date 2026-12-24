import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { messages } from '@reih/i18n';
import { describe, expect, it } from 'vitest';

const APPS = join(import.meta.dirname, '../../../apps');

/** The heading message that each page of an app names for its title; null when it names none. */
function titlesOf(app: string): [page: string, key: string | null][] {
  const root = join(APPS, app, 'src/app/[locale]');
  return readdirSync(root, { recursive: true })
    .map((name) => String(name).replaceAll('\\', '/'))
    .filter((name) => name.endsWith('page.tsx'))
    .map((name) => {
      const source = readFileSync(join(root, name), 'utf8');
      const key = /export const generateMetadata = pageTitle\('([\w.]+)'(?:, 'ops')?\);/.exec(
        source,
      )?.[1];
      return [name, key ?? null];
    });
}

const messageAt = (language: 'ar' | 'en', key: string): unknown =>
  key
    .split('.')
    .reduce<unknown>((tree, part) => (tree as Record<string, unknown>)?.[part], messages[language]);

describe('page titles (WCAG 2.4.2)', () => {
  it.each(['broker-web', 'ops-web'])(
    'NFR-14 every page of %s has a title of its own, in both languages',
    (app) => {
      // The Broker Web App's home only sends the user to the map.
      const pages = titlesOf(app).filter(([page]) => app !== 'broker-web' || page !== 'page.tsx');
      expect(pages.length).toBeGreaterThan(11);
      expect(pages.filter(([, key]) => key === null)).toEqual([]);
      for (const language of ['ar', 'en'] as const) {
        const texts = pages.map(([, key]) => messageAt(language, key!));
        // A plain text: a title has no values and no tags.
        for (const text of texts) expect(text).toMatch(/^[^{}<>]+$/);
        expect(new Set(texts).size, `${app}: two pages with one title`).toBe(texts.length);
      }
    },
  );
});
