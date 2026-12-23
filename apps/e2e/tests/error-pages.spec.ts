import { type Browser, expect, type Page, test } from '@playwright/test';
import { messages } from '@reih/i18n';
import {
  activateAndLogIn,
  apiCall,
  createPlatformAdmin,
  inviteAgencyAdmin,
  logIn,
  OPS,
} from './support';

const BROKER = 'https://app.localhost';
const LANGS = ['ar', 'en'] as const;

/** What a visitor must never read: codes, stack traces, file names, the framework's own words. */
const TECHNICAL = /404|500|digest|stack|TypeError|undefined|cannot read|\.tsx?|webpack|next\.js/i;

const shownText = (page: Page) => page.locator('body').innerText();

test.describe('pages for an unknown address and for a crash', () => {
  for (const [name, origin] of [
    ['Broker Web App', BROKER],
    ['Operations Dashboard', OPS],
  ] as const) {
    test(`SRS 3.1 NFR-06 ${name}: an unknown address has its own page, in the language of the address`, async ({
      page,
    }) => {
      for (const lang of LANGS) {
        const text = messages[lang].errorPages;
        for (const path of ['no-such-page', 'projects/a/b/c/d', 'no-such-file.txt']) {
          const response = await page.goto(`${origin}/${lang}/${path}`);
          expect(response?.status(), path).toBe(404);
          await expect(page.locator('html')).toHaveAttribute('lang', lang);
          await expect(page.locator('html')).toHaveAttribute('dir', lang === 'ar' ? 'rtl' : 'ltr');
          await expect(page.getByRole('heading', { level: 1 })).toHaveText(text.notFound.title);
          await expect(page.getByRole('main')).toContainText(text.notFound.body);
          expect(await shownText(page)).not.toMatch(TECHNICAL);
        }
        // Nobody is logged in: home asks for a log-in, in the same language.
        await page.getByRole('link', { name: text.home }).click();
        await expect(page).toHaveURL(new RegExp(`^${origin}/${lang}/login`));
      }

      // Outside both languages, in the one the apps open in (D-04).
      for (const path of ['no-such-file.txt', 'some/no-such-file.txt']) {
        const response = await page.goto(`${origin}/${path}`);
        expect(response?.status(), path).toBe(404);
        await expect(page.getByRole('heading', { level: 1 })).toHaveText(
          messages.ar.errorPages.notFound.title,
        );
        expect(await shownText(page)).not.toMatch(TECHNICAL);
      }
    });
  }

  for (const [name, origin, screen, list, open] of [
    [
      'Broker Web App',
      BROKER,
      'agency-settings',
      /\/api\/v1\/agency\/members/,
      async (browser: Browser) => activateAndLogIn(browser, inviteAgencyAdmin('en').email),
    ],
    [
      'Operations Dashboard',
      OPS,
      'agencies',
      /\/api\/v1\/admin\/agencies/,
      async (browser: Browser) => {
        const { email, password } = createPlatformAdmin();
        const page = await (await browser.newContext({ ignoreHTTPSErrors: true })).newPage();
        await logIn(page, OPS, email, password);
        return page;
      },
    ],
  ] as const) {
    test(`SRS 3.1 NFR-12 ${name}: a screen that breaks says so in its language, with no detail, and Try again brings it back`, async ({
      browser,
    }) => {
      const page = await open(browser);
      for (const lang of LANGS) {
        const text = messages[lang].errorPages;
        await apiCall(page, 'patch', '/me/preferences', { language: lang });
        // An answer of the wrong shape breaks the screen while it is drawn.
        await page.route(list, (route) =>
          route.fulfill({ json: { items: [null], total: 1, page: 1, pageSize: 100 } }),
        );
        await page.goto(`${origin}/${lang}/${screen}`);
        // The members are asked for when their tab opens, so this one breaks in the middle of the work.
        const members = page.getByRole('tab', { name: messages[lang].agencySettings.tabs.members });
        if (origin === BROKER) await members.click();
        const crash = page.getByRole('main').getByRole('alert');
        await expect(crash.getByRole('heading', { level: 1 })).toHaveText(text.crash.title);
        await expect(crash).toContainText(text.crash.body);
        await expect(page.locator('html')).toHaveAttribute('dir', lang === 'ar' ? 'rtl' : 'ltr');
        expect(await shownText(page)).not.toMatch(TECHNICAL);

        await page.unroute(list);
        await crash.getByRole('button', { name: text.retry }).press('Enter');
        await expect(crash).toHaveCount(0);
        if (origin === BROKER) await members.click();
        await expect(page.getByRole('table').first()).toBeVisible();
      }
      await page.context().close();
    });
  }
});
