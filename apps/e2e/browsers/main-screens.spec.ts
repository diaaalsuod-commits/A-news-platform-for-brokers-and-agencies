import { expect, type Page, test } from '@playwright/test';
import { messages } from '@reih/i18n';
import { retireCreated } from '../tests/e2e-content';
import { marketDay, openMapAt, publishProject } from '../tests/project-fixture';
import {
  activateAndLogIn,
  apiCall,
  createDataOperator,
  dayText,
  inviteAgencyAdmin,
  OPS,
  PASSWORD,
  shown,
  watchMissingMessages,
} from '../tests/support';

const BROKER = 'https://app.localhost';
const LANGS = ['ar', 'en'] as const;
/** NFR-07: desktop, tablet, and a phone for the map and the card. */
const SIZES = {
  desktop: { width: 1280, height: 800 },
  tablet: { width: 768, height: 1024 },
  phone: { width: 390, height: 844 },
};

test.describe.serial('log in, the map and the project card', () => {
  const stamp = Date.now();
  const names = { ar: `برج المتصفحات ${stamp}`, en: `E2E Browsers ${stamp}` };
  const spot = { lng: 37.21 + (stamp % 97) / 1000, lat: 34.92 + (stamp % 89) / 1000 };
  let operator: Page;
  let broker: Page;
  let email: string;
  let projectId: string;

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(180_000);
    ({ operator } = await createDataOperator(browser));
    ({ email } = inviteAgencyAdmin('en'));
    broker = await activateAndLogIn(browser, email);
    ({ id: projectId } = await publishProject(operator, broker, {
      nameAr: names.ar,
      nameEn: names.en,
      developer: { nameAr: `مطوّر المتصفحات ${stamp}`, nameEn: `E2E Browsers dev ${stamp}` },
      district: { nameAr: `حي المتصفحات ${stamp}`, nameEn: `E2E Browsers district ${stamp}` },
      location: spot,
      images: 2,
      units: [{ unitNumber: 'B1', bedrooms: 1, internalAreaSqm: '80', priceSyp: '1450000' }],
      verified: { date: marketDay(), source: 'E2E: price list' },
    }));
  });

  test.afterAll(() => retireCreated(operator));

  test('NFR-07 FR-ACC-02 log in: a refusal in the language of the page, then the map', async ({
    browser,
  }) => {
    for (const lang of LANGS) {
      const text = messages[lang];
      expect((await apiCall(broker, 'patch', '/me/preferences', { language: lang })).status).toBe(
        200,
      );
      const page = await (await browser.newContext({ ignoreHTTPSErrors: true })).newPage();
      const problems = watchMissingMessages(page);
      await page.goto(`${OPS}/${lang}/login`);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(text.auth.login.title);
      await page.goto(`${BROKER}/${lang}/login`);
      const password = page.getByLabel(text.auth.login.password, { exact: true });
      await page.getByLabel(text.auth.login.email).fill(email);
      await password.fill('not-the-password');
      await password.press('Enter');
      await expect(page.getByRole('main').getByRole('alert')).toHaveText(
        text.errors.INVALID_CREDENTIALS,
      );
      await password.fill(PASSWORD);
      await page.getByRole('button', { name: text.auth.login.submit }).click();
      await expect(page).toHaveURL(`${BROKER}/${lang}/map`);
      await expect(page.locator('html')).toHaveAttribute('dir', lang === 'ar' ? 'rtl' : 'ltr');
      expect(problems).toEqual([]);
      await page.context().close();
    }
  });

  test('NFR-07 FR-MAP-01 the streets of the real map are seen on the screen', async ({
    browserName,
  }) => {
    test.fixme(
      browserName === 'webkit',
      "Playwright's WebKit on Windows draws the map in its buffer and never shows it here (open item, docs/decisions.md, 2026-12-23): to be checked on a real Safari.",
    );
    await broker.setViewportSize(SIZES.desktop);
    await openMapAt(broker, { lng: 36.2919, lat: 33.5132, zoom: 13 });
    const map = broker.locator('.reih-explore-map');
    await expect(map).toHaveAttribute('aria-busy', 'false');
    // Colours in a picture of the screen, not in the map's own buffer: an unseen map has very few.
    await expect
      .poll(async () => {
        const picture = (await map.screenshot()).toString('base64');
        return broker.evaluate(async (data) => {
          const image = new Image();
          image.src = `data:image/png;base64,${data}`;
          await image.decode();
          const canvas = document.createElement('canvas');
          canvas.width = image.width;
          canvas.height = image.height;
          const context = canvas.getContext('2d')!;
          context.drawImage(image, 0, 0);
          const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
          const colours = new Set<number>();
          for (let at = 0; at < pixels.length; at += 4) {
            colours.add(pixels[at]! * 65536 + pixels[at + 1]! * 256 + pixels[at + 2]!);
          }
          return colours.size;
        }, picture);
      })
      .toBeGreaterThan(2_000);
  });

  for (const [size, viewport] of Object.entries(SIZES)) {
    test(`NFR-07 FR-MAP-01 FR-PRJ-01 the map opens and a pin opens the card (${size})`, async ({
      browserName,
    }) => {
      const problems = watchMissingMessages(broker);
      await broker.setViewportSize(viewport);
      for (const lang of LANGS) {
        const text = messages[lang];
        await openMapAt(broker, { ...spot, zoom: 14 }, lang);
        const region = broker.getByRole('region', { name: text.explore.region });
        await expect(region).toHaveAttribute('aria-busy', 'false');
        await expect(region.getByRole('alert')).toHaveCount(0);
        await broker.locator(`.reih-pin[data-project-id="${projectId}"]`).click();
        let card = broker.getByRole('complementary');
        if (size === 'phone') {
          await broker.getByRole('button', { name: text.project.open, exact: true }).click();
          card = broker.getByRole('dialog');
        }
        await expect(card.getByRole('heading', { name: names[lang] })).toBeVisible();
        await expect(card).toContainText(
          shown(text.project.verified, {
            date: dayText(marketDay(), lang),
            source: 'E2E: price list',
          }),
        );
        await expect(card).toContainText(lang === 'ar' ? 'الربع 4 من 2027' : 'Q4 2027');
        await expect
          .poll(() =>
            card
              .locator('.reih-gallery img')
              .first()
              .evaluate((image) => (image as HTMLImageElement).naturalWidth),
          )
          .toBeGreaterThan(0);
        // The arrow of the reading direction moves to the next tab.
        const information = card.getByRole('tab', { selected: true });
        await information.press(lang === 'ar' ? 'ArrowLeft' : 'ArrowRight');
        await expect(card.getByRole('tab').nth(1)).toHaveAttribute('aria-selected', 'true');
        await card.locator('button.reih-group').first().click();
        await expect(card.locator('button.reih-unit-row').first()).toContainText('B1');
        const wider = await broker.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect(wider, 'the page is not wider than the window').toBeLessThanOrEqual(0);
        await broker.screenshot({
          path: `test-results/browsers/${browserName}-${size}-${lang}.png`,
          animations: 'disabled',
        });
      }
      expect(problems).toEqual([]);
    });
  }
});
