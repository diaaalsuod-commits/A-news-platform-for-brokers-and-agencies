import { expect, type Page, test } from '@playwright/test';
import { messages } from '@reih/i18n';
import { openMapAt, publishProject, savedMap, unpublishProject, uaeDay } from './project-fixture';
import {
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
const LONG_EN = 'A tower on a quiet promenade, drawn for this test. '.repeat(12).trim();
const LONG_AR = 'برج على ممشى هادئ، كُتب وصفه لهذا الاختبار. '.repeat(12).trim();

/**
 * P6.3, the project card over the map (FR-PRJ-01 to FR-PRJ-09), on its own published projects, made
 * through the API by a Data Operator. They are unpublished again at the end. The tests run in order.
 */
test.describe.serial('project card', () => {
  let operator: Page;
  let admin: Page;
  let broker: Page;
  const stamp = `${Date.now()}`;
  // The Empty Quarter, inside the UAE: no demo project is near.
  const spot = {
    lng: Number((53.3 + Math.random() * 1.4).toFixed(4)),
    lat: Number((22.95 + Math.random() * 0.9).toFixed(4)),
  };
  const names = {
    en: `E2E Card ${stamp}`,
    ar: `بطاقة ${stamp}`,
    upcoming: `E2E Card Upcoming ${stamp}`,
  };
  const developer = { nameAr: `مطوّر ${stamp}`, nameEn: `E2E Card Developer ${stamp}` };
  const community = { nameAr: `مجتمع ${stamp}`, nameEn: `E2E Card Community ${stamp}` };
  const source = `E2E price list ${stamp}`;
  let mainId: string | undefined;
  let upcomingId: string | undefined;

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(240_000);
    ({ operator, admin } = await createDataOperator(browser));
    broker = await activateAndLogIn(browser, inviteAgencyAdmin('en').email);
    await useLocalMapStyle(broker);
    ({ id: mainId } = await publishProject(operator, broker, {
      nameAr: names.ar,
      nameEn: names.en,
      descriptionEn: LONG_EN,
      descriptionAr: LONG_AR,
      developer,
      community,
      location: spot,
      images: 3,
      serviceChargeSypPerSqm: '193.75',
      leaseTermYears: 99,
      verified: { date: uaeDay(), source },
      units: [
        { unitNumber: '0101', bedrooms: 1, internalAreaSqm: '100', priceSyp: '1450000' },
        { unitNumber: '0202', bedrooms: 2, internalAreaSqm: '200', priceSyp: '3200000.50' },
        // FR-PRJ-02: not available, so in no range and no count.
        {
          unitNumber: '0303',
          bedrooms: 2,
          internalAreaSqm: '50',
          priceSyp: '9000000',
          status: 'sold',
        },
      ],
    }));
    ({ id: upcomingId } = await publishProject(operator, broker, {
      nameAr: names.upcoming,
      nameEn: names.upcoming,
      developer: { nameAr: `مطوّر آخر ${stamp}`, nameEn: `E2E Card Other ${stamp}` },
      community: { nameAr: `مجتمع آخر ${stamp}`, nameEn: `E2E Card Other Place ${stamp}` },
      location: { lng: spot.lng + 0.03, lat: spot.lat },
      stage: 'upcoming',
      expectedLaunchDate: '2027-09-01',
      verified: { date: uaeDay(30), source },
    }));
  });

  test.afterAll(async () => {
    await unpublishProject(operator, mainId);
    await unpublishProject(operator, upcomingId);
    await Promise.all([
      operator?.context().close(),
      admin?.context().close(),
      broker?.context().close(),
    ]);
  });

  const pin = (id: string | undefined, page: Page = broker) =>
    page.locator(`.reih-pin[data-project-id="${id}"]`);
  const panel = (page: Page = broker) => page.getByRole('complementary');
  const fact = (key: string) => panel().locator(`[data-fact="${key}"] dd`);
  const prefer = async (body: object) =>
    expect((await apiCall(broker, 'patch', '/me/preferences', body)).status).toBe(200);

  for (const lang of LANGS) {
    test(`FR-PRJ-01 FR-PRJ-02 FR-PRJ-03 FR-LOC-03 the header and the Information tab (${lang})`, async () => {
      const missing = watchMissingMessages(broker);
      const t = messages[lang].project;
      const content = messages[lang].content.projects;
      const name = lang === 'ar' ? 'nameAr' : 'nameEn';
      const syp = (amount: string) => (lang === 'ar' ? `${amount} ل.س` : `SYP ${amount}`);
      await openMapAt(broker, { ...spot, zoom: 13 }, lang);
      const before = (await savedMap(broker)).view;
      await pin(mainId).click();

      // FR-PRJ-01: the name has the focus; developer, community and the short description.
      await expect(panel().getByRole('heading', { name: names[lang] })).toBeFocused();
      await expect(panel()).toContainText(`${developer[name]} · ${community[name]}`);
      const description = panel().locator('.reih-card-description p');
      const clipped = () => description.evaluate((p) => p.scrollHeight > p.clientHeight + 1);
      expect(await clipped()).toBe(true);
      await panel().getByRole('button', { name: t.showMore }).click();
      expect(await clipped()).toBe(false);
      await panel().getByRole('button', { name: t.showLess }).click();
      expect(await clipped()).toBe(true);

      // The gallery: a licensed image with its title, Next and Previous, both going round.
      const gallery = panel().getByRole('group', { name: t.gallery.label });
      const image = gallery.getByRole('img');
      const position = gallery.locator('.reih-gallery-count');
      await expect(image).toHaveAttribute('alt', `Picture 1 of ${names.en}`);
      await expect
        .poll(() => image.evaluate((element) => (element as HTMLImageElement).naturalWidth))
        .toBe(1200);
      await gallery.getByRole('button', { name: t.gallery.next }).click();
      await expect(image).toHaveAttribute('alt', `Picture 2 of ${names.en}`);
      await expect(position).toContainText('2 / 3');
      for (const alt of [1, 3]) {
        await gallery.getByRole('button', { name: t.gallery.previous }).click();
        await expect(image).toHaveAttribute('alt', `Picture ${alt} of ${names.en}`);
      }

      // FR-PRJ-03, BR-07: the day and the source of the last verification.
      await expect(panel().locator('.reih-freshness')).toHaveText(
        `✓ ${shown(t.verified, { date: uaeDay(), source })}`,
      );

      // FR-PRJ-02: the available units only (the sold one is in no range and no count).
      await expect(fact('developer')).toHaveText(developer[name]);
      await expect(fact('community')).toHaveText(community[name]);
      await expect(fact('stage')).toHaveText(content.stage.under_construction);
      await expect(fact('expectedHandover')).toHaveText('Q4 2027');
      await expect(fact('ownership')).toContainText(content.ownership.leasehold);
      await expect(fact('ownership')).toContainText('99');
      await expect(fact('priceRange')).toHaveText(syp('1,450,000 – 3,200,001'));
      await expect(fact('pricePerArea')).toHaveText(syp('14,500 – 16,000'));
      await expect(fact('availableUnits')).toHaveText(
        shown(t.info.availableOf, { available: 2, total: 3 }),
      );
      // BR-03: SYP in whole pounds, rounded half up (193.75 per m² → 194).
      await expect(fact('serviceCharge')).toHaveText(syp('194'));
      // NFR-06, change of 2026-12-05: numbers inside Arabic text are isolated, left to right.
      await expect(fact('priceRange').locator('bdi[dir="ltr"]')).toHaveText([
        '1,450,000',
        '3,200,001',
      ]);

      // FR-PRJ-01: closing returns to the same map view, with the focus on the pin.
      await panel().getByRole('button', { name: messages[lang].explore.panel.close }).click();
      await expect(panel()).toBeHidden();
      await expect(pin(mainId)).toBeFocused();
      expect((await savedMap(broker)).view).toEqual(before);
      expect(missing).toEqual([]);
    });
  }

  test('FR-LOC-01 FR-LOC-02 BR-03 USD and ft²: the SYP price beside each converted one, with the rate and its date', async () => {
    try {
      await prefer({ currency: 'USD', areaUnit: 'sqft' });
      await openMapAt(broker, { ...spot, zoom: 13 });
      const answer = broker.waitForResponse((r) => r.url().includes(`/projects/${mainId}?`));
      await pin(mainId).click();
      const card = (await (await answer).json()) as {
        rate: { sypPerUnit: string; effectiveDate: string };
        information: {
          priceRange: { min: { converted: { amount: string } } };
          serviceCharge: { syp: string };
        };
      };
      const rate = shown(messages.en.project.price.rate, {
        rate: card.rate.sypPerUnit.replace(/\.?0+$/, ''),
        date: card.rate.effectiveDate,
      });
      for (const key of ['priceRange', 'pricePerArea', 'serviceCharge']) {
        await expect(fact(key)).toContainText('USD ');
        await expect(fact(key).locator('.reih-price-syp')).toContainText('SYP ');
        await expect(fact(key).locator('.reih-price-syp')).toContainText(rate);
      }
      const usd = Number(card.information.priceRange.min.converted.amount);
      expect(Math.abs(usd * Number(card.rate.sypPerUnit) - 1_450_000)).toBeLessThan(1);
      await expect(fact('priceRange')).toContainText('SYP 1,450,000 – 3,200,001');
      // BR-04: 193.75 per m² ÷ 10.7639 = 18.00 per ft².
      await expect(fact('serviceCharge').locator('.reih-price-syp')).toContainText('SYP 18 ·');
      await expect(panel()).toContainText('Price per ft²');
    } finally {
      await prefer({ currency: 'SYP', areaUnit: 'sqm' });
    }
  });

  test('FR-PRJ-03 FR-PRJ-09 BR-06 BR-07 an upcoming project verified 30 days ago: Preliminary, its launch date and Stale data', async () => {
    const t = messages.en.project;
    await openMapAt(broker, { ...spot, zoom: 13 });
    await pin(upcomingId).click();
    await expect(panel()).toContainText(messages.en.explore.preliminary);
    await expect(panel()).toContainText(shown(t.launch, { date: '2027-09-01' }));
    const badge = panel().locator('.reih-freshness');
    await expect(badge).toHaveText(shown(t.stale, { date: uaeDay(30), source }));
    await expect(badge).toHaveAttribute('data-tone', 'warning');
    await expect(fact('priceRange')).toHaveText(messages.en.explore.panel.noPrice);
    await broker.keyboard.press('Escape');
    await expect(pin(upcomingId)).toBeFocused();
  });

  test('SRS 3.1 a language switch keeps the open project and its tab', async () => {
    await openMapAt(broker, { ...spot, zoom: 13 });
    await pin(mainId).click();
    await panel().getByRole('tab', { name: messages.en.project.tabs.seller }).click();
    await switchToArabic(broker);
    await expect(panel().getByRole('heading', { name: names.ar })).toBeVisible();
    await expect(
      panel().getByRole('tab', { name: messages.ar.project.tabs.seller }),
    ).toHaveAttribute('aria-selected', 'true');
  });

  test('NFR-12 a card or an image that fails says so, and Retry brings it back', async () => {
    const t = messages.en.project;
    await openMapAt(broker, { ...spot, zoom: 13 });
    const cardUrl = `**/api/v1/projects/${mainId}?*`;
    await broker.route(cardUrl, (route) => route.abort('connectionreset'));
    await pin(mainId).click();
    const alert = panel().getByRole('alert');
    await expect(alert).toContainText(messages.en.clientErrors.NETWORK_ERROR);
    await broker.unroute(cardUrl);
    await alert.getByRole('button', { name: messages.en.state.retry }).click();
    await expect(fact('stage')).toBeVisible();
    // The Retry button is gone; the focus stayed in the card, so Esc still closes it.
    await broker.keyboard.press('Escape');
    await expect(panel()).toBeHidden();

    // One failed link is replaced by itself; a second failure asks the user.
    const files = '**/api/v1/files/**';
    let failures = 1;
    await broker.route(files, (route) =>
      failures-- > 0 ? route.fulfill({ status: 403, body: '' }) : route.continue(),
    );
    const gallery = panel().getByRole('group', { name: t.gallery.label });
    const loaded = () =>
      gallery
        .getByRole('img')
        .evaluate((element) => (element as HTMLImageElement).naturalWidth)
        .catch(() => 0);
    await broker.reload();
    await expect(broker.locator('.reih-explore-map')).toHaveAttribute('aria-busy', 'false');
    await pin(mainId).click();
    await expect.poll(loaded).toBe(1200);
    failures = 2;
    await gallery.getByRole('button', { name: t.gallery.next }).click();
    await expect(gallery.getByRole('alert')).toContainText(t.gallery.failed);
    await gallery.getByRole('button', { name: t.gallery.retry }).click();
    await expect.poll(loaded).toBe(1200);
    await broker.unroute(files);

    // BR-08: unpublished while the map still shows its pin.
    await broker.keyboard.press('Escape');
    const gone = upcomingId;
    upcomingId = undefined;
    await unpublishProject(operator, gone);
    await pin(gone).click();
    await expect(panel().getByRole('alert')).toContainText(t.gone);
  });

  test('NFR-07 FR-PRJ-01 on a phone: the bottom card, then the whole card full screen; ✕ goes back to the map', async () => {
    const t = messages.en.project;
    await broker.setViewportSize({ width: 375, height: 812 });
    try {
      await openMapAt(broker, { ...spot, zoom: 13 });
      const before = (await savedMap(broker)).view;
      await pin(mainId).click();
      await expect(panel()).toContainText(
        shown(messages.en.explore.panel.from, { price: '1.45M' }),
      );
      await panel().getByRole('button', { name: t.open }).click();
      const full = broker.getByRole('dialog', { name: names.en });
      await expect(full.getByRole('heading', { name: names.en })).toBeFocused();
      const box = (await full.boundingBox())!;
      expect([box.x, box.y, box.width, box.height]).toEqual([0, 0, 375, 812]);
      await expect(full.locator('[data-fact="stage"]')).toBeVisible();
      // No sideways scrolling, of the page or of the card.
      expect(await broker.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
      const scroll = full.locator('.reih-card-scroll');
      expect(await scroll.evaluate((e) => e.scrollWidth - e.clientWidth)).toBe(0);
      await full.getByRole('button', { name: messages.en.explore.panel.close }).click();
      await expect(full).toBeHidden();
      await expect(panel()).toBeHidden();
      await expect(pin(mainId)).toBeFocused();
      expect((await savedMap(broker)).view).toEqual(before);
    } finally {
      await broker.setViewportSize({ width: 1280, height: 720 });
    }
  });
});
