import { execSync } from 'node:child_process';
import { resolve } from 'node:path';
import { type Browser, expect, type Page } from '@playwright/test';
import { messages } from '@reih/i18n';
import { clearRateLimits } from '../rate-limits';
import { noteCreated, trackCreated } from './e2e-content';

export const MAILPIT_API = `${process.env.MAILPIT_URL ?? 'http://localhost:8025'}/api/v1`;
const REPO_ROOT = resolve(import.meta.dirname, '../../..');
const en = messages.en;

/** A message as the screen shows it: its values filled in and its rich-text tags removed. */
export function shown(message: string, values: Record<string, string | number> = {}): string {
  return Object.entries(values)
    .reduce((text, [key, value]) => text.replaceAll(`{${key}}`, String(value)), message)
    .replace(/<\/?[a-z]+>/g, '');
}

const MONTHS = {
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec'],
  ar: [
    ['كانون الثاني', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران'],
    ['تموز', 'آب', 'أيلول', 'تشرين الأول', 'تشرين الثاني', 'كانون الأول'],
  ].flat(),
};

/** A day (YYYY-MM-DD) as the screens show it (NFR-06), written here on its own. */
export function dayText(day: string, language: 'ar' | 'en' = 'en'): string {
  const [year, month, date] = day.split('-').map(Number) as [number, number, number];
  return `${date} ${MONTHS[language][month - 1]} ${year}`;
}

/** A 1×1 PNG made here (D-02): the API judges the type by these bytes. */
export const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);

/** The password every account activated by the e2e tests gets. */
export const PASSWORD = 'e2e-password-long-1';
export const OPS = 'https://ops.localhost';

export async function logIn(page: Page, app: string, email: string, password = PASSWORD) {
  await page.goto(`${app}/en/login`);
  await page.getByLabel(en.auth.login.email).fill(email);
  await page.getByLabel(en.auth.login.password, { exact: true }).fill(password);
  // NFR-08 allows one address 50 log-ins in 15 minutes; the whole suite needs more. The limit itself is
  // proved by the API's own tests (auth.e2e.test.ts), and the one of each email stays as it is.
  clearRateLimits('login-ip:*');
  await page.getByRole('button', { name: en.auth.login.submit }).click();
  // The Broker Web App's home is the map explorer (FR-MAP-01); the Operations Dashboard keeps /.
  await expect(page).toHaveURL(app === OPS ? `${app}/en` : `${app}/en/map`);
}

/** Opens the emailed link in a fresh browser, sets the password and logs in. */
export async function activateAndLogIn(browser: Browser, email: string): Promise<Page> {
  const link = await activationLinkFor(email);
  const page = await (await browser.newContext({ ignoreHTTPSErrors: true })).newPage();
  // NFR-08 allows one address 20 invitation requests in 15 minutes; the whole suite needs more.
  clearRateLimits('invitation-ip:*');
  await page.goto(link);
  await page.getByLabel(en.auth.activate.password, { exact: true }).fill(PASSWORD);
  await page.getByLabel(en.auth.activate.confirmPassword).fill(PASSWORD);
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: en.auth.activate.submit }).click();
  await expect(page).toHaveURL(/\/en\/login\?done=activated$/);
  await logIn(page, new URL(link).origin, email);
  return page;
}

/**
 * Collects, from the browser console, every message next-intl could not find or format (a tagged
 * message shown with t() instead of t.rich logs FORMATTING_ERROR and puts its key on the screen)
 * and React's duplicate-key warning (two t.rich results side by side both use "ltr0"). Also whatever
 * the page's Content-Security-Policy refused (NFR-08), so every screen these tests open is checked.
 */
export function watchMissingMessages(page: Page): string[] {
  const missing: string[] = [];
  page.on('console', (message) => {
    if (
      /MISSING_MESSAGE|INSUFFICIENT_PATH|FORMATTING_ERROR|two children with the same key|Content Security Policy/.test(
        message.text(),
      )
    ) {
      missing.push(message.text());
    }
  });
  return missing;
}

/** Switches with the header button, which also saves the choice (FR-ACC-06). */
export async function switchToArabic(page: Page) {
  await page.getByRole('button', { name: en.common.languageName.ar }).click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
}

/**
 * A fresh invited Agency Admin, through the e2e:invite command (InvitationService in a Nest
 * application context; never an HTTP endpoint). The API's dev build provides dist/console.
 */
export function inviteAgencyAdmin(language: 'en' | 'ar' = 'en'): { email: string } {
  const output = execSync(`pnpm --silent --filter @reih/api e2e:invite --language ${language}`, {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const line = output.split('\n').find((entry) => entry.startsWith('E2E_INVITE '));
  if (!line) {
    throw new Error(`e2e:invite printed no result:\n${output}`);
  }
  return JSON.parse(line.slice('E2E_INVITE '.length)) as { email: string };
}

/** The one-time link of the latest email to this address that opens this page, from Mailpit. */
async function linkFor(email: string, page: 'activate' | 'reset-password'): Promise<string> {
  const pattern = new RegExp(`https://\\S+/${page}#token=[A-Za-z0-9_-]{43}`);
  let link: string | undefined;
  await expect
    .poll(
      async () => {
        const query = encodeURIComponent(`to:"${email}"`);
        const found = (await (await fetch(`${MAILPIT_API}/search?query=${query}`)).json()) as {
          messages: { ID: string }[];
        };
        // Newest first.
        for (const { ID } of found.messages) {
          const { Text } = (await (await fetch(`${MAILPIT_API}/message/${ID}`)).json()) as {
            Text: string;
          };
          link = pattern.exec(Text)?.[0];
          if (link) break;
        }
        return link;
      },
      { timeout: 20_000, message: `an email to ${email} with its ${page} link` },
    )
    .toBeTruthy();
  return link as string;
}

/** The activation link of the latest invitation email to this address. */
export const activationLinkFor = (email: string) => linkFor(email, 'activate');

/** The link of the latest password reset email to this address. */
export const resetLinkFor = (email: string) => linkFor(email, 'reset-password');

/**
 * A fresh, active Platform Admin with a random password, through the e2e:platform-admin command
 * (local stacks only; never an HTTP endpoint).
 */
export function createPlatformAdmin(): { email: string; password: string } {
  const output = execSync('pnpm --silent --filter @reih/api e2e:platform-admin', {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const line = output.split('\n').find((entry) => entry.startsWith('E2E_PLATFORM_ADMIN '));
  if (!line) {
    throw new Error(`e2e:platform-admin printed no result:\n${output}`);
  }
  return JSON.parse(line.slice('E2E_PLATFORM_ADMIN '.length)) as {
    email: string;
    password: string;
  };
}

/** What e2e:read-project prints: the project as brokers' read model returns it, or null. */
export interface ReadProjectResult {
  project: {
    id: string;
    nameEn: string;
    developer: { id: string; nameEn: string };
    district: { id: string; nameEn: string };
    lastVerificationSource: string;
  } | null;
  media: { id: string; type: string; title: string; mimeType: string }[];
}

/**
 * A project through content's ProjectReadModel (published only, BR-08, with licensed media only,
 * BR-14), by the e2e:read-project command (local stacks only; never an HTTP endpoint).
 */
export function readPublishedProject(id: string): ReadProjectResult {
  const output = execSync(`pnpm --silent --filter @reih/api e2e:read-project --id ${id}`, {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const line = output.split('\n').find((entry) => entry.startsWith('E2E_READ_PROJECT '));
  if (!line) {
    throw new Error(`e2e:read-project printed no result:\n${output}`);
  }
  return JSON.parse(line.slice('E2E_READ_PROJECT '.length)) as ReadProjectResult;
}

/**
 * A fresh, active Data Operator through the real invitation flow (FR-ADM-03): a new Platform
 * Admin invites them on the Staff screen, and they activate from the Mailpit email and log in to
 * the Operations Dashboard. Returns the Data Operator's page and the Platform Admin's. What the Data
 * Operator creates is remembered, for retireCreated in afterAll.
 */
export async function createDataOperator(
  browser: Browser,
): Promise<{ operator: Page; admin: Page; email: string }> {
  const email = `e2e-operator-${Date.now()}@reih.test`;
  const credentials = createPlatformAdmin();
  const admin = await (await browser.newContext({ ignoreHTTPSErrors: true })).newPage();
  await logIn(admin, OPS, credentials.email, credentials.password);
  await admin.goto(`${OPS}/en/staff`);
  await admin.getByLabel(en.invitations.columns.email, { exact: true }).fill(email);
  await admin
    .getByLabel(en.invitations.columns.role, { exact: true })
    .selectOption('data_operator');
  await admin.getByRole('button', { name: en.admin.staff.invite.submit }).click();
  await expect(admin.getByRole('status').filter({ hasText: email })).toBeVisible();
  const operator = await activateAndLogIn(browser, email);
  trackCreated(operator);
  return { operator, admin, email };
}

/**
 * A state-changing API call with this page's session and a CSRF token, for set-up a test does not
 * exercise on its screen (the Platform Admin's reference data, or projects to fill a list).
 */
export async function apiCall(
  page: Page,
  method: 'post' | 'patch',
  path: string,
  data?: object,
): Promise<{ status: number; body: Record<string, unknown> }> {
  const origin = new URL(page.url()).origin;
  const csrf = await page.request.get(`${origin}/api/v1/auth/csrf`);
  expect(csrf.status(), 'a CSRF token').toBe(200);
  const { token } = (await csrf.json()) as { token: string };
  const response = await page.request[method](`${origin}/api/v1${path}`, {
    headers: { 'x-csrf-token': token },
    data: data ?? {},
  });
  const body = (await response.json()) as Record<string, unknown>;
  if (method === 'post') noteCreated(page, path, response.status(), body);
  return { status: response.status(), body };
}

/** The map style the screens use (packages/ui/src/map/tiles.ts). */
export const MAP_STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';
const MAP_STYLE_PATTERN = /^https:\/\/tiles\.openfreemap\.org\/styles\/liberty/;

/**
 * Serves a minimal style instead of OpenFreeMap's, so a map works with no network: a background
 * layer and no tiles. A click still gives a point, so the map-picker tests do not depend on
 * tiles.openfreemap.org.
 */
export async function useLocalMapStyle(page: Page) {
  await page.unroute(MAP_STYLE_PATTERN);
  await page.route(MAP_STYLE_PATTERN, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({
        version: 8,
        name: 'e2e-local',
        // No data: only so that the map shows a line of credits, as with the real style (NFR-15).
        sources: {
          credits: {
            type: 'geojson',
            attribution: 'OpenFreeMap © OpenMapTiles Data from OpenStreetMap',
            data: { type: 'FeatureCollection', features: [] },
          },
        },
        layers: [
          { id: 'background', type: 'background', paint: { 'background-color': '#e6eef0' } },
          { id: 'credits', type: 'circle', source: 'credits' },
        ],
      }),
    }),
  );
}

/** Makes the map style unreachable, as a network failure would. */
export async function failMapStyle(page: Page) {
  await page.unroute(MAP_STYLE_PATTERN);
  await page.route(MAP_STYLE_PATTERN, (route) => route.abort('internetdisconnected'));
}

/** Back to the real style on the real network. */
export async function useRealMapStyle(page: Page) {
  await page.unroute(MAP_STYLE_PATTERN);
}
