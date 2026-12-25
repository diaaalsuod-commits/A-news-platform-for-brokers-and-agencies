import { expect, type Locator, type Page, test } from '@playwright/test';
import { messages } from '@reih/i18n';
import { assertFakeAssistant } from '../assistant-server';
import { retireCreated, runAll } from './e2e-content';
import { enableCurrency, marketDay, openMapAt, publishProject, savedMap } from './project-fixture';
import {
  activateAndLogIn,
  apiCall,
  createDataOperator,
  dayText,
  inviteAgencyAdmin,
  shown,
  switchToArabic,
  useLocalMapStyle,
  watchMissingMessages,
} from './support';

const LANGS = ['ar', 'en'] as const;
type Lang = (typeof LANGS)[number];
const MESSAGES_URL = '**/api/v1/assistant/messages';
/** The marks that only give a text its direction. */
const plain = (text: string | null) => (text ?? '').replace(/[\u2066-\u2069]/g, '');

/**
 * AI-4, UC-02.10: the panel of the assistant with the fake language model, whose sentences are in
 * recorded-answers.policy.ts. The units are this spec's own, in two districts of the desert 3 km apart.
 */
test.describe.serial('the assistant (FR-AIA)', () => {
  let operator: Page;
  let admin: Page;
  let broker: Page;
  /** One user may send 30 messages an hour, and this spec sends more: a user for each language, and one more. */
  const brokers = {} as Record<Lang | 'last', Page>;
  let restoreEuro: () => Promise<void>;
  const stamp = `${Date.now()}`;
  const spot = {
    lng: Number((37.6 + Math.random() * 1.4).toFixed(4)),
    lat: Number((33.6 + Math.random() * 0.9).toFixed(4)),
  };
  const north = { nameAr: `حي السؤال الشمالي ${stamp}`, nameEn: `E2E Ask North ${stamp}` };
  const south = { nameAr: `حي السؤال الجنوبي ${stamp}`, nameEn: `E2E Ask South ${stamp}` };
  const tower = { nameAr: `برج السؤال ${stamp}`, nameEn: `E2E Ask Tower ${stamp}` };
  const court = { nameAr: `باحة السؤال ${stamp}`, nameEn: `E2E Ask Court ${stamp}` };
  let towerId = '';

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(240_000);
    assertFakeAssistant();
    ({ operator, admin } = await createDataOperator(browser));
    restoreEuro = await enableCurrency(admin, 'EUR');
    for (const user of [...LANGS, 'last'] as const) {
      brokers[user] = await activateAndLogIn(browser, inviteAgencyAdmin('en').email);
      await useLocalMapStyle(brokers[user]);
    }
    broker = brokers.last;
    const developer = { nameAr: `مطوّر السؤال ${stamp}`, nameEn: `E2E Ask Developer ${stamp}` };
    const made = await publishProject(operator, broker, {
      ...tower,
      developer,
      district: north,
      location: spot,
      contacts: [{ fullName: 'Rania Saleh', title: 'Sales manager', phone: '+963970000042' }],
      units: [
        { unitNumber: 'N1', bedrooms: 2, internalAreaSqm: '110', priceSyp: '20000000' },
        { unitNumber: 'N2', bedrooms: 3, internalAreaSqm: '150', priceSyp: '25400000' },
        {
          unitNumber: 'N3',
          bedrooms: 3,
          internalAreaSqm: '90',
          priceSyp: null,
          status: 'on_request',
        },
        {
          unitNumber: 'N4',
          bedrooms: 3,
          internalAreaSqm: '90',
          priceSyp: '9000000',
          status: 'sold',
        },
      ],
    });
    towerId = made.id;
    await publishProject(operator, broker, {
      ...court,
      developer: { id: made.developerId },
      district: south,
      location: { lng: spot.lng, lat: Number((spot.lat - 0.027).toFixed(4)) },
      stage: 'upcoming',
      expectedLaunchDate: '2027-09-01',
      verified: { date: marketDay(40), source: 'E2E: price list' },
      units: [{ unitNumber: 'S1', bedrooms: 1, internalAreaSqm: '70', priceSyp: '4000000' }],
    });
  });

  test.afterAll(async () => {
    await runAll(
      () => restoreEuro?.(),
      () => retireCreated(operator),
      () => operator?.context().close(),
      () => admin?.context().close(),
      ...[...new Set(Object.values(brokers))].map((page) => () => page.context().close()),
    );
  });

  const copy = (lang: Lang) => messages[lang].assistantPanel;
  const nameIn = (lang: Lang, names: { nameAr: string; nameEn: string }) =>
    lang === 'ar' ? names.nameAr : names.nameEn;
  const under = (lang: Lang, place: { nameAr: string; nameEn: string }, millions: number) =>
    lang === 'ar'
      ? `شقة في ${place.nameAr} بأقل من ${millions} مليون`
      : `Apartment in ${place.nameEn} under ${millions} million`;
  const syp = (lang: Lang, amount: string) => (lang === 'ar' ? `${amount} ل.س` : `SYP ${amount}`);

  const opener = (lang: Lang) =>
    broker.getByRole('button', { name: copy(lang).title, exact: true });
  const panel = (lang: Lang): Locator =>
    broker
      .getByRole('complementary', { name: copy(lang).title })
      .or(broker.getByRole('dialog', { name: copy(lang).title }));
  const input = (lang: Lang) => panel(lang).getByRole('textbox', { name: copy(lang).inputLabel });
  const cards = (lang: Lang) => panel(lang).locator('li[data-last] .reih-assistant-unit');
  const last = (lang: Lang) => panel(lang).locator('li[data-last]');
  const answer = (lang: Lang) => panel(lang).locator('li[data-last] .reih-assistant-text');
  const ask = async (lang: Lang, question: string) => {
    await input(lang).fill(question);
    await input(lang).press('Enter');
    await expect(panel(lang).locator('li[data-last] .reih-assistant-question')).toContainText(
      question,
    );
    await expect(input(lang)).toHaveValue('');
  };
  /** The map near this spec's units, with an empty conversation. */
  const start = async (lang: Lang, currency = 'SYP') => {
    broker = brokers[lang];
    await broker.unroute(MESSAGES_URL);
    expect((await apiCall(broker, 'patch', '/me/preferences', { currency })).status).toBe(200);
    await openMapAt(broker, { ...spot, zoom: 13 }, lang);
    await opener(lang).click();
    await expect(panel(lang)).toBeVisible();
  };

  for (const lang of LANGS) {
    const t = copy(lang);

    test(`FR-AIA-01 the first time: notice, three examples, focus and Esc (${lang})`, async () => {
      const missing = watchMissingMessages(broker);
      await start(lang);
      await expect(input(lang)).toBeFocused();
      await expect(panel(lang)).toContainText(t.notice);
      const examples = panel(lang).locator('.reih-assistant-start button');
      await expect(examples).toHaveCount(3);
      await broker.keyboard.press('Escape');
      await expect(panel(lang)).toHaveCount(0);
      await expect(opener(lang)).toBeFocused();

      // An example is asked as it is written on its button.
      await broker.keyboard.press('Enter');
      const text = await examples.first().innerText();
      const asked = broker.waitForRequest(MESSAGES_URL);
      await examples.first().click();
      expect((await asked).postDataJSON()).toEqual({ message: text, currency: 'SYP' });
      expect(missing).toEqual([]);
    });

    test(`FR-AIA-01 BR-03 the available units as cards, and the map with them (${lang})`, async () => {
      const missing = watchMissingMessages(broker);
      await start(lang, 'EUR');
      await ask(lang, under(lang, north, 30));
      expect(plain(await answer(lang).textContent())).toContain(
        lang === 'ar' ? 'نعم، توجد وحدتان ضمن طلبك' : 'Yes, 2 units found for your request',
      );
      // Neither the sold unit nor the one on request.
      await expect(cards(lang)).toHaveCount(2);
      const first = cards(lang).first();
      await expect(first.getByRole('heading')).toHaveText(
        `${nameIn(lang, tower)} · ${nameIn(lang, north)}`,
      );
      await expect(first).toContainText('110');
      await expect(first.locator('.reih-assistant-price')).toContainText(syp(lang, '20,000,000'));
      await expect(first.locator('.reih-assistant-price')).toContainText('EUR');
      await expect(first).toContainText(shown(t.verified, { date: dayText(marketDay(), lang) }));
      await expect(first).not.toContainText(t.outside);
      await expect(first).not.toContainText(t.stale);
      // The typed question leaves the focus in the input.
      await expect(input(lang)).toBeFocused();

      const before = (await savedMap(broker)).view!;
      await panel(lang)
        .getByRole('button', { name: lang === 'ar' ? /^عرض على الخريطة/ : /^Show on map/ })
        .click();
      const region = broker.getByRole('region', { name: messages[lang].explore.region });
      await expect(region).toHaveAttribute('aria-busy', 'false');
      await expect(broker.locator(`.reih-pin[data-project-id="${towerId}"]`)).toBeVisible();
      await expect(broker.locator('.reih-pin')).toHaveCount(1);
      const tags = broker.getByRole('list', { name: messages[lang].explore.filters.applied });
      await expect(tags).toContainText(nameIn(lang, north));
      const after = (await savedMap(broker)).view!;
      expect(Math.abs(after.lat - before.lat)).toBeLessThan(0.01);
      expect(missing).toEqual([]);
    });

    test(`FR-AIA-02 a follow-up keeps the place and the price (${lang})`, async () => {
      await start(lang);
      await ask(lang, under(lang, north, 30));
      await expect(cards(lang)).toHaveCount(2);
      await ask(lang, lang === 'ar' ? 'وبثلاث غرف؟' : 'With three bedrooms?');
      await expect(cards(lang)).toHaveCount(1);
      await expect(cards(lang)).toContainText(syp(lang, '25,400,000'));
      // Both questions are still there.
      await expect(panel(lang).locator('.reih-assistant-question')).toHaveCount(2);
    });

    test(`FR-AIA-05 FR-CNT-01 a unit opens beside the panel, and Contact reveals nothing (${lang})`, async () => {
      await start(lang);
      await ask(lang, under(lang, north, 30));
      const project = broker.getByRole('complementary', { name: nameIn(lang, tower) });
      await cards(lang).first().getByRole('button', { name: t.openUnit }).click();
      await expect(project.getByRole('article')).toContainText('N1');
      await expect(panel(lang)).toBeVisible();

      const reveals: string[] = [];
      const note = (request: { url: () => string }) => {
        if (request.url().includes('/reveal')) reveals.push(request.url());
      };
      broker.on('request', note);
      await cards(lang).first().getByRole('button', { name: t.contact }).click();
      await expect(
        project.getByRole('tab', { name: messages[lang].project.tabs.seller }),
      ).toHaveAttribute('aria-selected', 'true');
      await expect(project).toContainText('Rania Saleh');
      await expect(project).not.toContainText('970');
      await expect(project.getByRole('heading', { name: nameIn(lang, tower) })).toBeFocused();
      broker.off('request', note);
      expect(reveals).toEqual([]);
    });

    test(`FR-AIA-03 alternatives are marked as outside the request (${lang})`, async () => {
      await start(lang);
      // Up to 20% dearer: 20 million for 17.
      await ask(lang, under(lang, north, 17));
      expect(plain(await answer(lang).textContent())).toMatch(
        lang === 'ar' ? /^لا يوجد ضمن طلبك/ : /^Nothing matches your request/,
      );
      await expect(cards(lang)).toHaveCount(1);
      await expect(cards(lang)).toContainText(t.outside);
      await expect(panel(lang).getByRole('list', { name: t.alternatives })).toBeVisible();

      // Then the nearest districts, at the price that was asked: stale and preliminary here.
      await ask(lang, under(lang, north, 5));
      await expect(cards(lang)).toHaveCount(1);
      await expect(cards(lang)).toContainText(nameIn(lang, south));
      for (const badge of [t.outside, t.stale, messages[lang].explore.preliminary]) {
        await expect(cards(lang)).toContainText(badge);
      }
      await panel(lang)
        .locator('li[data-last]')
        .getByRole('button', { name: lang === 'ar' ? /^عرض على الخريطة/ : /^Show on map/ })
        .click();
      await expect(broker.locator('.reih-pin')).toHaveCount(1);
    });

    test(`FR-AIA-05 a name that fits two places is asked about with buttons (${lang})`, async () => {
      await start(lang);
      const both = {
        nameAr: `حي السؤال ${stamp}`,
        nameEn: `E2E Ask ${stamp}`,
      };
      await ask(lang, under(lang, both, 30));
      const options = panel(lang).getByRole('group', { name: t.options });
      await expect(options.getByRole('button', { name: nameIn(lang, south) })).toBeVisible();
      await options.getByRole('button', { name: nameIn(lang, north) }).click();
      await expect(cards(lang)).toHaveCount(2);
      // The button that was pressed counts no more, and the answer has the focus.
      await expect(options.getByRole('button').first()).toBeDisabled();
      await expect(answer(lang)).toBeFocused();
    });

    test(`FR-AIA-04 FR-AIA-05 BR-17 a question about a project, and general chat with its label (${lang})`, async () => {
      await start(lang);
      const name = nameIn(lang, tower);
      await ask(
        lang,
        lang === 'ar' ? `متى تسليم مشروع ${name}؟` : `When is the handover of ${name}?`,
      );
      expect(plain(await answer(lang).textContent())).toContain(
        lang === 'ar' ? 'الربع 4 من 2027' : 'Q4 2027',
      );
      await panel(lang).getByRole('button', { name: t.openProject }).click();
      await expect(broker.getByRole('complementary', { name })).toBeVisible();

      await ask(lang, lang === 'ar' ? 'اكتب لي قصيدة عن الشام' : 'Write me a poem');
      expect(plain(await answer(lang).textContent())).toContain(
        lang === 'ar' ? 'يا شام يا وردة الصباح' : 'Damascus wakes with jasmine',
      );
      await expect(last(lang)).toContainText(t.general);
      await expect(cards(lang)).toHaveCount(0);

      // "Tell me more" is a chat too; a reply with a price is replaced, and is no general answer.
      await ask(lang, lang === 'ar' ? 'اشرح أكثر' : 'Tell me more');
      await expect(last(lang)).toContainText(t.general);
      if (lang === 'ar') {
        await ask(lang, 'اخترع سعرًا');
        await expect(last(lang)).not.toContainText('20 مليون');
        await expect(last(lang)).not.toContainText(t.general);
      }
    });

    test(`FR-AIA-01 a vague question about two places says how it was read (${lang})`, async () => {
      const missing = watchMissingMessages(broker);
      await start(lang);
      const [first, second] = [nameIn(lang, south), nameIn(lang, north)];
      await ask(
        lang,
        lang === 'ar'
          ? `هل هناك غرفة صغيرة في ${first} أو في ${second}؟`
          : `Is there a small room in ${first} or in ${second}?`,
      );
      await expect(cards(lang)).toHaveCount(1);
      await expect(cards(lang)).toContainText(first);
      const notes = last(lang).getByRole('list', { name: t.notes }).getByRole('listitem');
      await expect(notes).toHaveCount(3);
      await expect(notes.nth(1)).toContainText(lang === 'ar' ? 'صغيرة' : 'small');
      expect(plain(await notes.nth(2).textContent())).toBe(
        lang === 'ar'
          ? `${first}: وحدة واحدة، ${second}: لا توجد وحدات`
          : `${first}: 1 unit, ${second}: no units`,
      );
      expect(missing).toEqual([]);
    });

    test(`FR-AIA-04 a general question gets its figure from the database (${lang})`, async () => {
      const missing = watchMissingMessages(broker);
      await start(lang);
      const place = nameIn(lang, north);
      await ask(
        lang,
        lang === 'ar' ? `كم وحدة عندكم في ${place}؟` : `How many units do you have in ${place}?`,
      );
      expect(plain(await answer(lang).textContent())).toBe(
        lang === 'ar'
          ? `الوحدات المتاحة (${place}): وحدتان في مشروع واحد.`
          : `Available units (${place}): 2 units in 1 project.`,
      );
      expect(missing).toEqual([]);
    });

    test(`FR-AIA-07 without a language model: a greeting, and real units for a plain question (${lang})`, async () => {
      await start(lang);
      await ask(lang, lang === 'ar' ? 'مرحبا كيف حالك' : 'Hello, how are you?');
      await expect(answer(lang)).toContainText(lang === 'ar' ? 'أنا بخير' : 'I am fine');
      await expect(last(lang)).not.toContainText(t.general);
      await ask(lang, lang === 'ar' ? 'هل هناك شقه في دمشق' : 'Is there an apartment in Damascus?');
      await expect(cards(lang).first()).toBeVisible();
      await expect(last(lang)).toContainText(messages[lang].assistant.understood.basic);
    });

    test(`FR-AIA-07 no answer: the question stays, with Retry and the filters (${lang})`, async () => {
      await start(lang);
      const question = lang === 'ar' ? 'سؤال لا يعرفه المزوّد' : 'A question the model never saw';
      await input(lang).fill(question);
      await panel(lang).getByRole('button', { name: t.send }).click();
      const alert = panel(lang).getByRole('alert');
      await expect(alert).toContainText(
        lang === 'ar' ? 'المساعد غير متاح الآن' : 'The assistant is not available now',
      );
      await expect(input(lang)).toHaveValue(question);
      await alert.getByRole('button', { name: t.useFilters }).click();
      await expect(broker.locator('.reih-filterbar button:focus')).toHaveCount(1);

      // Retry sends what is in the input, corrected or not.
      await input(lang).fill(under(lang, north, 30));
      await alert.getByRole('button', { name: t.retry }).click();
      await expect(cards(lang)).toHaveCount(2);
      await expect(alert).toHaveCount(0);
      await expect(input(lang)).toHaveValue('');

      // No connection, then both limits.
      await broker.route(MESSAGES_URL, (route) => route.abort('internetdisconnected'));
      await input(lang).fill('x');
      await input(lang).press('Enter');
      await expect(alert).toContainText(messages[lang].clientErrors.NETWORK_ERROR);
      // Below the cards of the last answer, and still on the screen.
      await expect(alert.getByRole('button', { name: t.retry })).toBeInViewport({ ratio: 1 });
      for (const [headers, text] of [
        [{ 'retry-after': '1200' }, shown(t.hourLimit, { minutes: 20 })],
        [{}, t.dayLimit],
      ] as const) {
        await broker.unroute(MESSAGES_URL);
        await broker.route(MESSAGES_URL, (route) =>
          route.fulfill({
            status: 429,
            headers,
            json: { error: { code: 'TOO_MANY_REQUESTS', message: '', details: {} } },
          }),
        );
        await alert.getByRole('button', { name: t.retry }).click();
        await expect(alert).toContainText(text);
        await expect(input(lang)).toHaveValue('x');
      }
    });

    test(`NFR-12 a waiting line at once, another after 3 seconds, and a new conversation (${lang})`, async () => {
      await start(lang);
      let release = (): void => undefined;
      const held = new Promise<void>((resolve) => (release = resolve));
      await broker.route(MESSAGES_URL, async (route) => {
        await held;
        await route.continue();
      });
      await input(lang).fill(under(lang, north, 30));
      await input(lang).press('Enter');
      const waiting = panel(lang).locator('.reih-assistant-waiting');
      await expect(waiting).toHaveText(t.waiting, { timeout: 1_000 });
      await expect(input(lang)).toHaveAttribute('readonly', '');
      await expect(waiting).toHaveText(t.stillWaiting, { timeout: 5_000 });
      release();
      await expect(cards(lang)).toHaveCount(2);
      await expect(waiting).toHaveCount(0);

      await panel(lang).getByRole('button', { name: t.newConversation }).click();
      await expect(panel(lang).locator('.reih-assistant-start')).toBeVisible();
      await expect(input(lang)).toBeFocused();
      const next = broker.waitForRequest(MESSAGES_URL);
      await ask(lang, under(lang, north, 30));
      expect((await next).postDataJSON()).not.toHaveProperty('conversationId');
    });
  }

  test('SRS 3.1 a change of language keeps the conversation and the open panel', async () => {
    brokers.ar = brokers.last;
    brokers.en = brokers.last;
    await start('en');
    await ask('en', under('en', north, 30));
    await expect(cards('en')).toHaveCount(2);
    await switchToArabic(broker);
    await expect(panel('ar')).toBeVisible();
    await expect(cards('ar')).toHaveCount(2);
    const next = broker.waitForRequest(MESSAGES_URL);
    await ask('ar', 'وبثلاث غرف؟');
    expect((await next).postDataJSON()).toHaveProperty('conversationId');
    await expect(cards('ar')).toHaveCount(1);
  });

  test('NFR-07 on a phone the panel covers the page, and a link of a unit closes it first', async () => {
    await broker.setViewportSize({ width: 390, height: 844 });
    try {
      await start('ar');
      const dialog = broker.getByRole('dialog', { name: copy('ar').title });
      await expect(dialog).toBeVisible();
      await ask('ar', under('ar', north, 30));
      await expect(answer('ar')).toBeFocused();
      await cards('ar')
        .first()
        .getByRole('button', { name: copy('ar').openUnit })
        .click();
      await expect(dialog).toHaveCount(0);
      const card = broker.getByRole('dialog', { name: tower.nameAr });
      await expect(card.getByRole('article')).toContainText('N1');
      await broker.keyboard.press('Escape');

      // The conversation is still there; "Show on map" closes the panel and gives the focus back.
      await opener('ar').click();
      await expect(cards('ar')).toHaveCount(2);
      await dialog.getByRole('button', { name: /^عرض على الخريطة/ }).click();
      await expect(dialog).toHaveCount(0);
      await expect(opener('ar')).toBeFocused();
      await expect(broker.locator(`.reih-pin[data-project-id="${towerId}"]`)).toBeVisible();
    } finally {
      await broker.setViewportSize({ width: 1280, height: 720 });
    }
  });
});
