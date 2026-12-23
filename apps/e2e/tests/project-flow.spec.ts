import { readFileSync } from 'node:fs';
import { expect, type Page, test } from '@playwright/test';
import { messages } from '@reih/i18n';
import { retireCreated, runAll } from './e2e-content';
import {
  apiGet,
  type FixtureAmenity,
  openMapAt,
  publishProject,
  recordedFilm,
  savedMap,
  enableCurrency,
  marketDay,
  writtenPdf,
} from './project-fixture';
import {
  dayText,
  activateAndLogIn,
  apiCall,
  createDataOperator,
  inviteAgencyAdmin,
  shown,
  switchToArabic,
  useLocalMapStyle,
  watchMissingMessages,
} from './support';

const LANGS = ['en', 'ar'] as const;
type Lang = (typeof LANGS)[number];
/** The temporary text of P6.3a: no tab may show it any more. */
const PLACEHOLDER = { en: 'This tab is not ready yet.', ar: 'هذا التبويب غير جاهز بعد.' };

/**
 * P6.3, the rest of the project card: units, amenities, payment plans, documents, the seller and the
 * reveal, and the full units list, on one full project made through the API and archived at the
 * end. Two tests change a value every user reads (the stale threshold, the SAR rate). Playwright runs
 * the whole suite with one worker, so nothing else reads them meanwhile; each restores the value in
 * finally, and afterAll checks both again.
 */
test.describe.serial('project card, full flow', () => {
  let operator: Page;
  let admin: Page;
  let broker: Page;
  const stamp = `${Date.now()}`;
  const spot = {
    lng: Number((37.6 + Math.random() * 1.4).toFixed(4)),
    lat: Number((33.6 + Math.random() * 0.9).toFixed(4)),
  };
  const names = { en: `E2E Flow ${stamp}`, ar: `رحلة ${stamp}` };
  const onlyEnglish = `Described in English only, ${stamp}`;
  const upcomingName = `E2E Flow Upcoming ${stamp}`;
  const developer = { nameAr: `مطوّر الرحلة ${stamp}`, nameEn: `E2E Flow Developer ${stamp}` };
  const source = `E2E list ${stamp}`;
  const first = {
    fullName: `Rania E2E ${stamp}`,
    title: 'Senior sales manager',
    phone: '+963970000033',
    whatsapp: '+963970000034',
    email: `e2e-rania-${stamp}@reih.test`,
    languages: ['ar', 'en'],
  };
  // No WhatsApp number and no email recorded.
  const second = { fullName: `Yousef E2E ${stamp}`, phone: '+963970000035', languages: ['ru'] };
  const inactive = { fullName: `Inactive E2E ${stamp}`, phone: '+963970000036', isActive: false };
  const secrets = [first.phone, first.whatsapp, second.phone, inactive.phone]
    .map((number) => number.slice(1))
    .concat(first.email);
  const brochure = writtenPdf(`Brochure ${stamp}`);
  let film: Buffer | null = null;
  let id: string | undefined;
  let upcomingId: string | undefined;
  let contactIds: string[] = [];
  let amenities: FixtureAmenity[] = [];
  let threshold = 0;
  let rate = { sypPerUnit: '' };
  /** Every answer of the API the broker's page got, except a reveal's own. */
  const answers: string[] = [];

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(300_000);
    ({ operator, admin } = await createDataOperator(browser));
    broker = await activateAndLogIn(browser, inviteAgencyAdmin('en').email);
    await useLocalMapStyle(broker);
    await broker
      .context()
      .grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'https://app.localhost' });
    broker.on('response', (response) => {
      const url = response.url();
      if (!url.includes('/api/v1/') || url.includes('/files/') || url.endsWith('/reveal')) return;
      void response.text().then(
        (text) => answers.push(`${url} ${text}`),
        () => undefined,
      );
    });
    ({ staleThresholdDays: threshold } = await apiGet<{ staleThresholdDays: number }>(
      admin,
      '/admin/settings',
    ));
    rate = (await latestRate())!;
    film = await recordedFilm(operator);

    const one = (unitNumber: string, floorLabel: string, size: string, priceSyp: string) => ({
      unitNumber,
      floorLabel,
      bedrooms: 1,
      internalAreaSqm: size,
      priceSyp,
    });
    const main = await publishProject(operator, broker, {
      nameAr: names.ar,
      nameEn: names.en,
      developer,
      district: { nameAr: `حي الرحلة ${stamp}`, nameEn: `E2E Flow District ${stamp}` },
      location: spot,
      verified: { date: marketDay(20), source },
      amenities: 3,
      documents: [
        { type: 'brochure', title: `Brochure ${stamp}`, buffer: brochure },
        { type: 'floor_plan', title: `Plan ${stamp}`, buffer: writtenPdf('Floor plan of 0101') },
        { type: 'master_plan', title: `Master ${stamp}`, buffer: writtenPdf('Master plan') },
        ...(film ? [{ type: 'video' as const, title: `Film ${stamp}`, buffer: film }] : []),
      ],
      plans: [
        {
          name: 'Plan 60/40',
          milestones: [
            { labelEn: 'Booking', labelAr: 'الحجز', percentage: '10', timing: 'on_booking' },
            {
              labelEn: 'Structure',
              labelAr: 'الهيكل',
              percentage: '50',
              timing: 'construction_stage',
              constructionPct: 60,
            },
            { labelEn: 'Keys', labelAr: 'المفاتيح', percentage: '40', timing: 'on_handover' },
          ],
        },
        {
          name: 'Plan thirds',
          milestones: [
            {
              labelEn: 'First third',
              labelAr: 'الثلث الأول',
              percentage: '33.33',
              timing: 'on_date',
              dueDate: '2027-03-01',
            },
            { labelEn: 'Second', labelAr: 'الثاني', percentage: '33.33', timing: 'on_handover' },
            {
              labelEn: 'Last',
              labelAr: 'الأخير',
              percentage: '33.34',
              timing: 'after_handover',
              monthsAfterHandover: 12,
            },
          ],
        },
      ],
      contacts: [first, second, inactive],
      units: [
        one('1001', '10', '80', '1500000'),
        one('0201', '2', '70', '1700000'),
        {
          ...one('0101', '1', '100', '1600000'),
          view: 'Sea view',
          bathrooms: 2,
          totalAreaSqm: '112.5',
          tagged: true,
          floorPlan: `Plan ${stamp}`,
        },
        one('M01', 'M', '60', '1300000'),
        one('G01', 'G', '65', '1200000'),
        one('B01', 'B', '90', '1400000'),
        ...Array.from({ length: 19 }, (_, index) =>
          one(
            `3${String(index).padStart(2, '0')}`,
            String(30 + index),
            '85',
            `${2_000_000 + index}`,
          ),
        ),
        // Cheaper than every available unit, so it would show in a wrong lowest price.
        { ...one('R01', '3', '75', '500000'), status: 'reserved' as const },
        { ...one('S01', '4', '75', '600000'), bedrooms: 2, status: 'sold' as const },
        // FR-UNT-02: a recorded price of a unit on request never reaches a broker.
        { ...one('Q01', '5', '75', '7777777'), bedrooms: 2, status: 'on_request' as const },
      ],
    });
    ({ id, contactIds, amenities } = main);
    ({ id: upcomingId } = await publishProject(operator, broker, {
      nameAr: upcomingName,
      nameEn: upcomingName,
      // No Arabic text: the Arabic card shows this one (FR-LOC-03).
      descriptionEn: onlyEnglish,
      developer: { id: main.developerId },
      district: { id: main.districtId },
      location: { lng: Number((spot.lng + 0.03).toFixed(4)), lat: spot.lat },
      stage: 'upcoming',
      expectedLaunchDate: '2027-09-01',
      units: [{ ...one('U01', '7', '75', '900000') }],
    }));
  });

  test.afterAll(async () => {
    // Whatever happened above, the values every user reads are the ones found at the start.
    await runAll(
      async () => {
        if (admin && threshold) await setThreshold(threshold);
      },
      async () => {
        if (!admin || !rate.sypPerUnit) return;
        if ((await latestRate())?.sypPerUnit !== rate.sypPerUnit) await addRate(rate.sypPerUnit);
      },
      () => retireCreated(operator),
      () => operator?.context().close(),
      () => admin?.context().close(),
      () => broker?.context().close(),
    );
  });

  // ---------------------------------------------------------------- helpers

  const latestRate = async () =>
    (
      await apiGet<{ items: { sypPerUnit: string }[] }>(
        admin,
        '/admin/currencies/SAR/rates?pageSize=1',
      )
    ).items[0];
  /** Dated today, also when it puts the old rate back: the history only grows (FR-ADM-05). */
  const addRate = async (sypPerUnit: string) =>
    expect(
      (
        await apiCall(admin, 'post', '/admin/currencies/SAR/rates', {
          sypPerUnit,
          effectiveDate: marketDay(),
        })
      ).status,
    ).toBe(201);
  const setThreshold = async (days: number) =>
    expect(
      (await apiCall(admin, 'patch', '/admin/settings', { staleThresholdDays: days })).status,
    ).toBe(200);
  const prefer = async (body: object) =>
    expect((await apiCall(broker, 'patch', '/me/preferences', body)).status).toBe(200);

  const pin = (project: string | undefined, page: Page = broker) =>
    page.locator(`.reih-pin[data-project-id="${project}"]`);
  const panel = (page: Page = broker) => page.getByRole('complementary');
  const tab = (lang: Lang, key: keyof typeof messages.en.project.tabs, page: Page = broker) =>
    panel(page).getByRole('tab', {
      name: new RegExp(`^${shown(messages[lang].project.tabs[key], { count: '' }).trim()}`),
    });
  const syp = (lang: Lang, amount: string) => (lang === 'ar' ? `${amount} ل.س` : `SYP ${amount}`);
  const openCard = async (lang: Lang = 'en', project = id, page: Page = broker) => {
    await openMapAt(page, { ...spot, zoom: 13 }, lang);
    await pin(project, page).click();
    await expect(tab(lang, 'information', page)).toBeVisible();
  };
  const contactCard = (name: string, page: Page = broker) =>
    page.locator('.reih-contact').filter({ hasText: name });
  const revealButton = (name: string, page: Page = broker, lang: Lang = 'en') =>
    contactCard(name, page).getByRole('button', {
      name: `${messages[lang].project.seller.reveal} ${name}`,
    });
  /** Nothing of a sales contact's numbers in the page or in what the tab keeps. */
  const expectNoNumbers = async (page: Page = broker) => {
    const kept = await page.evaluate(
      () =>
        `${document.documentElement.outerHTML} ${JSON.stringify({ ...sessionStorage })} ${JSON.stringify({ ...localStorage })}`,
    );
    for (const secret of secrets) expect(kept.includes(secret), 'a hidden number').toBe(false);
  };
  const openUnits = async (project = id) => {
    await broker.goto(`https://app.localhost/en/projects/${project}/units`);
    await expect(broker.locator('tbody tr').first()).toBeVisible();
  };
  const numbers = () => broker.locator('tbody tr td:first-child button bdi').allTextContents();

  // ---------------------------------------------------------------- the flow

  for (const lang of LANGS) {
    test(`FR-MAP-02 FR-PRJ-04 FR-PRJ-05 FR-PRJ-06 FR-PRJ-07 FR-UNT-01 FR-UNT-02 FR-UNT-04 FR-CNT-01 FR-CNT-03 from the pin to the revealed number and back (${lang})`, async () => {
      test.setTimeout(150_000);
      const missing = watchMissingMessages(broker);
      const t = messages[lang].project;
      const local = lang === 'ar' ? 'nameAr' : 'nameEn';
      answers.length = 0;
      await openCard(lang);
      const before = (await savedMap(broker)).view;

      // No tab still says that it is not ready (point 4 of the P6.3b approval).
      const tabs = panel().getByRole('tab');
      await expect(tabs).toHaveCount(6);
      for (let index = 0; index < 6; index += 1) {
        await tabs.nth(index).click();
        await expect(tabs.nth(index)).toHaveAttribute('aria-selected', 'true');
        await expect(panel().getByRole('tabpanel')).not.toBeEmpty();
        await expect(panel()).not.toContainText(PLACEHOLDER[lang]);
      }

      // FR-UNT-01: counts and lowest prices of the available units only.
      await tab(lang, 'units').click();
      const groups = panel().locator('button.reih-group');
      await expect(groups).toHaveCount(2);
      await expect(groups.nth(0)).toContainText(shown(t.units.groupCount, { count: 25 }));
      await expect(groups.nth(0)).toContainText(
        `${shown(t.units.groupFrom).trim()} ${syp(lang, '1,200,000')}`,
      );
      await expect(groups.nth(1)).toContainText(shown(t.units.groupCount, { count: 0 }));
      await expect(groups.nth(0)).toHaveAttribute('aria-expanded', 'false');
      await groups.nth(0).click();
      const rows = panel().locator('button.reih-unit-row');
      await expect(rows).toHaveCount(20);
      await expect(panel()).toContainText(shown(t.units.firstOf, { shown: 20, total: 25 }));
      const floors = async () =>
        (await rows.locator('.reih-unit-row-note bdi:first-child').allTextContents()).slice(0, 6);
      expect(await floors()).toEqual(['B', 'G', 'M', '1', '2', '10']);
      await groups.nth(0).click();
      await expect(rows).toHaveCount(0);
      await groups.nth(0).click();

      // FR-UNT-02: every field of the unit card.
      await rows.filter({ hasText: '0101' }).click();
      const unit = panel().getByRole('article');
      await expect(unit.getByRole('heading')).toBeFocused();
      await expect(unit.getByRole('heading')).toContainText(
        shown(t.units.unit, { number: '0101' }),
      );
      const fact = (key: string) => unit.locator(`[data-fact="${key}"] dd`);
      await expect(unit.locator('.reih-unit-price')).toHaveText(syp(lang, '1,600,000'));
      await expect(fact('pricePerArea')).toHaveText(syp(lang, '16,000'));
      await expect(fact('size')).toHaveText(`100 ${messages[lang].units.sqm}`);
      await expect(fact('totalArea')).toHaveText(`112.50 ${messages[lang].units.sqm}`);
      await expect(fact('floor')).toHaveText('1');
      await expect(fact('view')).toHaveText('Sea view');
      await expect(fact('bathrooms')).toHaveText('2');
      await expect(fact('propertyType')).not.toBeEmpty();
      await expect(fact('layout')).not.toBeEmpty();
      await expect(unit).toContainText(messages[lang].content.projects.units.status.available);
      await expect(unit.locator('.reih-unit-tags li')).toHaveCount(2);
      await expect(unit.getByRole('img')).toBeVisible();
      await expect(unit.getByRole('button', { name: shown(t.units.floorPlan) })).toBeVisible();
      // FR-UNT-04: the catalog button is live since P7.3 (catalog-builder.spec.ts adds with it).
      await expect(unit.getByRole('button', { name: t.addToCatalog })).toBeEnabled();
      await expect(unit.getByRole('button', { name: t.addToCatalog })).not.toHaveAttribute(
        'aria-disabled',
      );
      await panel().getByRole('button', { name: t.units.backToUnits }).click();
      await expect(rows.filter({ hasText: '0101' })).toBeFocused();

      // FR-PRJ-04: only the linked amenities, by category, in groups that open and close.
      await tab(lang, 'amenities').click();
      const categories = new Set(amenities.map((item) => item.categoryId)).size;
      await expect(groups).toHaveCount(categories);
      for (let index = 1; index < categories; index += 1) await groups.nth(index).click();
      const listed = panel().locator('.reih-amenities li');
      expect((await listed.allTextContents()).sort()).toEqual(
        amenities.map((item) => item[local]).sort(),
      );
      await groups.nth(0).click();
      await expect(panel().locator('.reih-amenities').first()).toBeHidden();

      // FR-PRJ-05, BR-02: the default plan first, a switch, and 100% on each.
      await tab(lang, 'plans').click();
      const plan = panel().getByRole('table');
      const cells = (row: number) =>
        plan.locator('tr').nth(row).locator('th, td').allTextContents();
      await expect(panel().getByRole('heading', { name: 'Plan 60/40' })).toContainText(
        t.plans.default,
      );
      expect((await cells(1)).slice(0, 2)).toEqual([lang === 'ar' ? 'الحجز' : 'Booking', '10%']);
      expect((await cells(3))[2]).toContain(lang === 'ar' ? 'الربع 4 من 2027' : 'Q4 2027');
      expect((await cells(4))[1]).toBe('100%');
      await panel()
        .getByLabel(t.plans.switch, { exact: true })
        .selectOption({ label: 'Plan thirds' });
      expect((await cells(1))[1]).toBe('33.33%');
      expect((await cells(1))[2]).toContain(dayText('2027-03-01', lang));
      expect((await cells(4))[1]).toBe('100%');

      // FR-PRJ-06, BR-14: each file with its type, to view or to download.
      await tab(lang, 'documents').click();
      const files = panel().locator('.reih-documents li');
      await expect(files).toHaveCount(film ? 4 : 3);
      const file = files.filter({ hasText: `Brochure ${stamp}` });
      await expect(file).toContainText(messages[lang].content.projects.media.types.brochure);
      const opened = broker.context().waitForEvent('page');
      const served = broker
        .context()
        .waitForEvent('response', (response) => response.url().includes('/api/v1/files/'));
      await file.getByRole('button', { name: t.documents.view }).click();
      const answer = await served;
      expect(answer.status()).toBe(200);
      expect(answer.headers()['content-type']).toContain('application/pdf');
      await (await opened).close();
      const downloading = broker.waitForEvent('download');
      await file.getByRole('button', { name: t.documents.download }).click();
      const download = await downloading;
      expect(download.suggestedFilename()).toMatch(/\.pdf$/);
      expect(readFileSync(await download.path()).equals(brochure)).toBe(true);

      // FR-UNT-04: Contact on a unit opens the seller, and reveals nothing by itself.
      await tab(lang, 'units').click();
      await rows.filter({ hasText: '0101' }).click();
      await unit.getByRole('button', { name: t.units.contact }).click();
      await expect(tab(lang, 'seller')).toHaveAttribute('aria-selected', 'true');
      await expect(panel().getByRole('group', { name: t.seller.label })).toBeFocused();

      // FR-PRJ-07, FR-DAT-02: the developer and the active contacts, with no number anywhere.
      await expect(panel().locator('.reih-seller-developer')).toContainText(developer[local]);
      await expect(panel().locator('.reih-contact')).toHaveCount(2);
      await expect(contactCard(first.fullName)).toContainText(first.title);
      await expect(contactCard(first.fullName)).toContainText(
        lang === 'ar' ? 'العربية، الإنجليزية' : 'Arabic, English',
      );
      await expect(panel()).not.toContainText(inactive.fullName);
      await expectNoNumbers();
      expect(answers.some((text) => text.includes(`/projects/${id}?`))).toBe(true);
      expect(answers.some((text) => text.includes(`/projects/${id}/units/`))).toBe(true);
      const leaked = () =>
        answers.filter((text) => secrets.some((secret) => text.includes(secret)));
      expect(leaked()).toEqual([]);

      // FR-CNT-01: one click, one request; the number takes the focus.
      let reveals = 0;
      const count = (request: { url: () => string }) => {
        if (request.url().endsWith('/reveal')) reveals += 1;
      };
      broker.on('request', count);
      await revealButton(first.fullName, broker, lang).dblclick();
      const card = contactCard(first.fullName);
      await expect(card.locator('.reih-phone')).toHaveText(first.phone);
      await expect(card.locator('.reih-phone')).toBeFocused();
      broker.off('request', count);
      expect(reveals).toBe(1);
      await expect(revealButton(second.fullName, broker, lang)).toBeVisible();
      expect(await panel().innerHTML()).not.toContain(second.phone.slice(1));

      // FR-CNT-03: call, WhatsApp and copy with the revealed number.
      await expect(card.getByRole('link', { name: t.seller.call })).toHaveAttribute(
        'href',
        `tel:${first.phone}`,
      );
      await expect(card.getByRole('link', { name: t.seller.whatsapp })).toHaveAttribute(
        'href',
        `https://wa.me/${first.whatsapp.slice(1)}`,
      );
      await expect(card.getByRole('link', { name: first.email })).toHaveAttribute(
        'href',
        `mailto:${first.email}`,
      );
      await card.getByRole('button', { name: t.seller.copy }).click();
      await expect(card.getByRole('status')).toHaveText(t.seller.copied);
      expect(await broker.evaluate(() => navigator.clipboard.readText())).toBe(first.phone);

      // Kept over a change of tab; gone once the card closes (FR-CNT-01).
      await tab(lang, 'information').click();
      await tab(lang, 'seller').click();
      await expect(card.locator('.reih-phone')).toHaveText(first.phone);
      await panel().getByRole('button', { name: messages[lang].explore.panel.close }).click();
      await expect(panel()).toBeHidden();
      await expect(pin(id)).toBeFocused();
      expect((await savedMap(broker)).view).toEqual(before);
      await expectNoNumbers();
      await pin(id).click();
      await tab(lang, 'seller').click();
      await expect(revealButton(first.fullName, broker, lang)).toBeVisible();
      await expectNoNumbers();
      expect(leaked()).toEqual([]);
      expect(missing).toEqual([]);
    });
  }

  test('FR-CNT-03 a contact with no WhatsApp number and no email recorded offers neither', async () => {
    await openCard();
    await tab('en', 'seller').click();
    await revealButton(second.fullName).click();
    const card = contactCard(second.fullName);
    await expect(card.locator('.reih-phone')).toHaveText(second.phone);
    await expect(card.getByRole('link')).toHaveCount(1);
  });

  // ---------------------------------------------------------------- units

  test('FR-PRJ-08 FR-UNT-03 the full list: floors from B up, sort, order, status and pages; a unit beside it', async () => {
    const t = messages.en.project.units;
    await openCard();
    await panel().getByRole('link', { name: t.fullList, exact: true }).click();
    await expect(broker).toHaveURL(new RegExp(`/en/projects/${id}/units$`));
    await expect(broker.getByRole('heading', { level: 1 })).toHaveText(
      shown(t.listTitle, { name: names.en }),
    );
    await expect.poll(async () => (await numbers()).length).toBe(20);
    expect((await numbers()).slice(0, 6)).toEqual(['B01', 'G01', 'M01', '0101', '0201', '1001']);
    await expect(broker.locator('.reih-units-count')).toContainText('25 units');

    // The second page has the five left.
    await broker.getByRole('button', { name: messages.en.table.next }).click();
    await expect.poll(async () => (await numbers()).length).toBe(5);

    // Back to the first page with a new sort; then from the highest price down.
    await broker.getByLabel(t.sort).selectOption('price');
    await expect.poll(async () => (await numbers())[0]).toBe('G01');
    await broker.getByRole('button', { name: shown(t.orderLabel, { order: t.ascending }) }).click();
    await expect.poll(async () => (await numbers())[0]).toBe('318');
    await broker
      .getByRole('button', { name: shown(t.orderLabel, { order: t.descending }) })
      .click();
    await broker.getByLabel(t.sort).selectOption('size');
    await expect.poll(async () => (await numbers())[0]).toBe('M01');
    await broker.getByLabel(t.sort).selectOption('floor');

    // FR-UNT-03: by status; a unit on request shows no price, recorded or not.
    for (const [status, unitNumber] of [
      ['reserved', 'R01'],
      ['sold', 'S01'],
      ['on_request', 'Q01'],
    ] as const) {
      await broker.getByLabel(t.status, { exact: true }).selectOption(status);
      await expect.poll(numbers).toEqual([unitNumber]);
    }
    await expect(broker.locator('tbody tr')).toContainText(t.onRequest);
    await broker.locator('tbody tr button').click();
    const card = broker.getByRole('article');
    await expect(card.getByRole('heading')).toBeFocused();
    await expect(card.locator('.reih-unit-price')).toHaveText(t.onRequest);
    await expect(card.locator('[data-fact="pricePerArea"]')).toHaveCount(0);
    expect(await broker.content()).not.toMatch(/7,?777,?777/);
    expect(answers.filter((text) => text.includes('7777777'))).toEqual([]);

    // The layouts in their own order, and every status: on request comes last by price.
    await broker.getByLabel(t.status, { exact: true }).selectOption('all');
    await broker.getByLabel(t.sort).selectOption('price');
    await expect.poll(async () => (await numbers())[0]).toBe('R01');
    await broker.getByRole('button', { name: messages.en.table.next }).click();
    await expect.poll(async () => (await numbers()).at(-1)).toBe('Q01');
    await broker.getByLabel(t.sort).selectOption('layout');
    await expect.poll(async () => (await numbers()).length).toBe(20);
    await broker.getByRole('button', { name: messages.en.table.next }).click();
    await expect.poll(async () => (await numbers()).slice(-2).sort()).toEqual(['Q01', 'S01']);

    // SRS 3.1: a language switch keeps the list and its open unit.
    await switchToArabic(broker);
    const ar = messages.ar.project.units;
    await expect(broker.getByLabel(ar.sort)).toHaveValue('layout');
    await expect(broker.getByLabel(ar.status, { exact: true })).toHaveValue('all');
    await expect.poll(async () => (await numbers()).slice(-2).sort()).toEqual(['Q01', 'S01']);
    await expect(broker.getByRole('article')).toContainText(shown(ar.unit, { number: 'Q01' }));

    // FR-UNT-04: Contact goes to the seller beside the list. Back to map finds the open project.
    await broker.getByRole('article').getByRole('button', { name: ar.contact }).click();
    await expect(
      broker.getByRole('group', { name: messages.ar.project.seller.label }),
    ).toBeFocused();
    await expectNoNumbers();
    await broker.getByRole('link', { name: ar.back }).click();
    await expect(panel().getByRole('heading', { name: names.ar })).toBeVisible();
    await prefer({ language: 'en' });
  });

  test('FR-PRJ-09 BR-06 an upcoming project is Preliminary on the card, the units list and the unit card', async () => {
    const launch = shown(messages.en.project.launch, { date: dayText('2027-09-01') });
    await openCard('en', upcomingId);
    await expect(panel().locator('.reih-card-head')).toContainText(messages.en.explore.preliminary);
    await tab('en', 'units').click();
    await panel().locator('button.reih-group').click();
    await panel().locator('button.reih-unit-row').click();
    for (const text of [messages.en.explore.preliminary, launch]) {
      await expect(panel().getByRole('article')).toContainText(text);
    }
    await openUnits(upcomingId);
    for (const text of [messages.en.explore.preliminary, launch]) {
      await expect(broker.locator('.reih-page-title')).toContainText(text);
    }
    await broker.locator('tbody tr button').first().click();
    await expect(broker.getByRole('article')).toContainText(messages.en.explore.preliminary);
  });

  test('FR-LOC-03 a description with no Arabic text is shown in English on the Arabic card', async () => {
    await openCard('ar', upcomingId);
    await expect(panel().locator('.reih-card-description')).toContainText(onlyEnglish);
    // The saved language wins over the address (FR-ACC-06), also in the tests after this one.
    await prefer({ language: 'en' });
  });

  test('BR-08 the units list of a project that is not published, and an address that names none', async () => {
    for (const address of ['00000000-0000-4000-8000-000000000000', 'nothing']) {
      await broker.goto(`https://app.localhost/en/projects/${address}/units`);
      await expect(broker.locator('main').getByRole('alert')).toContainText(
        messages.en.project.gone,
      );
    }
  });

  // ---------------------------------------------------------------- values every user reads

  test('FR-PRJ-03 FR-ADM-06 BR-07 a project verified 20 days ago is stale; a new threshold applies at once', async () => {
    const t = messages.en.project;
    const badge = panel().locator('.reih-freshness');
    const values = { date: dayText(marketDay(20)), source };
    try {
      await setThreshold(14);
      await openCard();
      await expect(badge).toHaveText(shown(t.stale, values));
      await expect(badge).toHaveAttribute('data-tone', 'warning');
      await setThreshold(25);
      await broker.reload();
      await expect(badge).toHaveText(`✓ ${shown(t.verified, values)}`);
      await setThreshold(19);
      await broker.reload();
      await expect(badge).toHaveText(shown(t.stale, values));
    } finally {
      await setThreshold(threshold);
    }
  });

  test('FR-ADM-05 FR-LOC-01 BR-03 a new rate applies at once, in the panel, the units and the unit card', async () => {
    const usedRate = (value: string) =>
      shown(messages.en.project.price.rate, { rate: value, date: dayText(marketDay()) });
    const restoreRiyal = await enableCurrency(admin, 'SAR');
    try {
      await addRate('2');
      await prefer({ currency: 'SAR' });
      await openCard();
      const range = panel().locator('[data-fact="priceRange"] dd');
      await expect(range).toContainText('SAR 600,000 – 1,000,009');
      await expect(range.locator('.reih-price-syp')).toContainText('SYP 1,200,000 – 2,000,018');
      await expect(range).toContainText(usedRate('2'));

      // Lists: the rate once above the rows, both prices in every row.
      await tab('en', 'units').click();
      await expect(panel().locator('.reih-list-rate')).toContainText(usedRate('2'));
      await panel().locator('button.reih-group').first().click();
      const row = panel().locator('button.reih-unit-row').filter({ hasText: '0101' });
      await expect(row).toContainText('SAR 800,000');
      await expect(row).toContainText('SYP 1,600,000');
      await expect(row).not.toContainText('rate');
      await row.click();
      await expect(panel().locator('.reih-unit-price')).toContainText('SAR 800,000');
      await expect(panel().locator('.reih-unit-price')).toContainText(
        `SYP 1,600,000 · ${usedRate('2')}`,
      );
      await openUnits();
      await expect(broker.locator('.reih-list-rate')).toContainText(usedRate('2'));
      const converted = await broker.locator('tbody tr').allTextContents();
      for (const text of converted) expect(text).toMatch(/SAR [\d,.]+.*SYP [\d,.]+/);

      await addRate('4');
      await openCard();
      await expect(range).toContainText('SAR 300,000 – 500,004.50');
      await expect(range).toContainText(usedRate('4'));
    } finally {
      await addRate(rate.sypPerUnit);
      await prefer({ currency: 'SYP' });
      await restoreRiyal();
    }
    expect((await latestRate())?.sypPerUnit).toBe(rate.sypPerUnit);
  });

  test('FR-LOC-02 BR-04 areas are in m², in the unit card and the list', async () => {
    await openUnits();
    const row = broker.locator('tbody tr').filter({ hasText: '0101' });
    await expect(row).toContainText('100 m²');
    await row.getByRole('button').click();
    await expect(broker.locator('article [data-fact="size"] dd')).toHaveText('100 m²');
    await expect(broker.locator('article [data-fact="pricePerArea"] dt')).toHaveText(
      'Price per m²',
    );
  });

  // ---------------------------------------------------------------- refused reveals

  test('FR-CNT-01 BR-10 a contact deactivated meanwhile is refused, with no number and no button', async () => {
    await openCard();
    await tab('en', 'seller').click();
    const button = revealButton(second.fullName);
    await expect(button).toBeVisible();
    const active = async (isActive: boolean) =>
      expect(
        (await apiCall(operator, 'patch', `/content/sales-contacts/${contactIds[1]}`, { isActive }))
          .status,
      ).toBe(200);
    await active(false);
    try {
      await button.click();
      const alert = contactCard(second.fullName).getByRole('alert');
      await expect(alert).toHaveText(messages.en.errors.CONTACT_NOT_AVAILABLE);
      await expect(alert).toBeFocused();
      await expect(button).toHaveCount(0);
      // The other contact can still be revealed.
      await expect(revealButton(first.fullName)).toBeVisible();
      await expectNoNumbers();
    } finally {
      await active(true);
    }
  });

  test('BR-10 a suspended agency is refused for every contact; a failed connection can be tried again', async () => {
    await openCard();
    await tab('en', 'seller').click();
    // A real suspension ends the session at once, so this answer is written here; the API's own
    // test covers the real one.
    const url = '**/api/v1/contacts/*/reveal';
    await broker.route(url, (route) => route.abort('connectionreset'));
    await revealButton(first.fullName).click();
    const alert = contactCard(first.fullName).getByRole('alert');
    await expect(alert).toHaveText(messages.en.clientErrors.NETWORK_ERROR);
    await expect(revealButton(first.fullName)).toBeFocused();
    await broker.unroute(url);
    await broker.route(url, (route) =>
      route.fulfill({
        status: 403,
        json: { error: { code: 'AGENCY_SUSPENDED', message: 'x', details: {} } },
      }),
    );
    await revealButton(first.fullName).click();
    await expect(alert).toHaveText(messages.en.errors.AGENCY_SUSPENDED);
    await expect(revealButton(first.fullName)).toHaveCount(0);
    await expect(revealButton(second.fullName)).toHaveCount(0);
    await broker.unroute(url);
  });

  test('NFR-08 the 21st reveal in 15 minutes is refused with the time left; the button stays', async ({
    browser,
  }) => {
    const other = await activateAndLogIn(browser, inviteAgencyAdmin('en').email);
    try {
      await useLocalMapStyle(other);
      await openCard('en', id, other);
      await tab('en', 'seller', other).click();
      for (let attempt = 0; attempt < 20; attempt += 1) {
        const answer = await apiCall(
          other,
          'post',
          '/contacts/00000000-0000-4000-8000-000000000000/reveal',
          { projectId: id },
        );
        expect(answer.status).toBe(403);
      }
      await revealButton(first.fullName, other).click();
      await expect(contactCard(first.fullName, other).getByRole('alert')).toHaveText(
        /^Too many attempts\. Please try again in \d+ minutes\.$/,
      );
      await expect(revealButton(first.fullName, other)).toBeVisible();
      await expectNoNumbers(other);
    } finally {
      await other.context().close();
    }
  });

  // ---------------------------------------------------------------- signed files

  test('FR-PRJ-06 NFR-12 a file link older than four minutes is replaced before it is used', async () => {
    const t = messages.en.project;
    await openCard();
    await tab('en', 'documents').click();
    const file = panel()
      .locator('.reih-documents li')
      .filter({ hasText: `Master ${stamp}` });
    const cards: string[] = [];
    broker.on('request', (request) => {
      if (request.url().includes(`/projects/${id}?`)) cards.push(request.url());
    });
    const later = (minutes: number) =>
      broker.evaluate((by) => {
        const now = Date.now.bind(Date);
        Date.now = () => now() + by * 60_000;
      }, minutes);

    // Young: no new card. Old: the card again, then the file.
    let downloading = broker.waitForEvent('download');
    await file.getByRole('button', { name: t.documents.download }).click();
    await downloading;
    expect(cards).toHaveLength(0);
    await later(5);
    downloading = broker.waitForEvent('download');
    await file.getByRole('button', { name: t.documents.download }).click();
    await downloading;
    expect(cards).toHaveLength(1);

    // The card does not arrive: the tab that was opened closes, and the row says so.
    await later(5);
    const cardUrl = `**/api/v1/projects/${id}?*`;
    await broker.route(cardUrl, (route) => route.abort('connectionreset'));
    await file.getByRole('button', { name: t.documents.view }).click();
    await expect(file.getByRole('alert')).toHaveText(t.fileFailed);
    await expect.poll(() => broker.context().pages().length).toBe(1);
    await broker.unroute(cardUrl);
    await expect(panel().locator('.reih-documents li')).toHaveCount(film ? 4 : 3);
  });

  test('FR-PRJ-06 NFR-12 a video plays, goes on from the same second when its link fails, and has Retry', async () => {
    test.skip(film === null, 'this browser cannot record an MP4, so there is no film of our own');
    const t = messages.en.project.documents;
    await openCard();
    await tab('en', 'documents').click();
    const play = panel().getByRole('button', { name: `${t.play} Film ${stamp}` });
    await play.click();
    const dialog = broker.getByRole('dialog', { name: `Film ${stamp}` });
    const video = dialog.locator('video');
    const at = () => video.evaluate((element) => (element as HTMLVideoElement).currentTime);
    await expect.poll(at).toBeGreaterThan(1.5);

    // The link stops working while it plays: the element reports an error, as the browser does.
    const reached = await at();
    const firstUrl = await video.getAttribute('src');
    await video.evaluate((element) => element.dispatchEvent(new Event('error')));
    await expect.poll(at).toBeGreaterThan(reached);
    expect(firstUrl).toContain('/api/v1/files/');

    // Esc closes the video only, and the focus goes back to Play.
    await broker.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(panel()).toBeVisible();
    await expect(play).toBeFocused();

    // Two failures in a row ask the user.
    const files = '**/api/v1/files/**';
    let failures = 2;
    await broker.route(files, (route) =>
      failures-- > 0 ? route.fulfill({ status: 403, body: '' }) : route.continue(),
    );
    await play.click();
    await expect(dialog.getByRole('alert')).toContainText(t.videoFailed);
    await dialog.getByRole('button', { name: t.retry }).click();
    await expect.poll(at).toBeGreaterThan(0.3);
    await broker.unroute(files);
    await broker.keyboard.press('Escape');
  });

  test('NFR-12 the units and a unit card that fail say so, and Retry brings them back', async () => {
    const t = messages.en;
    const list = `**/api/v1/projects/${id}/units?*`;
    const one = `**/api/v1/projects/${id}/units/*?*`;
    const fail = (url: string) => broker.route(url, (route) => route.abort('connectionreset'));
    await openCard();
    await tab('en', 'units').click();
    await fail(list);
    await panel().locator('button.reih-group').first().click();
    await expect(panel().getByRole('alert')).toContainText(t.clientErrors.NETWORK_ERROR);
    await broker.unroute(list);
    await panel().getByRole('button', { name: t.state.retry }).click();
    await fail(one);
    await panel().locator('button.reih-unit-row').first().click();
    await expect(panel().getByRole('article').getByRole('alert')).toContainText(
      t.clientErrors.NETWORK_ERROR,
    );
    await broker.unroute(one);
    await panel().getByRole('article').getByRole('button', { name: t.state.retry }).click();
    await expect(panel().locator('.reih-unit-price')).toBeVisible();

    await fail(list);
    await broker.goto(`https://app.localhost/en/projects/${id}/units`);
    const section = broker.getByRole('region', { name: t.project.units.fullList });
    await expect(section.getByRole('alert')).toContainText(t.clientErrors.NETWORK_ERROR);
    await broker.unroute(list);
    await section.getByRole('button', { name: t.state.retry }).click();
    await expect(broker.locator('tbody tr').first()).toBeVisible();
    // Nothing with this status is an empty list, not an error.
    await openUnits(upcomingId);
    await broker.getByLabel(t.project.units.status, { exact: true }).selectOption('sold');
    await expect(section.getByRole('status')).toHaveText(t.project.units.noMatch);
  });

  // ---------------------------------------------------------------- search, keyboard, phone

  test('FR-FLT-01 a project picked in search opens its card', async () => {
    const t = messages.en.explore;
    await openMapAt(broker, { lng: 36.29, lat: 33.51, zoom: 11 });
    const box = broker.getByRole('combobox', { name: t.search.label });
    await box.fill(names.en);
    await broker.getByRole('option', { name: new RegExp(names.en) }).click();
    await expect(panel().getByRole('heading', { name: names.en })).toBeVisible();
    await expect(panel().locator('[data-fact="stage"]')).toBeVisible();
    await expect
      .poll(async () => Math.abs((await savedMap(broker)).view!.lng - spot.lng))
      .toBeLessThan(0.02);
    expect(Math.abs((await savedMap(broker)).view!.lat - spot.lat)).toBeLessThan(0.02);
  });

  for (const lang of LANGS) {
    test(`NFR-14 the tabs with the arrow keys in the reading direction, and a reveal, by keyboard (${lang})`, async () => {
      await openCard(lang);
      const forward = lang === 'ar' ? 'ArrowLeft' : 'ArrowRight';
      const back = lang === 'ar' ? 'ArrowRight' : 'ArrowLeft';
      await tab(lang, 'information').focus();
      for (const key of ['units', 'amenities', 'plans', 'documents', 'seller'] as const) {
        await broker.keyboard.press(forward);
        await expect(tab(lang, key)).toBeFocused();
        await expect(tab(lang, key)).toHaveAttribute('aria-selected', 'true');
      }
      await broker.keyboard.press(back);
      await expect(tab(lang, 'documents')).toBeFocused();
      await broker.keyboard.press('Home');
      await expect(tab(lang, 'information')).toBeFocused();
      await broker.keyboard.press('End');
      await broker.keyboard.press('Tab');
      await broker.keyboard.press('Tab');
      await expect(revealButton(first.fullName, broker, lang)).toBeFocused();
      await broker.keyboard.press('Enter');
      await expect(contactCard(first.fullName).locator('.reih-phone')).toBeFocused();
      await broker.keyboard.press('Escape');
      await expect(panel()).toBeHidden();
      await expect(pin(id)).toBeFocused();
    });
  }

  test('NFR-07 on a phone and a tablet: the tabs and the units list fit, and a unit opens over the list', async () => {
    const t = messages.en.project;
    const pageWidth = () => broker.evaluate(() => document.documentElement.scrollWidth);
    try {
      await broker.setViewportSize({ width: 375, height: 812 });
      await openMapAt(broker, { ...spot, zoom: 13 });
      await pin(id).click();
      await panel().getByRole('button', { name: t.open }).click();
      const full = broker.getByRole('dialog', { name: names.en });
      for (const key of ['units', 'amenities', 'plans', 'documents', 'seller'] as const) {
        await full
          .getByRole('tab', { name: new RegExp(`^${shown(t.tabs[key], { count: '' }).trim()}`) })
          .click();
        const extra = await full
          .locator('.reih-card-scroll')
          .evaluate((element) => element.scrollWidth - element.clientWidth);
        expect(extra, key).toBe(0);
      }
      await full.getByRole('link', { name: t.units.fullList, exact: true }).click();
      await expect(broker.locator('tbody tr')).toHaveCount(20);
      expect(await pageWidth()).toBe(375);
      const table = broker.locator('.reih-table-wrap');
      expect(await table.evaluate((e) => e.scrollWidth - e.clientWidth)).toBe(0);

      const row = broker.locator('tbody tr').filter({ hasText: '0101' }).getByRole('button');
      await row.click();
      const sheet = broker.getByRole('dialog', { name: t.units.cardTitle });
      await expect(sheet.locator('.reih-unit-price')).toBeVisible();
      await broker.keyboard.press('Escape');
      await expect(sheet).toBeHidden();
      await expect(row).toBeFocused();
      await row.click();
      await sheet.getByRole('button', { name: t.units.contact }).click();
      await expect(sheet).toBeHidden();
      await expect(broker.getByRole('group', { name: t.seller.label })).toBeFocused();

      await broker.setViewportSize({ width: 768, height: 1024 });
      await openUnits();
      expect(await pageWidth()).toBe(768);
      await openCard();
      expect(await pageWidth()).toBe(768);
    } finally {
      await broker.setViewportSize({ width: 1280, height: 720 });
    }
  });
});
