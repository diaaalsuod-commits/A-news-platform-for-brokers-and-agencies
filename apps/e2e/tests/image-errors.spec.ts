import { type Browser, expect, type Page, test } from '@playwright/test';
import { messages } from '@reih/i18n';
import { apiGet } from './project-fixture';
import {
  activateAndLogIn,
  apiCall,
  createDataOperator,
  inviteAgencyAdmin,
  OPS,
  PNG,
} from './support';

const BROKER = 'https://app.localhost';
const LANGS = ['ar', 'en'] as const;

interface ImageScreen {
  name: string;
  open: (browser: Browser) => Promise<{ page: Page; screen: string }>;
  /** The answer that names the image, given an image here when the record has none. */
  record: RegExp;
  field: (body: Record<string, unknown>, url: string) => void;
}

const SCREENS: ImageScreen[] = [
  {
    name: 'FR-ACC-05 the profile photo',
    open: async (browser) => ({
      page: await activateAndLogIn(browser, inviteAgencyAdmin('en').email),
      screen: `${BROKER}/{lang}/profile`,
    }),
    record: /\/api\/v1\/me$/,
    field: (body, url) => ((body.user as Record<string, unknown>).photoUrl = url),
  },
  {
    name: "FR-AGY-01 the agency's logo",
    open: async (browser) => ({
      page: await activateAndLogIn(browser, inviteAgencyAdmin('en').email),
      screen: `${BROKER}/{lang}/agency-settings`,
    }),
    record: /\/api\/v1\/agency\/branding$/,
    field: (body, url) => (body.logoUrl = url),
  },
  {
    name: "FR-DAT-01 a developer's logo",
    open: async (browser) => {
      const { operator } = await createDataOperator(browser);
      const { items } = await apiGet<{ items: { id: string }[] }>(
        operator,
        '/content/developers?pageSize=1',
      );
      return { page: operator, screen: `${OPS}/{lang}/developers/${items[0]!.id}` };
    },
    record: /\/api\/v1\/content\/developers\/[0-9a-f-]+$/,
    field: (body, url) => (body.logoUrl = url),
  },
];

test.describe('an image that does not load (NFR-12)', () => {
  for (const { name, open, record, field } of SCREENS) {
    test(`NFR-12 ${name}: it says so with Retry, and Retry brings it back`, async ({ browser }) => {
      const { page, screen } = await open(browser);
      const address = '/api/v1/e2e-image.png';
      let answers = false;
      // Nothing is uploaded: the agency and the developer belong to other tests too.
      await page.route(record, async (route) => {
        const response = await route.fetch();
        const body = (await response.json()) as Record<string, unknown>;
        field(body, address);
        await route.fulfill({ response, json: body });
      });
      await page.route(`**${address}`, (route) =>
        answers
          ? route.fulfill({ contentType: 'image/png', body: PNG })
          : route.abort('connectionreset'),
      );
      for (const lang of LANGS) {
        const text = messages[lang].project.gallery;
        answers = false;
        await apiCall(page, 'patch', '/me/preferences', { language: lang });
        await page.goto(screen.replace('{lang}', lang));
        const alert = page.getByRole('main').getByRole('alert').filter({ hasText: text.failed });
        const retry = alert.getByRole('button', { name: text.retry });
        await expect(alert).toBeVisible();
        // The rest of the screen works, and the broken picture is not shown.
        await expect(page.locator(`img[src="${address}"]`)).toHaveCount(0);

        // Still unreachable: it says so again, and the button can be reached again.
        await retry.press('Enter');
        await expect(retry).toBeVisible();
        expect(
          await page.evaluate(() => document.activeElement?.className),
          'the focus stays where the image is',
        ).toContain('reih-stored-image');

        answers = true;
        await retry.press('Enter');
        await expect(alert).toHaveCount(0);
        await expect
          .poll(() =>
            page
              .locator(`img[src="${address}"]`)
              .evaluate((image) => (image as HTMLImageElement).naturalWidth),
          )
          .toBeGreaterThan(0);
      }
      await page.context().close();
    });
  }
});
