import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, type Locator, type Page, test } from '@playwright/test';
import { messages } from '@reih/i18n';
import {
  apiGet,
  enableCurrency,
  openMapAt,
  publishProject,
  recordedFilm,
  marketDay,
  unpublishProject,
  writtenPdf,
} from '../tests/project-fixture';
import {
  activateAndLogIn,
  apiCall,
  createDataOperator,
  inviteAgencyAdmin,
  shown,
} from '../tests/support';
import { SCREENS_DIR } from './catalogue';

const UI_DIR = resolve(import.meta.dirname, '../../../docs/design/ui');
const OUT = join(SCREENS_DIR, 'project-card');
const LANGS = ['en', 'ar'] as const;
const MEZZEH = { lng: 36.2457, lat: 33.5032, zoom: 14 };

/**
 * The project card beside its reference files (P6.3), not a test suite: each picture shows the
 * reference on the left and the built screen on the right. They go to
 * docs/design/screens/project-card/ (not committed). Its project is made here and unpublished again.
 */
test('the project card beside references 05, 06, 06b and 07', async ({ browser }) => {
  mkdirSync(OUT, { recursive: true });
  const { operator, admin } = await createDataOperator(browser);
  const restoreEuro = await enableCurrency(admin, 'EUR');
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
      '/content/areas?level=district&active=true&pageSize=100&q=Mezzeh',
    );
    const developers = await apiGet<{ items: { id: string; nameEn: string }[] }>(
      operator,
      '/content/developers?active=true&pageSize=100',
    );
    const district = areas.items.find((item) => item.nameEn === 'Mezzeh');
    const developer = developers.items.find((item) => !item.nameEn.startsWith('E2E'));
    expect(district && developer, 'the demo data (pnpm db:seed:demo)').toBeTruthy();
    const shared = { developer: { id: developer!.id }, district: { id: district!.id } };
    const film = await recordedFilm(operator);
    const main = await publishProject(operator, broker, {
      ...shared,
      nameEn: 'Marina Vista Residences',
      nameAr: 'مارينا فيستا ريزيدنسز',
      descriptionEn:
        'A 38-storey tower on the marina promenade with studios to four-bedroom penthouses, a podium park and direct walk to the tram. Every home has a balcony, and the podium holds two pools, a gym and a play area.',
      descriptionAr:
        'برج من 38 طابقًا على ممشى المارينا، من الاستوديو إلى بنتهاوس بأربع غرف نوم، مع حديقة على سطح المنصة ووصول مباشر إلى الترام. لكل منزل شرفة، وفي المنصة مسبحان وصالة رياضية ومنطقة ألعاب.',
      location: { lng: MEZZEH.lng, lat: MEZZEH.lat },
      images: 4,
      serviceChargeSypPerSqm: '193.75',
      verified: { date: marketDay(), source: 'Developer price list' },
      amenities: 4,
      documents: [
        { type: 'brochure', title: 'Brochure 2026', buffer: writtenPdf('Brochure 2026') },
        { type: 'floor_plan', title: 'Floor plans, tower A', buffer: writtenPdf('Floor plans') },
        { type: 'master_plan', title: 'Master plan', buffer: writtenPdf('Master plan') },
        ...(film ? [{ type: 'video' as const, title: 'Site video', buffer: film }] : []),
      ],
      plans: [
        {
          name: '60/40',
          milestones: [
            { labelEn: 'Booking', labelAr: 'الحجز', percentage: '10', timing: 'on_booking' },
            {
              labelEn: 'Construction',
              labelAr: 'الإنشاء',
              percentage: '50',
              timing: 'construction_stage',
              constructionPct: 60,
            },
            { labelEn: 'Handover', labelAr: 'التسليم', percentage: '40', timing: 'on_handover' },
          ],
        },
        {
          name: 'Post-handover 50/50',
          milestones: [
            { labelEn: 'Booking', labelAr: 'الحجز', percentage: '50', timing: 'on_booking' },
            {
              labelEn: 'After handover',
              labelAr: 'بعد التسليم',
              percentage: '50',
              timing: 'after_handover',
              monthsAfterHandover: 24,
            },
          ],
        },
      ],
      contacts: [
        {
          fullName: 'Rania Saleh',
          title: 'Senior sales manager',
          phone: '+963900000001',
          whatsapp: '+963900000001',
          email: 'rania@reih.test',
          languages: ['ar', 'en'],
        },
        {
          fullName: 'Yousef Karim',
          title: 'Sales manager',
          phone: '+963900000002',
          languages: ['en', 'ru'],
        },
      ],
      units: [
        {
          unitNumber: '0812',
          floorLabel: '8',
          bedrooms: 1,
          internalAreaSqm: '89',
          totalAreaSqm: '101.5',
          priceSyp: '2050000',
          view: 'Sea view',
          bathrooms: 2,
          tagged: true,
          floorPlan: 'Floor plans, tower A',
        },
        {
          unitNumber: '0401',
          floorLabel: '4',
          bedrooms: 1,
          internalAreaSqm: '52.40',
          priceSyp: '1450000',
        },
        {
          unitNumber: '3801',
          floorLabel: '38',
          bedrooms: 2,
          internalAreaSqm: '210',
          priceSyp: '6200000',
        },
        {
          unitNumber: '1407',
          floorLabel: '14',
          bedrooms: 1,
          internalAreaSqm: '94',
          priceSyp: '2180000',
          status: 'sold',
        },
      ],
    });
    ids.push(main.id);
    const upcoming = await publishProject(operator, broker, {
      ...shared,
      nameEn: 'Harbour Edge Tower',
      nameAr: 'برج هاربور إيدج',
      location: { lng: MEZZEH.lng + 0.012, lat: MEZZEH.lat + 0.012 },
      stage: 'upcoming',
      expectedLaunchDate: '2027-01-15',
      verified: { date: marketDay(37), source: 'Developer price list' },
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
      await openMapAt(broker, MEZZEH, lang);
      await pin(main.id).click();
      const panel = broker.getByRole('complementary');
      await loaded();
      await broker.screenshot({ path: join(OUT, `desktop-page-${lang}.png`) });
      await compare(
        `desktop-information-${lang}`,
        { file: ref, selector: asidePart },
        await panel.screenshot(),
      );
      await prefer({ currency: 'EUR' });
      await broker.reload();
      await loaded();
      await panel.locator('.reih-card-scroll').evaluate((element) => {
        element.scrollTop = element.scrollHeight;
      });
      await compare(
        `desktop-information-eur-${lang}`,
        { file: ref, selector: asidePart },
        await panel.screenshot(),
      );

      // Every other tab beside its part of reference 06, in EUR where prices show.
      const at = (scope: Locator, key: keyof typeof t.project.tabs) =>
        scope.getByRole('tab', {
          name: new RegExp(`^${shown(t.project.tabs[key], { count: '' }).trim()}`),
        });
      const tabs = {
        units: 'Units',
        amenities: 'Amenities',
        plans: 'Payment plans',
        documents: 'Documents & videos',
        seller: 'Seller',
      } as const;
      const part = (title: string) => ({
        file: '06-project-panel-tabs.html',
        selector: `section.panel:has(h3:text-is("${title}"))`,
      });
      for (const [key, title] of Object.entries(tabs)) {
        await at(panel, key as keyof typeof tabs).click();
        if (key === 'units') await panel.locator('button.reih-group').first().click();
        if (key === 'units') await expect(panel.locator('.reih-unit-row').first()).toBeVisible();
        if (key === 'seller') {
          const contact = panel.locator('.reih-contact').first();
          await contact.locator('button.reih-reveal').click();
          await expect(contact.locator('.reih-phone')).toBeVisible();
        }
        await compare(`tab-${key}-${lang}`, part(title), await panel.screenshot());
      }
      const reveal = '**/api/v1/contacts/*/reveal';
      await broker.route(reveal, (route) =>
        route.fulfill({
          status: 403,
          json: { error: { code: 'CONTACT_NOT_AVAILABLE', message: 'x', details: {} } },
        }),
      );
      await panel.locator('button.reih-reveal').click();
      await expect(panel.getByRole('alert')).toBeVisible();
      await compare(`tab-seller-refused-${lang}`, part('Seller'), await panel.screenshot());
      await broker.unroute(reveal);
      if (film) {
        await at(panel, 'documents').click();
        await panel.getByRole('button', { name: `${t.project.documents.play} Site video` }).click();
        const video = broker.locator('dialog[open] video');
        await expect
          .poll(() => video.evaluate((element) => (element as HTMLVideoElement).currentTime))
          .toBeGreaterThan(1);
        await broker.screenshot({ path: join(OUT, `video-${lang}.png`) });
        await broker.keyboard.press('Escape');
      }
      await at(panel, 'units').click();
      await panel.locator('.reih-unit-row').filter({ hasText: '0812' }).click();
      await expect(panel.locator('.reih-unit-price')).toBeVisible();
      await broker.waitForTimeout(500);
      await compare(
        `unit-card-${lang}`,
        { file: '07-units.html', selector: 'aside section >> nth=0' },
        await panel.screenshot(),
      );

      // The full list beside reference 07; then while it loads and when it fails.
      const page07 = { file: '07-units.html', selector: 'body' };
      const listPage = `https://app.localhost/${lang}/projects/${main.id}/units`;
      await broker.goto(listPage);
      await broker.locator('tbody tr').filter({ hasText: '0812' }).getByRole('button').click();
      await expect(broker.locator('.reih-unit-price')).toBeVisible();
      await broker.waitForTimeout(500);
      await compare(`units-${lang}`, page07, await broker.screenshot({ fullPage: true }));
      const list = `**/api/v1/projects/${main.id}/units?*`;
      let answer = () => undefined as void;
      const held = new Promise<void>((done) => (answer = done));
      await broker.route(list, async (route) => {
        await held;
        await route.abort('connectionreset');
      });
      await broker.goto(listPage);
      await expect(broker.getByText(t.state.loading).first()).toBeVisible();
      await broker.screenshot({ path: join(OUT, `units-loading-${lang}.png`) });
      answer();
      await expect(broker.getByRole('button', { name: t.state.retry })).toBeVisible();
      await broker.screenshot({ path: join(OUT, `units-error-${lang}.png`) });
      await broker.unroute(list);
      await prefer({ currency: 'SYP' });

      await openMapAt(broker, MEZZEH, lang);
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
      await openMapAt(broker, MEZZEH, lang);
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
      const full = broker.getByRole('dialog');
      for (const key of Object.keys(tabs) as (keyof typeof tabs)[]) {
        await at(full, key).click();
        await broker.screenshot({ path: join(OUT, `phone-${key}-${lang}.png`) });
      }
      await broker.goto(listPage);
      await expect(broker.locator('tbody tr').first()).toBeVisible();
      await broker.screenshot({ path: join(OUT, `phone-units-list-${lang}.png`), fullPage: true });
    }
  } finally {
    await restoreEuro();
    for (const id of ids) await unpublishProject(operator, id);
  }
});
