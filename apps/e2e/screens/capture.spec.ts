import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { type Browser, expect, type Page, test } from '@playwright/test';
import { messages } from '@reih/i18n';
import {
  activateAndLogIn,
  apiCall,
  createDataOperator,
  inviteAgencyAdmin,
  OPS,
  useLocalMapStyle,
} from '../tests/support';
import {
  type Lang,
  pictureFile,
  type ScreenName,
  SCREENS_DIR,
  screenSetFromEnv,
  writeReviewPage,
} from './catalogue';

/**
 * Design-review capture (design phase D): every screen built in Phases 2–4, in English and Arabic,
 * with the same fictional data on every run (D-02), so a "before" and an "after" set compare.
 * The set-up finds its records by name and creates only what is missing; the users are new on
 * every run. Not a test of behaviour: the e2e suite covers that.
 */
const BROKER = 'https://app.localhost';
const LANGS: readonly Lang[] = ['en', 'ar'];
const OUT = join(SCREENS_DIR, screenSetFromEnv());

const marketToday = () => new Date(Date.now() + 3 * 3_600_000).toISOString().slice(0, 10);

type Json = Record<string, unknown> & { id: string };

async function getJson<T = Json>(page: Page, path: string): Promise<T> {
  const response = await page.request.get(`${new URL(page.url()).origin}/api/v1${path}`);
  expect(response.status(), `GET ${path}`).toBe(200);
  return (await response.json()) as T;
}

async function create(page: Page, path: string, data: object): Promise<Json> {
  const response = await apiCall(page, 'post', path, data);
  expect(response.status, `POST ${path}: ${JSON.stringify(response.body)}`).toBe(201);
  return response.body as Json;
}

/** The record of this list whose English name is nameEn, created with data when there is none. */
async function ensure(page: Page, path: string, nameEn: string, data: object, query = '') {
  const found = await getJson<{ items: (Json & { nameEn: string })[] }>(
    page,
    `${path}?pageSize=100&q=${encodeURIComponent(nameEn)}${query}`,
  );
  return found.items.find((item) => item.nameEn === nameEn) ?? create(page, path, data);
}

async function setLanguage(page: Page, lang: Lang) {
  const saved = await apiCall(page, 'patch', '/me/preferences', { language: lang });
  expect(saved.status).toBe(200);
}

/** Waits until the page has its heading and no loading line, then takes a full-page picture. */
async function shot(page: Page, name: ScreenName, lang: Lang, { settle = true } = {}) {
  if (settle) {
    const copy = messages[lang].state;
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
    await expect(page.getByText(copy.loading, { exact: true })).toHaveCount(0);
    await expect(page.getByText(copy.checkingSession, { exact: true })).toHaveCount(0);
  }
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: join(OUT, pictureFile(name, lang)),
    fullPage: true,
    animations: 'disabled',
    caret: 'hide',
  });
}

async function freshPage(browser: Browser): Promise<Page> {
  return (await browser.newContext({ ignoreHTTPSErrors: true })).newPage();
}

test.describe.serial('design review screens', () => {
  let operator: Page;
  let admin: Page;
  let broker: Page;
  const ids: Record<string, string> = {};

  test.beforeAll(() => {
    mkdirSync(OUT, { recursive: true });
  });

  test.afterAll(() => {
    writeReviewPage();
  });

  test('set-up: users and fictional data', async ({ browser }) => {
    ({ operator, admin } = await createDataOperator(browser));

    // Reference data of the Platform Admin, for the units.
    const kind = async (path: string, nameEn: string, data: object) =>
      (await ensure(admin, `/admin/reference/${path}`, nameEn, { nameEn, ...data })).id;
    const apartment = await kind('property-types', 'Apartment', {
      code: 'review_apartment',
      nameAr: 'شقة',
    });
    const roofApartment = await kind('property-types', 'Roof apartment', {
      code: 'review_roof_apartment',
      nameAr: 'شقة روف',
    });
    const oneBed = await kind('layouts', '1 bedroom and salon', {
      code: 'review_1br',
      nameAr: 'غرفة نوم وصالون',
      bedrooms: 1,
    });
    const twoBed = await kind('layouts', '2 bedrooms and salon', {
      code: 'review_2br',
      nameAr: 'غرفتا نوم وصالون',
      bedrooms: 2,
    });
    const fourBed = await kind('layouts', '4 bedrooms and salon', {
      code: 'review_4br',
      nameAr: '4 غرف نوم وصالون',
      bedrooms: 4,
    });

    // Content of the Data Operator (fictional names from the reference screens).
    const damascus = await ensure(
      operator,
      '/content/areas',
      'Damascus',
      {
        level: 'governorate',
        nameAr: 'دمشق',
        nameEn: 'Damascus',
        center: { lng: 36.29, lat: 33.51 },
      },
      '&level=governorate',
    );
    const district = async (nameEn: string, nameAr: string, lng: number, lat: number) =>
      ensure(
        operator,
        '/content/areas',
        nameEn,
        { level: 'district', parentId: damascus.id, nameAr, nameEn, center: { lng, lat } },
        '&level=district',
      );
    const dummar = await district('Dummar', 'دمر', 36.2371, 33.5388);
    const mezzeh = await district('Mezzeh', 'المزة', 36.2457, 33.5022);
    const developer = async (nameEn: string, nameAr: string, website: string) =>
      ensure(operator, '/content/developers', nameEn, {
        nameEn,
        nameAr,
        descriptionEn: `${nameEn} builds residential towers in Damascus.`,
        descriptionAr: `${nameAr} تطوّر أبراجًا سكنية في دمشق.`,
        website,
      });
    const noor = await developer(
      'Noor Crest Properties',
      'نور كريست العقارية',
      'https://noorcrest.example',
    );
    const sahil = await developer('Sahil Developments', 'ساحل للتطوير', 'https://sahil.example');
    await developer('Azraq Living', 'أزرق ليفنغ', 'https://azraq.example');
    ids.developer = noor.id;

    const harbour = await ensure(operator, '/content/projects', 'Harbour Edge Tower', {
      nameEn: 'Harbour Edge Tower',
      nameAr: 'برج هاربر إيدج',
      descriptionEn: 'A 42-storey residential tower above the Barada valley.',
      descriptionAr: 'برج سكني من 42 طابقًا فوق وادي بردى.',
      developerId: noor.id,
      districtId: dummar.id,
      location: { lng: 36.2375, lat: 33.539 },
      stage: 'upcoming',
      expectedHandover: { quarter: 4, year: 2029 },
      ownershipType: 'green_title_deed',
    });
    ids.project = harbour.id;
    const vista = await ensure(operator, '/content/projects', 'Marina Vista Residences', {
      nameEn: 'Marina Vista Residences',
      nameAr: 'مارينا فيستا ريزيدنسز',
      developerId: sahil.id,
      districtId: mezzeh.id,
      location: { lng: 36.246, lat: 33.5025 },
      stage: 'under_construction',
      expectedHandover: { quarter: 2, year: 2028 },
      ownershipType: 'green_title_deed',
    });
    const verified = await apiCall(operator, 'post', `/content/projects/${vista.id}/verify`, {
      date: marketToday(),
      source: 'Developer price list',
    });
    expect(verified.status).toBe(200);

    const contact = await getJson<{ items: (Json & { fullName: string })[] }>(
      operator,
      `/content/sales-contacts?pageSize=100&q=${encodeURIComponent('Rania Saleh')}`,
    );
    if (!contact.items.some((item) => item.fullName === 'Rania Saleh')) {
      await create(operator, '/content/sales-contacts', {
        developerId: noor.id,
        fullName: 'Rania Saleh',
        title: 'Senior sales manager',
        phone: '+963970000041',
        languages: ['ar', 'en'],
        verifiedAt: marketToday(),
        verificationSource: 'Call with the developer',
        projectIds: [harbour.id],
      });
    }

    const units = `/content/projects/${harbour.id}/units`;
    const existing = await getJson<{ total: number }>(operator, `${units}?pageSize=1`);
    if (existing.total === 0) {
      const unit = (unitNumber: string, data: object) =>
        create(operator, units, { unitNumber, bathrooms: null, ...data });
      const first = await unit('1204', {
        propertyTypeId: apartment,
        layoutId: oneBed,
        floorLabel: '12',
        internalAreaSqm: '78',
        priceSyp: '1250000',
      });
      await unit('1507', {
        propertyTypeId: apartment,
        layoutId: twoBed,
        floorLabel: '15',
        internalAreaSqm: '121',
        priceSyp: '1950000',
        status: 'reserved',
      });
      await unit('2201', {
        propertyTypeId: roofApartment,
        layoutId: fourBed,
        floorLabel: '22',
        internalAreaSqm: '312',
        priceSyp: null,
        status: 'on_request',
      });
      const edited = await apiCall(operator, 'patch', `${units}/${first.id}`, {
        priceSyp: '1280000',
      });
      expect(edited.status).toBe(200);
    }
    const plans = `/content/projects/${harbour.id}/payment-plans`;
    const planList = await getJson<{ total: number }>(operator, `${plans}?pageSize=1`);
    if (planList.total === 0) {
      await create(operator, plans, {
        name: 'Launch plan 70/30',
        milestones: [
          { labelEn: 'On booking', labelAr: 'عند الحجز', percentage: '10', timing: 'on_booking' },
          {
            labelEn: 'During construction',
            labelAr: 'أثناء البناء',
            percentage: '60',
            timing: 'construction_stage',
            constructionPct: 60,
          },
          {
            labelEn: 'On handover',
            labelAr: 'عند التسليم',
            percentage: '30',
            timing: 'on_handover',
          },
        ],
      });
    }

    const agencies = await getJson<{ items: Json[] }>(
      admin,
      `/admin/agencies?pageSize=100&q=${encodeURIComponent('E2E Test Agency')}`,
    );
    expect(agencies.items.length).toBeGreaterThan(0);
    ids.agency = agencies.items[0]!.id;

    broker = await activateAndLogIn(browser, inviteAgencyAdmin('en').email);
  });

  test('public screens', async ({ browser }) => {
    const page = await freshPage(browser);
    for (const lang of LANGS) {
      const copy = messages[lang].auth.login;
      await page.goto(`${BROKER}/${lang}/login`);
      await shot(page, 'broker-login', lang);
      await page.getByLabel(copy.email).fill('nobody@reih.test');
      await page.getByLabel(copy.password, { exact: true }).fill('not-the-password');
      await page.getByRole('button', { name: copy.submit }).click();
      await expect(page.getByRole('alert').first()).toBeVisible();
      await shot(page, 'broker-login-error', lang);
      await page.goto(`${OPS}/${lang}/login`);
      await shot(page, 'ops-login', lang);
      await page.goto(`${BROKER}/${lang}/activate`);
      await shot(page, 'broker-activate-invalid', lang);
      await page.goto(`${BROKER}/${lang}/forgot-password`);
      await shot(page, 'broker-forgot-password', lang);
      await page.goto(`${BROKER}/${lang}/reset-password`);
      await shot(page, 'broker-reset-password-invalid', lang);
      await page.goto(`${BROKER}/${lang}/no-access`);
      await shot(page, 'broker-no-access', lang);
    }
  });

  test('broker web app (Agency Admin)', async () => {
    for (const lang of LANGS) {
      const copy = messages[lang].agencySettings.tabs;
      await setLanguage(broker, lang);
      await broker.goto(`${BROKER}/${lang}`);
      await shot(broker, 'broker-home', lang);
      await broker.goto(`${BROKER}/${lang}/profile`);
      await shot(broker, 'broker-profile', lang);
      await broker.goto(`${BROKER}/${lang}/agency-settings`);
      await shot(broker, 'agency-branding', lang);
      await broker.getByRole('tab', { name: copy.members }).click();
      await shot(broker, 'agency-members', lang);
      await broker.getByRole('tab', { name: copy.invitations }).click();
      await shot(broker, 'agency-invitations', lang);
    }
  });

  test('broker web app: catalogs (P7.3, references 08 to 10)', async () => {
    // A demo project with units (D-02), from the map's own answer for the whole of Syria.
    const answer = await getJson<{ features: { properties: { id: string; name: string } }[] }>(
      broker,
      '/map/projects?bbox=35.5,32.2,42.5,37.4',
    );
    let found: { projectId: string; units: { id: string }[] } | null = null;
    for (const { properties } of answer.features.filter(
      (item) => !item.properties.name.startsWith('E2E'),
    )) {
      const units = await getJson<{ items: { id: string }[] }>(
        broker,
        `/projects/${properties.id}/units?pageSize=2`,
      );
      if (units.items.length >= 2) {
        found = { projectId: properties.id, units: units.items };
        break;
      }
    }
    expect(found, 'a published project with two units').toBeTruthy();
    const { projectId, units } = found!;
    // The empty library in both languages, before any catalog exists.
    for (const lang of LANGS) {
      await setLanguage(broker, lang);
      await broker.goto(`${BROKER}/${lang}/catalogs`);
      await shot(broker, 'catalog-library-empty', lang);
    }
    const created = await create(broker, '/catalogs', {
      title: 'Marina and Creek options',
      clientName: 'Khalid Mansour',
    });
    const catalogId = created.id as string;
    for (const unit of units) {
      await create(broker, `/catalogs/${catalogId}/items`, { projectId, unitId: unit.id });
    }
    await create(broker, '/catalogs', { title: 'Ready units under 2M' });
    for (const lang of LANGS) {
      const copy = messages[lang];
      await setLanguage(broker, lang);
      await broker.goto(`${BROKER}/${lang}/projects/${projectId}/units`);
      await expect(broker.locator('tbody tr').first()).toBeVisible();
      await broker.locator('tbody tr').first().getByRole('button').first().click();
      await broker
        .getByRole('article')
        .getByRole('button', { name: copy.project.addToCatalog })
        .click();
      await expect(broker.getByRole('dialog').getByRole('radio').first()).toBeVisible();
      await shot(broker, 'catalog-add-dialog', lang, { settle: false });
      await broker.keyboard.press('Escape');
      await broker.goto(`${BROKER}/${lang}/catalogs`);
      await shot(broker, 'catalog-library', lang);
      await broker.goto(`${BROKER}/${lang}/catalogs/${catalogId}`);
      await shot(broker, 'catalog-builder', lang);
    }
  });

  test('operations dashboard (Data Operator)', async () => {
    await useLocalMapStyle(operator);
    for (const lang of LANGS) {
      const m = messages[lang];
      const content = m.content;
      const dialog = operator.getByRole('dialog');
      await setLanguage(operator, lang);
      await operator.goto(`${OPS}/${lang}`);
      await shot(operator, 'ops-home', lang);
      await operator.goto(`${OPS}/${lang}/profile`);
      await shot(operator, 'ops-profile', lang);

      // Developers: the list as is, its states, the new-developer dialog and one developer.
      const developersApi = '**/api/v1/content/developers?*';
      await operator.goto(`${OPS}/${lang}/developers`);
      await shot(operator, 'developers', lang);
      await operator.route(developersApi, () => {
        // Left unanswered, so the loading state stays on screen.
      });
      await operator.reload();
      await expect(operator.getByText(m.state.loading, { exact: true }).first()).toBeVisible();
      await shot(operator, 'developers-loading', lang, { settle: false });
      await operator.unroute(developersApi);
      await operator.route(developersApi, (route) => route.abort('internetdisconnected'));
      await operator.reload();
      await expect(operator.getByRole('button', { name: m.state.retry })).toBeVisible();
      await shot(operator, 'developers-error', lang, { settle: false });
      await operator.unroute(developersApi);
      await operator.reload();
      const search = operator.getByRole('search');
      await search.getByRole('searchbox').fill('zz-no-such-developer');
      await search.getByRole('button', { name: content.common.apply }).click();
      await expect(operator.getByText(content.developers.noMatch)).toBeVisible();
      await shot(operator, 'developers-no-match', lang);
      await operator.getByRole('button', { name: content.developers.new }).click();
      await expect(dialog).toBeVisible();
      await shot(operator, 'developer-new-dialog', lang, { settle: false });
      await operator.keyboard.press('Escape');
      await operator.goto(`${OPS}/${lang}/developers/${ids.developer}`);
      await shot(operator, 'developer', lang);

      await operator.goto(`${OPS}/${lang}/sales-contacts`);
      // The dev database holds many e2e contacts: show this run's one, found by its name.
      const contactSearch = operator.getByRole('search');
      await contactSearch.getByRole('searchbox').fill('Rania Saleh');
      await contactSearch.getByRole('button', { name: content.common.apply }).click();
      await expect(operator.getByRole('row').filter({ hasText: 'Rania Saleh' })).toBeVisible();
      await shot(operator, 'sales-contacts', lang);
      await operator
        .getByRole('row')
        .filter({ hasText: 'Rania Saleh' })
        .getByRole('button', { name: content.common.edit })
        .click();
      await expect(dialog).toBeVisible();
      await shot(operator, 'sales-contact-dialog', lang, { settle: false });
      await operator.keyboard.press('Escape');

      await operator.goto(`${OPS}/${lang}/areas`);
      await shot(operator, 'areas-governorates', lang);
      await operator.getByRole('tab', { name: content.areas.tabs.district, exact: true }).click();
      await shot(operator, 'areas-districts', lang);

      await operator.goto(`${OPS}/${lang}/projects`);
      await shot(operator, 'projects', lang);
      await operator.goto(`${OPS}/${lang}/projects/new`);
      await shot(operator, 'project-new', lang);

      // The project editor: five tabs, unit history, the refused publish and the Verify dialog.
      const project = `${OPS}/${lang}/projects/${ids.project}`;
      for (const [tab, name] of [
        ['details', 'project-details'],
        ['amenities', 'project-amenities'],
        ['media', 'project-media'],
        ['plans', 'project-plans'],
        ['units', 'project-units'],
      ] as const) {
        await operator.goto(`${project}?tab=${tab}`);
        await expect(operator.getByRole('tab', { selected: true })).toHaveText(
          content.projects.tabs[tab],
        );
        await shot(operator, name, lang);
      }
      await operator
        .getByRole('row')
        .filter({ hasText: '1204' })
        .getByRole('button', { name: content.projects.units.history.open })
        .click();
      await expect(dialog).toBeVisible();
      await shot(operator, 'project-unit-history', lang, { settle: false });
      await operator.keyboard.press('Escape');
      await operator.goto(`${project}?tab=details`);
      await operator.getByRole('button', { name: content.projects.actions.publish }).click();
      await expect(
        operator.getByRole('dialog', { name: content.projects.publish.checklistTitle }),
      ).toBeVisible();
      await shot(operator, 'project-publish-checklist', lang, { settle: false });
      await operator.keyboard.press('Escape');
      await operator.getByRole('button', { name: content.projects.actions.verify }).click();
      await expect(dialog).toBeVisible();
      await shot(operator, 'project-verify-dialog', lang, { settle: false });
      await operator.keyboard.press('Escape');

      await operator.goto(`${OPS}/${lang}/needs-verification`);
      await shot(operator, 'needs-verification', lang);
    }
  });

  test('operations dashboard (Platform Admin)', async () => {
    for (const lang of LANGS) {
      await setLanguage(admin, lang);
      await admin.goto(`${OPS}/${lang}/agencies`);
      await shot(admin, 'agencies', lang);
      await admin.goto(`${OPS}/${lang}/agencies/${ids.agency}`);
      await shot(admin, 'agency-detail', lang);
      await admin.goto(`${OPS}/${lang}/staff`);
      await shot(admin, 'staff', lang);
      await admin.goto(`${OPS}/${lang}/reference-data`);
      await shot(admin, 'reference-data', lang);
      await admin.goto(`${OPS}/${lang}/currencies-settings`);
      await shot(admin, 'currencies-settings', lang);
    }
  });
});
