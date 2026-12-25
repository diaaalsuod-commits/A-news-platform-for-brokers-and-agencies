import AxeBuilder from '@axe-core/playwright';
import { type Browser, expect, type Locator, type Page, test } from '@playwright/test';
import { messages } from '@reih/i18n';
import { openMockedMap, PROJECTS, QUESTIONS } from '../assistant-mock';
import { retireCreated } from './e2e-content';
import { apiGet, marketDay, openMapAt, publishProject, writtenPdf } from './project-fixture';
import {
  activateAndLogIn,
  apiCall,
  createDataOperator,
  inviteAgencyAdmin,
  OPS,
  shown,
  useLocalMapStyle,
} from './support';

/**
 * NFR-14: axe-core on every screen, its tabs and its dialogs, in both languages, against the rules of
 * WCAG 2.1 A and AA. It also reads the title of each
 * page (WCAG 2.4.2), which axe does not judge. axe finds about half of what a review finds: the keyboard has its own review
 * (apps/e2e/screens/keyboard.spec.ts), and the rest is in docs/test-matrix.md.
 */
const BROKER = 'https://app.localhost';
const LANGS = ['ar', 'en'] as const;
type Lang = (typeof LANGS)[number];
type AxeResults = Awaited<ReturnType<AxeBuilder['analyze']>>;
const WCAG_AA = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];
const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1280, height: 800 };

const useLanguage = async (page: Page, lang: Lang) =>
  expect((await apiCall(page, 'patch', '/me/preferences', { language: lang })).status).toBe(200);

/** The screen has its title and its data; nothing is loading. */
async function settled(page: Page, lang: Lang) {
  const { state, explore } = messages[lang];
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeAttached();
  for (const text of [state.loading, state.checkingSession, explore.state.loading]) {
    await expect(page.getByText(text, { exact: true })).toHaveCount(0);
  }
}

/**
 * The contrast axe could not measure, which it does not count as a violation: a text over a picture or half
 * covered by something. Not listed: a symbol alone (✕, −, ▲), which is no text, and the credits of the map.
 */
function unmeasured(incomplete: AxeResults['incomplete']): string[] {
  return incomplete
    .filter(({ id }) => id === 'color-contrast')
    .flatMap(({ nodes }) => nodes)
    .filter((node) => !node.any.some((why) => why.data?.messageKey === 'nonBmp'))
    .map((node) => node.target.join(' '))
    .filter((target) => !target.includes('maplibregl-ctrl-attrib'));
}

const analyze = (page: Page) =>
  new AxeBuilder({ page })
    .withTags(WCAG_AA)
    // The development server's own overlay, never part of a page.
    .exclude('nextjs-portal')
    .analyze();

/** Written here on its own: the heading of each page in both languages, by its address (WCAG 2.4.2). */
const PAGES: [address: RegExp, title: Record<Lang, string>][] = [
  [/^\/login$/, { ar: 'تسجيل الدخول', en: 'Log in' }],
  [/^\/forgot-password$/, { ar: 'نسيت كلمة المرور', en: 'Forgot password' }],
  [/^\/reset-password$/, { ar: 'اختر كلمة مرور جديدة', en: 'Choose a new password' }],
  [/^\/activate$/, { ar: 'تفعيل حسابك', en: 'Activate your account' }],
  [/^\/no-access$/, { ar: 'لا يمكنك الوصول إلى هذا التطبيق', en: 'No access to this app' }],
  [/^\/no-such-page$/, { ar: 'الصفحة غير موجودة', en: 'Page not found' }],
  [/^\/profile$/, { ar: 'الملف الشخصي والتفضيلات', en: 'Profile and preferences' }],
  [/^\/map$/, { ar: 'مستكشف الخريطة', en: 'Map explorer' }],
  [/^\/projects\/[^/]+\/units$/, { ar: 'كل الوحدات', en: 'Full units list' }],
  [/^\/catalogs$/, { ar: 'الكتالوجات', en: 'Catalogs' }],
  [/^\/catalogs\/[^/]+$/, { ar: 'منشئ الكتالوج', en: 'Catalog builder' }],
  [/^\/agency-settings$/, { ar: 'إعدادات الوكالة', en: 'Agency settings' }],
  [/^$/, { ar: 'الرئيسية', en: 'Home' }],
  [/^\/developers$/, { ar: 'المطورون', en: 'Developers' }],
  [/^\/developers\/[^/]+$/, { ar: 'بيانات المطوّر', en: 'Developer details' }],
  [/^\/sales-contacts$/, { ar: 'جهات اتصال المبيعات', en: 'Sales contacts' }],
  [/^\/areas$/, { ar: 'المناطق', en: 'Areas' }],
  [/^\/projects$/, { ar: 'المشاريع', en: 'Projects' }],
  [/^\/projects\/new$/, { ar: 'مشروع جديد', en: 'New project' }],
  [/^\/projects\/[^/]+$/, { ar: 'تفاصيل المشروع', en: 'Project details' }],
  [/^\/needs-verification$/, { ar: 'بحاجة إلى تحقق', en: 'Needs verification' }],
  [/^\/agencies$/, { ar: 'الوكالات', en: 'Agencies' }],
  [/^\/agencies\/[^/]+$/, { ar: 'بيانات الوكالة', en: 'Agency details' }],
  [/^\/staff$/, { ar: 'الموظفون', en: 'Staff' }],
  [/^\/reference-data$/, { ar: 'البيانات المرجعية', en: 'Reference data' }],
  [/^\/currencies-settings$/, { ar: 'العملات والإعدادات', en: 'Currencies and settings' }],
];
const APP_TITLES = {
  [BROKER]: { ar: 'REIH للوسطاء', en: 'REIH Broker' },
  [OPS]: { ar: 'REIH للعمليات', en: 'REIH Operations' },
};

/** The title the browser should show for the page on the screen, such as "المشاريع · REIH للعمليات". */
function titleOf(page: Page, lang: Lang): string {
  const { origin, pathname } = new URL(page.url());
  const address = pathname.replace(/^\/(ar|en)/, '');
  const title = PAGES.find(([pattern]) => pattern.test(address))?.[1][lang];
  return `${title ?? `(no title is written here for ${address})`} · ${APP_TITLES[origin as keyof typeof APP_TITLES][lang]}`;
}

/**
 * The assistant's button, when the open filter lies over a part of it: the filter must be the one on top there.
 * Its contrast is measured on the same map without a filter.
 */
const coveredButton = (page: Page) =>
  page.evaluate(() => {
    const popover = document.querySelector('.reih-popover[role="dialog"]')!;
    const a = popover.getBoundingClientRect();
    const b = document.querySelector('.reih-assistant-open')!.getBoundingClientRect();
    const [left, right] = [Math.max(a.left, b.left), Math.min(a.right, b.right)];
    const [top, bottom] = [Math.max(a.top, b.top), Math.min(a.bottom, b.bottom)];
    if (left >= right || top >= bottom) return [];
    const onTop = document.elementFromPoint((left + right) / 2, (top + bottom) / 2);
    return popover.contains(onTop) ? ['.reih-assistant-open'] : [];
  });

/** Runs axe on what is on the screen now, and fails softly with every element it names. */
async function check(page: Page, name: string, lang: Lang, covered: string[] = []) {
  await settled(page, lang);
  await expect.soft(page, `the title of ${name} (${lang})`).toHaveTitle(titleOf(page, lang));
  const { violations, incomplete } = await analyze(page);
  const found = [
    ...violations.flatMap(({ id, nodes }) =>
      nodes.map((node) => `${id}: ${node.target.join(' ')} ${node.html}`),
    ),
    ...unmeasured(incomplete)
      .filter((target) => !covered.includes(target))
      .map((target) => `contrast not measured: ${target}`),
  ];
  expect.soft(found, `${name} (${lang})`).toEqual([]);
  // A wide table scrolls in its own box; the page itself never scrolls sideways.
  const beyond = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect.soft(beyond, `${name} (${lang}) is wider than the window by`).toBeLessThanOrEqual(0);
}

test.describe('accessibility (NFR-14, WCAG 2.1 AA)', () => {
  const stamp = Date.now();
  const names = { ar: `مشروع الوصول ${stamp}`, en: `E2E Access ${stamp}` };
  const spot = { lng: 38.61 + (stamp % 97) / 1000, lat: 34.52 + (stamp % 89) / 1000 };
  let operator: Page;
  let admin: Page;
  let broker: Page;
  let projectId: string;
  let developerId: string;

  test.beforeAll(async ({ browser }: { browser: Browser }) => {
    test.setTimeout(120_000);
    ({ operator, admin } = await createDataOperator(browser));
    broker = await activateAndLogIn(browser, inviteAgencyAdmin('en').email);
    await useLocalMapStyle(broker);
    await useLocalMapStyle(operator);
    const project = await publishProject(operator, broker, {
      nameAr: names.ar,
      nameEn: names.en,
      descriptionAr: 'برج سكني من صنع الاختبار.',
      descriptionEn: 'A residential tower made by the test.',
      developer: { nameAr: `مطوّر الوصول ${stamp}`, nameEn: `E2E Access developer ${stamp}` },
      district: { nameAr: `حي الوصول ${stamp}`, nameEn: `E2E Access district ${stamp}` },
      location: spot,
      stage: 'upcoming',
      expectedLaunchDate: '2027-09-01',
      images: 2,
      amenities: 3,
      documents: [{ type: 'brochure', title: 'Brochure', buffer: writtenPdf('Brochure') }],
      plans: [
        {
          name: 'Plan 40/60',
          milestones: [
            { labelAr: 'الحجز', labelEn: 'Booking', percentage: '40', timing: 'on_booking' },
            { labelAr: 'التسليم', labelEn: 'Handover', percentage: '60', timing: 'on_handover' },
          ],
        },
      ],
      contacts: [{ fullName: 'Rania Saleh', title: 'Sales manager', phone: '+963970000041' }],
      units: [
        {
          unitNumber: 'A1',
          bedrooms: 1,
          internalAreaSqm: '78',
          priceSyp: '1250000',
          floorLabel: '3',
        },
        {
          unitNumber: 'A2',
          bedrooms: 2,
          internalAreaSqm: '121',
          priceSyp: '1950000',
          floorLabel: '5',
          status: 'reserved',
        },
      ],
      verified: { date: marketDay(40), source: 'E2E: price list' },
    });
    projectId = project.id;
    developerId = project.developerId;
  });

  test.afterAll(() => retireCreated(operator));

  test('NFR-14 control: axe names a text of low contrast, a covered one, and a control without a name', async ({
    page,
  }) => {
    await page.goto(`${BROKER}/ar/login`);
    await expect(page.getByRole('button', { name: messages.ar.auth.login.submit })).toBeEnabled();
    await page.getByRole('main').evaluate((main) => {
      main.querySelector<HTMLElement>('.reih-muted')!.style.color = '#9ca3af';
      main.querySelector('label')!.remove();
      main.querySelector('h1')!.style.background = 'linear-gradient(#fff, #000)';
    });
    const { violations, incomplete } = await analyze(page);
    expect(violations.map(({ id }) => id).sort()).toEqual(['color-contrast', 'label']);
    expect(unmeasured(incomplete)).toEqual(['#login-title']);
  });

  for (const lang of LANGS) {
    const text = messages[lang];

    test(`NFR-14 the pages anyone may open (${lang})`, async ({ page }) => {
      for (const [app, origin] of [
        ['', BROKER],
        [', operations', OPS],
      ] as const) {
        for (const [name, path] of [
          ['log in', 'login'],
          ['forgot password', 'forgot-password'],
          ['reset password, no link', 'reset-password'],
          ['activate, no link', 'activate'],
          ['no access', 'no-access'],
          ['not found', 'no-such-page'],
        ] as const) {
          await page.goto(`${origin}/${lang}/${path}`);
          await check(page, `${name}${app}`, lang);
        }
      }
      await page.goto(`${BROKER}/${lang}/login`);
      await page.getByRole('button', { name: text.auth.login.submit }).click();
      await expect(page.getByRole('main').getByRole('alert').first()).toBeVisible();
      await check(page, 'log in, refused', lang);
    });

    test(`NFR-14 the map, the project card and the units list (${lang})`, async () => {
      test.setTimeout(150_000);
      const region = broker.getByRole('region', { name: text.explore.region });
      const pin = broker.locator(`.reih-pin[data-project-id="${projectId}"]`);
      await broker.setViewportSize(DESKTOP);
      await openMapAt(broker, { ...spot, zoom: 14 }, lang);
      await expect(pin).toBeVisible();
      await expect(region).toHaveAttribute('aria-busy', 'false');
      await check(broker, 'map', lang);

      const chips = broker.getByRole('group', { name: text.explore.filters.label });
      for (const group of [
        'location',
        'developer',
        'price',
        'handover',
        'stage',
        'unit',
      ] as const) {
        await chips
          .getByRole('button', { name: new RegExp(`^${text.explore.filters.group[group]}`) })
          .click();
        await expect(broker.locator('.reih-popover[role="dialog"]')).toBeVisible();
        await check(broker, `map, ${group} filter`, lang, await coveredButton(broker));
        await broker.keyboard.press('Escape');
      }
      await broker.getByRole('combobox', { name: text.explore.search.label }).fill(names[lang]);
      await expect(broker.getByRole('option').first()).toBeVisible();
      await check(broker, 'map, search', lang);
      await broker.keyboard.press('Escape');

      await pin.click();
      const panel = broker.getByRole('complementary');
      const tab = (scope: Locator, key: keyof typeof text.project.tabs) =>
        scope.getByRole('tab', {
          name: new RegExp(`^${shown(text.project.tabs[key], { count: '' }).trim()}`),
        });
      const tabs = ['information', 'units', 'amenities', 'plans', 'documents', 'seller'] as const;
      for (const key of tabs) {
        await tab(panel, key).click();
        await check(broker, `project card, ${key}`, lang);
      }
      await tab(panel, 'units').click();
      await panel.locator('button.reih-group').first().click();
      await panel.locator('button.reih-unit-row').first().click();
      await expect(panel.getByRole('article')).toBeVisible();
      await check(broker, 'unit card in the panel', lang);

      await broker.goto(`${BROKER}/${lang}/projects/${projectId}/units`);
      await broker.locator('tbody tr').first().getByRole('button').first().click();
      await expect(broker.getByRole('article')).toBeVisible();
      await check(broker, 'units list with a unit', lang);

      // NFR-07: the map and the card on a phone.
      await broker.setViewportSize(PHONE);
      await openMapAt(broker, { ...spot, zoom: 14 }, lang);
      await expect(pin).toBeVisible();
      await check(broker, 'phone, map', lang);
      await pin.click();
      await broker.getByRole('button', { name: text.project.open, exact: true }).click();
      await expect(broker.getByRole('dialog').getByRole('tab').first()).toBeVisible();
      // Tall enough for the whole card: axe 4.14 drops its contrast rule ("Element midpoint exceeds the grid
      // bounds") when a text is scrolled out of the card.
      await broker.setViewportSize({ ...PHONE, height: 1600 });
      await check(broker, 'phone, project card', lang);
      await broker.setViewportSize(DESKTOP);
    });

    test(`NFR-14 the assistant's panel in each of its states (${lang})`, async ({ page }) => {
      test.setTimeout(240_000);
      const { assistantPanel: t } = text;
      for (const [size, viewport] of [
        ['desktop', DESKTOP],
        ['tablet', { width: 768, height: 1024 }],
        // Tall enough for a whole answer, for the reason given above.
        ['phone', { ...PHONE, height: 2400 }],
      ] as const) {
        await page.unrouteAll();
        await useLocalMapStyle(page);
        await page.setViewportSize(viewport);
        const next = await openMockedMap(page, lang, [PROJECTS.mulberry]);
        await page.getByRole('button', { name: t.title, exact: true }).click();
        await check(page, `assistant, first time, ${size}`, lang);
        for (const kind of [
          'results',
          'vague',
          'alternatives',
          'clarify',
          'project',
          'places',
          'chat',
          'unavailable',
        ] as const) {
          next.kind = kind;
          await page.getByRole('textbox', { name: t.inputLabel }).fill(QUESTIONS[kind][lang]);
          await page.getByRole('button', { name: t.send }).click();
          await expect(
            kind === 'unavailable'
              ? page.locator('.reih-assistant-log').getByRole('alert')
              : page.locator('li[data-last] .reih-assistant-question', {
                  hasText: QUESTIONS[kind][lang],
                }),
          ).toBeVisible();
          await check(page, `assistant, ${kind}, ${size}`, lang);
          await page.getByRole('button', { name: t.newConversation }).click();
        }
      }
    });

    test(`NFR-14 catalogs, the profile and the agency's settings (${lang})`, async () => {
      await useLanguage(broker, lang);
      const catalog = await apiCall(broker, 'post', '/catalogs', { title: `E2E Access ${lang}` });
      expect(catalog.status).toBe(201);
      const catalogId = String(catalog.body.id);
      expect(
        (await apiCall(broker, 'post', `/catalogs/${catalogId}/items`, { projectId })).status,
      ).toBe(201);
      await broker.goto(`${BROKER}/${lang}/catalogs`);
      await check(broker, 'catalog library', lang);
      await broker.getByRole('button', { name: text.catalogs.new }).first().click();
      await expect(broker.getByRole('dialog')).toBeVisible();
      await check(broker, 'catalog library, new catalog', lang);
      await broker.goto(`${BROKER}/${lang}/catalogs/${catalogId}`);
      await check(broker, 'catalog builder', lang);
      await broker.goto(`${BROKER}/${lang}/projects/${projectId}/units`);
      await broker.locator('tbody tr').first().getByRole('button').first().click();
      await broker
        .getByRole('article')
        .getByRole('button', { name: text.project.addToCatalog })
        .click();
      await expect(broker.getByRole('dialog').getByRole('radio').first()).toBeVisible();
      await check(broker, 'add to catalog', lang);

      await broker.goto(`${BROKER}/${lang}/profile`);
      await check(broker, 'profile', lang);
      await broker.goto(`${BROKER}/${lang}/agency-settings`);
      await check(broker, 'agency branding', lang);
      for (const key of ['members', 'invitations'] as const) {
        await broker.getByRole('tab', { name: text.agencySettings.tabs[key] }).click();
        await check(broker, `agency ${key}`, lang);
      }
    });

    test(`NFR-14 the Data Operator's screens (${lang})`, async () => {
      test.setTimeout(150_000);
      await useLanguage(operator, lang);
      const { content } = text;
      const dialog = operator.getByRole('dialog');
      const inDialog = async (opener: Locator, name: string) => {
        await opener.click();
        await expect(dialog).toBeVisible();
        await check(operator, name, lang);
        await operator.keyboard.press('Escape');
        await expect(dialog).toHaveCount(0);
      };
      await operator.goto(`${OPS}/${lang}`);
      await check(operator, 'operations home', lang);
      await operator.goto(`${OPS}/${lang}/profile`);
      await check(operator, 'profile, operations', lang);
      await operator.goto(`${OPS}/${lang}/developers`);
      await check(operator, 'developers', lang);
      await inDialog(
        operator.getByRole('button', { name: content.developers.new }),
        'new developer',
      );
      await operator.goto(`${OPS}/${lang}/developers/${developerId}`);
      await check(operator, 'developer', lang);
      await operator.goto(`${OPS}/${lang}/sales-contacts`);
      await check(operator, 'sales contacts', lang);
      await inDialog(
        operator.getByRole('button', { name: content.common.edit }).first(),
        'edit a sales contact',
      );
      await operator.goto(`${OPS}/${lang}/areas`);
      await check(operator, 'governorates', lang);
      await operator.getByRole('tab', { name: content.areas.tabs.district, exact: true }).click();
      await check(operator, 'districts', lang);
      await operator.goto(`${OPS}/${lang}/projects`);
      await check(operator, 'projects', lang);
      await operator.goto(`${OPS}/${lang}/projects/new`);
      await check(operator, 'new project', lang);
      const project = `${OPS}/${lang}/projects/${projectId}`;
      for (const tab of ['details', 'amenities', 'media', 'plans', 'units'] as const) {
        await operator.goto(`${project}?tab=${tab}`);
        await expect(operator.getByRole('tab', { selected: true })).toHaveText(
          content.projects.tabs[tab],
        );
        await check(operator, `project, ${tab}`, lang);
      }
      const unit = operator.getByRole('row').filter({ hasText: 'A1' });
      await inDialog(
        operator.getByRole('button', { name: content.projects.units.new }),
        'new unit',
      );
      await inDialog(
        unit.getByRole('button', { name: content.projects.units.history.open }),
        'unit history',
      );
      await inDialog(
        operator.getByRole('button', { name: content.projects.actions.verify }),
        'verify a project',
      );
      await operator.goto(`${OPS}/${lang}/needs-verification`);
      await check(operator, 'needs verification', lang);
    });

    test(`NFR-14 the Platform Admin's screens (${lang})`, async () => {
      await useLanguage(admin, lang);
      const { items } = await apiGet<{ items: { id: string }[] }>(
        admin,
        '/admin/agencies?pageSize=1',
      );
      for (const [name, path] of [
        ['agencies', 'agencies'],
        ['agency', `agencies/${items[0]!.id}`],
        ['staff', 'staff'],
        ['reference data', 'reference-data'],
        ['currencies and settings', 'currencies-settings'],
      ] as const) {
        await admin.goto(`${OPS}/${lang}/${path}`);
        await check(admin, name, lang);
      }
      const rates = admin.getByRole('button', { name: text.admin.currencies.rates }).first();
      await rates.click();
      await expect(admin.getByLabel(text.admin.currencies.columns.effectiveDate)).toBeVisible();
      await check(admin, 'exchange rates', lang);
    });
  }
});
