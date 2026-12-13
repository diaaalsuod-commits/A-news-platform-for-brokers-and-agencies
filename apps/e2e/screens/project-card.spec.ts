import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, type Page, test } from '@playwright/test';
import { messages } from '@reih/i18n';
import {
  apiGet,
  openMapAt,
  publishProject,
  uaeDay,
  unpublishProject,
} from '../tests/project-fixture';
import { activateAndLogIn, apiCall, createDataOperator, inviteAgencyAdmin } from '../tests/support';
import { SCREENS_DIR } from './catalogue';

const UI_DIR = resolve(import.meta.dirname, '../../../docs/design/ui');
const OUT = join(SCREENS_DIR, 'project-card');
const LANGS = ['en', 'ar'] as const;
const MARINA = { lng: 55.1405, lat: 25.0815, zoom: 14 };

/**
 * The project card beside its reference files (P6.3), not a test suite: each picture shows the
 * reference on the left and the built screen on the right. They go to
 * docs/design/screens/project-card/ (not committed). Its project is made here and unpublished again.
 */
test('the project card beside references 05, 06 and 06b', async ({ browser }) => {
  mkdirSync(OUT, { recursive: true });
  const { operator } = await createDataOperator(browser);
  const broker = await activateAndLogIn(browser, inviteAgencyAdmin('en').email);
  const sheet = await (await browser.newContext()).newPage();
  const prefer = async (body: object) =>
    expect((await apiCall(broker, 'patch', '/me/preferences', body)).status).toBe(200);
  const ids: string[] = [];

  /** The reference's own element and the built one, side by side in one picture. */
  async function compare(
    name: string,
    reference: { file: string; selector: string },
    built: Buffer,
    page: Page = sheet,
  ) {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto(pathToFileURL(join(UI_DIR, reference.file)).href);
    const ref = await page.locator(reference.selector).screenshot();
    const cell = (title: string, image: Buffer) =>
      `<figure><figcaption>${title}</figcaption><img src="data:image/png;base64,${image.toString('base64')}"></figure>`;
    await page.setContent(
      `<style>body{margin:0;display:inline-flex;gap:24px;align-items:flex-start;padding:16px;background:#cbd5e1;font:600 14px system-ui}figure{margin:0}img{display:block;margin-top:6px}</style>${cell(`Reference ${reference.file}`, ref)}${cell('Built', built)}`,
    );
    await page.locator('body').screenshot({ path: join(OUT, `${name}.png`) });
  }

  try {
    await operator.goto(`${new URL(operator.url()).origin}/en`);
    const areas = await apiGet<{ items: { id: string; nameEn: string }[] }>(
      operator,
      '/content/areas?level=community&active=true&pageSize=100&q=Dubai%20Marina',
    );
    const developers = await apiGet<{ items: { id: string; nameEn: string }[] }>(
      operator,
      '/content/developers?active=true&pageSize=100',
    );
    const community = areas.items.find((item) => item.nameEn === 'Dubai Marina');
    const developer = developers.items.find((item) => !item.nameEn.startsWith('E2E'));
    expect(community && developer, 'the demo data (pnpm db:seed:demo)').toBeTruthy();
    const shared = { developer: { id: developer!.id }, community: { id: community!.id } };
    const main = await publishProject(operator, broker, {
      ...shared,
      nameEn: 'Marina Vista Residences',
      nameAr: 'مارينا فيستا ريزيدنسز',
      descriptionEn:
        'A 38-storey tower on the marina promenade with studios to four-bedroom penthouses, a podium park and direct walk to the tram. Every home has a balcony, and the podium holds two pools, a gym and a play area.',
      descriptionAr:
        'برج من 38 طابقًا على ممشى المارينا، من الاستوديو إلى بنتهاوس بأربع غرف نوم، مع حديقة على سطح المنصة ووصول مباشر إلى الترام. لكل منزل شرفة، وفي المنصة مسبحان وصالة رياضية ومنطقة ألعاب.',
      location: { lng: MARINA.lng, lat: MARINA.lat },
      images: 4,
      serviceChargeAedPerSqm: '193.75',
      verified: { date: uaeDay(), source: 'Developer price list' },
      units: [
        { unitNumber: '0812', bedrooms: 1, internalAreaSqm: '89', priceAed: '2050000' },
        { unitNumber: '0401', bedrooms: 1, internalAreaSqm: '52.40', priceAed: '1450000' },
        { unitNumber: '3801', bedrooms: 2, internalAreaSqm: '210', priceAed: '6200000' },
        {
          unitNumber: '1407',
          bedrooms: 1,
          internalAreaSqm: '94',
          priceAed: '2180000',
          status: 'sold',
        },
      ],
    });
    ids.push(main.id);
    const upcoming = await publishProject(operator, broker, {
      ...shared,
      nameEn: 'Harbour Edge Tower',
      nameAr: 'برج هاربور إيدج',
      location: { lng: MARINA.lng + 0.012, lat: MARINA.lat + 0.012 },
      stage: 'upcoming',
      expectedLaunchDate: '2027-01-15',
      verified: { date: uaeDay(37), source: 'Developer price list' },
    });
    ids.push(upcoming.id);

    const pin = (id: string) => broker.locator(`.reih-pin[data-project-id="${id}"]`);
    const loaded = async () => {
      await broker.evaluate(() => document.fonts.ready);
      await expect
        .poll(() =>
          broker
            .locator('.reih-gallery img, .reih-mini-row img')
            .first()
            .evaluate((image) => (image as HTMLImageElement).naturalWidth),
        )
        .toBeGreaterThan(0);
      // The map's tiles and the end of its move.
      await broker.waitForTimeout(1500);
    };
    const asidePart = 'aside:has([role="tablist"])';

    for (const lang of LANGS) {
      const t = messages[lang];
      const ref = lang === 'ar' ? '05-map-ar.html' : '05-map.html';
      await broker.setViewportSize({ width: 1440, height: 900 });
      await openMapAt(broker, MARINA, lang);
      await pin(main.id).click();
      const panel = broker.getByRole('complementary');
      await loaded();
      await broker.screenshot({ path: join(OUT, `desktop-page-${lang}.png`) });
      await compare(
        `desktop-information-${lang}`,
        { file: ref, selector: asidePart },
        await panel.screenshot(),
      );
      await prefer({ currency: 'USD', areaUnit: 'sqft' });
      await broker.reload();
      await loaded();
      await panel.locator('.reih-card-scroll').evaluate((element) => {
        element.scrollTop = element.scrollHeight;
      });
      await compare(
        `desktop-information-usd-ft2-${lang}`,
        { file: ref, selector: asidePart },
        await panel.screenshot(),
      );
      await prefer({ currency: 'AED', areaUnit: 'sqm' });

      await openMapAt(broker, MARINA, lang);
      await pin(upcoming.id).click();
      await loaded();
      await compare(
        `desktop-preliminary-stale-${lang}`,
        {
          file: '06-project-panel-tabs.html',
          selector: 'section.panel:has(h3:text("Header variants"))',
        },
        await panel.screenshot(),
      );

      await broker.setViewportSize({ width: 390, height: 844 });
      await openMapAt(broker, MARINA, lang);
      await pin(main.id).click();
      await loaded();
      await compare(
        `phone-map-${lang}`,
        { file: '06b-phone.html', selector: '.phone >> nth=0' },
        await broker.screenshot(),
      );
      await broker.getByRole('button', { name: t.project.open, exact: true }).click();
      await loaded();
      await compare(
        `phone-information-${lang}`,
        { file: '06b-phone.html', selector: '.phone >> nth=1' },
        await broker.screenshot(),
      );
    }
  } finally {
    for (const id of ids) await unpublishProject(operator, id);
  }
});
