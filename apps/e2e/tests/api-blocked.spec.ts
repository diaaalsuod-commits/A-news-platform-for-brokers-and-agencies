import { expect, type Page, test } from '@playwright/test';
import { messages } from '@reih/i18n';
import { apiGet } from './project-fixture';
import {
  activateAndLogIn,
  apiCall,
  createDataOperator,
  inviteAgencyAdmin,
  OPS,
  useLocalMapStyle,
} from './support';

/**
 * NFR-12, NFR-17: what every screen does when the API does not answer. The requests are blocked in the
 * browser (page.route); no container and no server is stopped.
 */
const BROKER = 'https://app.localhost';
const LANGS = ['ar', 'en'] as const;
type Lang = (typeof LANGS)[number];

/** Everything but the session itself, so that the screen opens and only its data is missing. */
const DATA = /\/api\/v1\/(?!me$|me\/preferences$|auth\/)/;

const retryButtons = (page: Page, lang: Lang) =>
  page.getByRole('main').getByRole('button', {
    name: new RegExp(`^(${messages[lang].state.retry}|${messages[lang].explore.state.retry})$`),
  });

/** A screen whose data is blocked says so with Retry; Retry then brings everything back. */
async function blockedThenBack(page: Page, address: string, lang: Lang) {
  await test.step(`${address} (${lang})`, async () => {
    const broken: string[] = [];
    const onError = (error: Error) => broken.push(error.message);
    page.on('pageerror', onError);
    await page.route(DATA, (route) => route.abort('connectionreset'));
    await page.goto(address);
    const retry = retryButtons(page, lang);
    await expect(retry.first()).toBeVisible();
    await expect(page.getByRole('main').getByRole('alert').first()).toBeVisible();
    await expect(
      page.getByRole('main').getByText(messages[lang].errorPages.crash.title),
    ).toHaveCount(0);
    // No raw code or address reaches the screen (SRS 3.1).
    expect(await page.locator('body').innerText()).not.toMatch(
      /NETWORK_ERROR|Failed to fetch|\/api\/v1|TypeError/,
    );

    await page.unroute(DATA);
    // One button for each part of the screen that failed.
    await expect(async () => {
      if ((await retry.count()) > 0) await retry.first().click();
      await expect(retry).toHaveCount(0, { timeout: 1_500 });
    }).toPass({ timeout: 20_000 });
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeAttached();
    page.off('pageerror', onError);
    expect(broken).toEqual([]);
  });
}

const useLanguage = async (page: Page, lang: Lang) =>
  expect((await apiCall(page, 'patch', '/me/preferences', { language: lang })).status).toBe(200);

test.describe('the API does not answer', () => {
  test('NFR-12 NFR-17 every screen of the Broker Web App says so with Retry, and Retry brings it back', async ({
    browser,
  }) => {
    test.setTimeout(180_000);
    const page = await activateAndLogIn(browser, inviteAgencyAdmin('en').email);
    await useLocalMapStyle(page);
    const { features } = await apiGet<{ features: { properties: { id: string } }[] }>(
      page,
      '/map/projects?bbox=35.5,32.2,42.5,37.4',
    );
    const projectId = features[0]!.properties.id;
    const catalog = await apiCall(page, 'post', '/catalogs', { title: 'E2E API blocked' });
    expect(catalog.status).toBe(201);
    for (const lang of LANGS) {
      await useLanguage(page, lang);
      for (const path of [
        'map',
        'catalogs',
        `catalogs/${String(catalog.body.id)}`,
        `projects/${projectId}/units`,
        'agency-settings',
        'profile',
      ]) {
        await blockedThenBack(page, `${BROKER}/${lang}/${path}`, lang);
      }
    }
    await page.context().close();
  });

  test('NFR-12 NFR-17 every screen of the Operations Dashboard says so with Retry, and Retry brings it back', async ({
    browser,
  }) => {
    test.setTimeout(300_000);
    const { operator, admin } = await createDataOperator(browser);
    await useLocalMapStyle(operator);
    const first = async (page: Page, path: string) =>
      (await apiGet<{ items: { id: string }[] }>(page, `${path}?pageSize=1`)).items[0]!.id;
    const project = `projects/${await first(operator, '/content/projects')}`;
    const developer = `developers/${await first(operator, '/content/developers')}`;
    const agency = `agencies/${await first(admin, '/admin/agencies')}`;
    for (const lang of LANGS) {
      await useLanguage(operator, lang);
      await useLanguage(admin, lang);
      for (const path of [
        'developers',
        developer,
        'sales-contacts',
        'areas',
        'projects',
        'projects/new',
        project,
        `${project}?tab=amenities`,
        `${project}?tab=media`,
        `${project}?tab=plans`,
        `${project}?tab=units`,
        'needs-verification',
      ]) {
        await blockedThenBack(operator, `${OPS}/${lang}/${path}`, lang);
      }
      for (const path of ['agencies', agency, 'staff', 'reference-data', 'currencies-settings']) {
        await blockedThenBack(admin, `${OPS}/${lang}/${path}`, lang);
      }
    }
    await operator.context().close();
    await admin.context().close();
  });

  test('NFR-12 a list that only fills a choice or a name says so too, instead of an empty choice', async ({
    browser,
  }) => {
    test.setTimeout(150_000);
    const { operator, admin } = await createDataOperator(browser);
    const broker = await activateAndLogIn(browser, inviteAgencyAdmin('en').email);
    const { items } = await apiGet<{ items: { id: string; unitCount?: number }[] }>(
      operator,
      '/content/projects?status=published&pageSize=1',
    );
    const catalog = await apiCall(broker, 'post', '/catalogs', { title: 'E2E one list blocked' });
    const amenities = messages.en.admin.reference.kinds.amenities;
    for (const [page, address, list, tab] of [
      [operator, `${OPS}/en/projects`, '/content/developers'],
      [operator, `${OPS}/en/sales-contacts`, '/content/developers'],
      [operator, `${OPS}/en/projects/${items[0]!.id}?tab=units`, '/content/reference/layouts'],
      [admin, `${OPS}/en/reference-data`, '/admin/reference/amenity-categories', amenities],
      [broker, `${BROKER}/en/catalogs/${String(catalog.body.id)}`, '/currencies'],
    ] as [Page, string, string, string?][]) {
      await test.step(`${address}: ${list}`, async () => {
        const only = (url: URL) => url.pathname === `/api/v1${list}`;
        await page.route(only, (route) => route.abort('connectionreset'));
        await page.goto(address);
        if (tab) await page.getByRole('tab', { name: tab, exact: true }).click();
        const retry = retryButtons(page, 'en');
        await expect(retry).toHaveCount(1);
        await expect(page.getByRole('main').getByRole('alert')).toHaveText(
          new RegExp(`^${messages.en.clientErrors.NETWORK_ERROR}`),
        );
        await page.unroute(only);
        await retry.click();
        await expect(retry).toHaveCount(0);
      });
    }
    for (const page of [operator, admin, broker]) await page.context().close();
  });

  test('NFR-12 FR-ACC-02 nothing answers at all: log in keeps what was typed, and a page behind a log-in has Retry', async ({
    browser,
  }) => {
    const page = await activateAndLogIn(browser, inviteAgencyAdmin('en').email);
    const all = /\/api\/v1\//;
    for (const lang of LANGS) {
      const text = messages[lang];
      await useLanguage(page, lang);
      await page.route(all, (route) => route.abort('connectionreset'));
      await page.goto(`${BROKER}/${lang}/catalogs`);
      const alert = page.getByRole('main').getByRole('alert');
      await expect(alert).toContainText(text.clientErrors.NETWORK_ERROR);
      await page.unroute(all);
      await alert.getByRole('button', { name: text.state.retry }).click();
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(text.catalogs.title);

      const visitor = await (await browser.newContext({ ignoreHTTPSErrors: true })).newPage();
      await visitor.route(all, (route) => route.abort('connectionreset'));
      await visitor.goto(`${BROKER}/${lang}/login`);
      await visitor.getByLabel(text.auth.login.email).fill('someone@example.test');
      await visitor.getByLabel(text.auth.login.password, { exact: true }).fill('some-password-1');
      await visitor.getByRole('button', { name: text.auth.login.submit }).click();
      await expect(visitor.getByRole('main').getByRole('alert')).toHaveText(
        text.clientErrors.NETWORK_ERROR,
      );
      await expect(visitor.getByLabel(text.auth.login.email)).toHaveValue('someone@example.test');
      await expect(visitor.getByLabel(text.auth.login.password, { exact: true })).toHaveValue(
        'some-password-1',
      );
      await expect(visitor.getByRole('button', { name: text.auth.login.submit })).toBeEnabled();
      await visitor.context().close();
    }
    await page.context().close();
  });
});
