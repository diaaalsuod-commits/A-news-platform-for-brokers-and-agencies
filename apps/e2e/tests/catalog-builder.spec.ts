import { readFileSync } from 'node:fs';
import { expect, type Locator, type Page, test } from '@playwright/test';
import { messages } from '@reih/i18n';
import { arabicLetters, pdfLines, sha256 } from './pdf-text';
import { apiGet, openMapAt, publishProject, marketDay, unpublishProject } from './project-fixture';
import {
  activateAndLogIn,
  apiCall,
  createDataOperator,
  inviteAgencyAdmin,
  shown,
  useLocalMapStyle,
  watchMissingMessages,
} from './support';

type Lang = 'en' | 'ar';

/**
 * P7.3, the catalog screens on the local stack (pnpm dev with the API and the PDF worker): the main
 * broker flow of the NFR-17 usability test in the Arabic interface, then the acceptance criteria the
 * builder reaches, each through the screens. PDFs are read back with pdf.js (tests/pdf-text.ts).
 * The worker draws its maps with live OpenFreeMap tiles, as in catalog-pdf.spec.ts. Both projects
 * are unpublished at the end.
 */
test.describe.serial('catalog builder through the screens', () => {
  let operator: Page;
  let broker: Page;
  const stamp = `${Date.now()}`;
  const spot = {
    lng: Number((37.6 + Math.random() * 1.4).toFixed(4)),
    lat: Number((33.6 + Math.random() * 0.9).toFixed(4)),
  };
  const names = { en: `E2E Builder Tower ${stamp}`, ar: `برج المنشئ ${stamp}` };
  const upcoming = { en: `E2E Builder Upcoming ${stamp}`, ar: `قادم المنشئ ${stamp}` };
  const plans = { standard: `E2E 60/40 ${stamp}`, other: `E2E Post-handover ${stamp}` };
  const launch = marketDay(-90);
  let projectId = '';
  let upcomingId = '';
  let mainCatalog = '';
  /** Every catalog-version request the broker's page sends, for FR-CAT-05. */
  const versionRequests: string[] = [];

  const milestones = (first: string, second: string) => [
    {
      labelEn: 'On booking',
      labelAr: 'عند الحجز',
      percentage: first,
      timing: 'on_booking' as const,
    },
    {
      labelEn: 'On handover',
      labelAr: 'عند التسليم',
      percentage: second,
      timing: 'on_handover' as const,
    },
  ];

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(300_000);
    ({ operator } = await createDataOperator(browser));
    broker = await activateAndLogIn(browser, inviteAgencyAdmin('en').email);
    await useLocalMapStyle(broker);
    broker.on('request', (request) => {
      if (/\/api\/v1\/catalogs\/[^/]+\/versions\/\d+$/.test(request.url())) {
        versionRequests.push(request.url());
      }
    });
    ({ id: projectId } = await publishProject(operator, broker, {
      nameAr: names.ar,
      nameEn: names.en,
      developer: { nameAr: `مطوّر المنشئ ${stamp}`, nameEn: `E2E Builder Developer ${stamp}` },
      district: { nameAr: `حي المنشئ ${stamp}`, nameEn: `E2E Builder District ${stamp}` },
      location: spot,
      verified: { date: marketDay(1), source: `E2E list ${stamp}` },
      units: [
        { unitNumber: 'B-101', bedrooms: 1, internalAreaSqm: '80', priceSyp: '2180000' },
        { unitNumber: 'B-102', bedrooms: 1, internalAreaSqm: '82', priceSyp: '2250000' },
        { unitNumber: 'B-103', bedrooms: 1, internalAreaSqm: '78', priceSyp: '1990000' },
      ],
      plans: [
        { name: plans.standard, isDefault: true, milestones: milestones('60', '40') },
        { name: plans.other, milestones: milestones('50', '50') },
      ],
    }));
    ({ id: upcomingId } = await publishProject(operator, broker, {
      nameAr: upcoming.ar,
      nameEn: upcoming.en,
      developer: { nameAr: `مطوّر قادم ${stamp}`, nameEn: `E2E Upcoming Developer ${stamp}` },
      district: { nameAr: `حي قادم ${stamp}`, nameEn: `E2E Upcoming District ${stamp}` },
      location: { lng: spot.lng + 0.01, lat: spot.lat + 0.01 },
      stage: 'upcoming',
      expectedLaunchDate: launch,
      units: [{ unitNumber: 'U-1', bedrooms: 1, internalAreaSqm: '90', priceSyp: '1500000' }],
    }));
  });

  test.afterAll(async () => {
    await unpublishProject(operator, projectId);
    await unpublishProject(operator, upcomingId);
  });

  // ---------------------------------------------------------------- helpers

  const panel = () => broker.getByRole('complementary');
  const dialog = () => broker.getByRole('dialog');
  const toast = () => broker.locator('.reih-toast[data-open="true"]');
  const projectSection = (name: string) =>
    broker.locator('section.reih-catalog-item').filter({ hasText: name });
  const unitRow = (number: string) =>
    broker.locator('li.reih-catalog-unit').filter({ hasText: number });
  /** The unit numbers of a project, in the order shown (the first left-to-right part of a row). */
  const unitOrder = (name: string) =>
    projectSection(name)
      .locator('.reih-catalog-unit-text')
      .evaluateAll((rows) => rows.map((row) => row.querySelector('bdi[dir="ltr"]')?.textContent));
  const status = () => broker.locator('p[role="status"].reih-status-notice');

  /** Searches the map for a project and opens its card (FR-FLT-01). */
  const searchAndOpen = async (lang: Lang, name: string) => {
    await openMapAt(broker, { lng: spot.lng, lat: spot.lat, zoom: 11 }, lang);
    await broker.getByRole('combobox', { name: messages[lang].explore.search.label }).fill(name);
    await broker.getByRole('option', { name: new RegExp(name) }).click();
    await expect(panel().getByRole('heading', { name })).toBeVisible();
  };

  /** From the open card: the Units tab, then the unit's card (FR-UNT-02). */
  const openUnit = async (lang: Lang, number: string) => {
    const t = messages[lang].project;
    const units = panel().getByRole('tab', {
      name: new RegExp(`^${shown(t.tabs.units, { count: '' }).trim()}`),
    });
    if ((await units.getAttribute('aria-selected')) !== 'true') await units.click();
    const back = panel().getByRole('button', { name: t.units.backToUnits });
    if (await back.isVisible()) await back.click();
    const group = panel().locator('button.reih-group').first();
    if ((await group.getAttribute('aria-expanded')) === 'false') await group.click();
    await panel().locator('button.reih-unit-row').filter({ hasText: number }).click();
    await expect(panel().getByRole('article')).toContainText(number);
  };

  /** Fills the add dialog: a new catalog with this title, or the one already chosen. */
  const addInDialog = async (lang: Lang, newTitle?: string) => {
    const t = messages[lang].catalogs;
    await expect(dialog()).toBeVisible();
    if (newTitle) {
      await dialog().getByRole('radio', { name: t.add.newCatalog }).check();
      await dialog().getByLabel(t.fields.title).fill(newTitle);
    }
    await dialog().getByRole('button', { name: t.add.submit }).click();
    await expect(dialog()).toBeHidden();
  };

  /** The added message's counter (FR-CAT-01): "Added to <title> · N items". */
  const expectAdded = async (lang: Lang, title: string, count: number) => {
    await expect(toast()).toContainText(title);
    const items =
      lang === 'ar'
        ? { 2: 'عنصران', 3: '3 عناصر', 1: 'عنصر واحد' }[count]
        : `${count} item${count === 1 ? '' : 's'}`;
    await expect(toast()).toContainText(items as string);
  };

  /** Waits, in the builder, until a version is ready (every 2 s, SRS 3.3). */
  const versionReady = async (lang: Lang, number: number) => {
    const t = messages[lang].catalogs;
    await expect(
      broker
        .locator('.reih-version h3')
        .filter({ hasText: shown(t.versions.heading, { number, status: t.status.ready }) }),
    ).toBeVisible({ timeout: 150_000 });
  };

  /** Saves the file a button downloads. */
  const downloaded = async (button: Locator): Promise<Buffer> => {
    const [download] = await Promise.all([broker.waitForEvent('download'), button.click()]);
    const bytes = readFileSync((await download.path()) as string);
    expect(bytes.subarray(0, 5).toString()).toBe('%PDF-');
    return bytes;
  };

  const downloadVersion = (lang: Lang, number: number) =>
    downloaded(
      broker.getByRole('button', {
        name: shown(messages[lang].catalogs.versions.downloadLabel, { number }),
      }),
    );

  // ---------------------------------------------------------------- the main flow (NFR-17)

  test('NFR-17 FR-CAT-01 FR-UNT-04 FR-CAT-04 FR-CAT-06 search, open a project, add two units, generate an Arabic catalog, download it; a later price change leaves it as it was', async () => {
    test.setTimeout(420_000);
    const missing = watchMissingMessages(broker);
    const t = messages.ar.catalogs;
    const title = `كتالوج العائلة ${stamp}`;

    // Search -> open the project (Arabic interface).
    await searchAndOpen('ar', names.ar);
    await expect(broker.locator('html')).toHaveAttribute('dir', 'rtl');

    // Add two units from the unit card (FR-UNT-04): a new catalog, then the same one again.
    await openUnit('ar', 'B-101');
    await panel()
      .getByRole('article')
      .getByRole('button', { name: messages.ar.project.addToCatalog })
      .click();
    await addInDialog('ar', title);
    await expectAdded('ar', title, 2);
    await openUnit('ar', 'B-102');
    await panel()
      .getByRole('article')
      .getByRole('button', { name: messages.ar.project.addToCatalog })
      .click();
    await expect(dialog().getByRole('radio', { name: new RegExp(title) })).toBeChecked();
    await addInDialog('ar');
    await expectAdded('ar', title, 3);

    // FR-CAT-01: both units appear under their project, and the counter says so.
    await toast().getByRole('link', { name: t.add.open }).click();
    await expect(broker).toHaveURL(/\/ar\/catalogs\/[0-9a-f-]{36}$/);
    mainCatalog = broker.url().split('/').pop()!;
    await expect(broker.getByRole('heading', { level: 1 })).toHaveText(title);
    await expect(broker.locator('[data-counter="items"]')).toHaveText('مشروع واحد، وحدتان');
    await expect.poll(() => unitOrder(names.ar)).toEqual(['B-101', 'B-102']);

    // An Arabic catalog: the setting follows the broker's language, and is shown as such.
    await expect(broker.getByLabel(t.settings.language, { exact: true })).toHaveValue('ar');

    // Generate -> ready (read every 2 s) -> download.
    await broker.getByRole('button', { name: t.versions.generate }).click();
    await versionReady('ar', 1);
    const v1 = await downloadVersion('ar', 1);
    const v1Lines = await pdfLines(v1);
    // FR-CAT-04: the project's heading holds exactly the letters of its Arabic name, with its stamp.
    expect(
      v1Lines.some(
        (line) => line.includes(stamp) && arabicLetters(line) === arabicLetters('برج المنشئ'),
      ),
      'the Arabic project name',
    ).toBe(true);
    const v1Text = v1Lines.join(' ');
    expect(v1Text).toContain('2,180,000');
    expect(v1Text).toContain('2,250,000');
    expect(v1Text).not.toContain('1,990,000');

    // FR-CAT-06: the Data Operator changes a price after the generation.
    const units = await apiGet<{ items: { id: string; unitNumber: string }[] }>(
      broker,
      `/projects/${projectId}/units?pageSize=100`,
    );
    const b101 = units.items.find((unit) => unit.unitNumber === 'B-101')!;
    const changed = await apiCall(
      operator,
      'patch',
      `/content/projects/${projectId}/units/${b101.id}`,
      { priceSyp: '2390000' },
    );
    expect(changed.status).toBe(200);

    // Generating again is version 2, with the new price; version 1 is the same file, byte for byte.
    await broker.getByRole('button', { name: t.versions.generate }).click();
    await versionReady('ar', 2);
    expect(sha256(await downloadVersion('ar', 1))).toBe(sha256(v1));
    const v2Text = (await pdfLines(await downloadVersion('ar', 2))).join(' ');
    expect(v2Text).toContain('2,390,000');
    expect(v2Text).not.toContain('2,180,000');
    expect(missing).toEqual([]);
  });

  // ---------------------------------------------------------------- acceptance criteria

  test('FR-PRJ-08 FR-PRJ-09 BR-06 FR-CAT-05 the card adds the project; upcoming is Preliminary in the builder and the PDF; leaving the page does not stop the generation', async () => {
    test.setTimeout(300_000);
    const t = messages.en.catalogs;
    const title = `E2E Preliminary ${stamp}`;

    // FR-PRJ-08: "Add to catalog" on the project card adds the project to the catalog chosen.
    await searchAndOpen('en', upcoming.en);
    await panel()
      .locator('.reih-card-foot')
      .getByRole('button', { name: messages.en.project.addToCatalog })
      .click();
    await addInDialog('en', title);
    await expectAdded('en', title, 1);
    await toast().getByRole('link', { name: t.add.open }).click();
    await expect(broker).toHaveURL(/\/en\/catalogs\/[0-9a-f-]{36}$/);
    const catalogId = broker.url().split('/').pop()!;
    const section = projectSection(upcoming.en);
    await expect(section).toBeVisible();

    // BR-06, FR-PRJ-09: Preliminary and the expected launch date in the builder.
    await expect(section).toContainText(messages.en.explore.preliminary);
    await expect(section.locator('.reih-launch')).toContainText(launch);
    await expect(broker.getByLabel(t.settings.language, { exact: true })).toHaveValue('en');

    // FR-CAT-05: Generate, then leave the page while the version is queued.
    const generated = broker.waitForResponse(
      (response) =>
        response.url().endsWith(`/catalogs/${catalogId}/generate`) &&
        response.request().method() === 'POST',
      { timeout: 30_000 },
    );
    await broker.getByRole('button', { name: t.versions.generate }).click();
    const answer = await generated;
    expect(answer.status()).toBe(202);
    expect(((await answer.json()) as { status: string }).status).toBe('queued');
    await broker.getByRole('link', { name: messages.en.nav.catalogs, exact: true }).click();
    await expect(broker).toHaveURL(/\/en\/catalogs$/);
    const leftAt = versionRequests.length;

    // The library shows the generation go on, and it ends ready with no builder open.
    const row = broker.locator('tbody tr').filter({ hasText: title });
    await expect(row.locator('.reih-badge')).toHaveText(t.status.ready, { timeout: 150_000 });
    expect(
      versionRequests.slice(leftAt).filter((url) => url.includes(catalogId)),
      'no status read of the builder after leaving it',
    ).toEqual([]);
    const pdf = (
      await pdfLines(
        await downloaded(
          row.getByRole('button', { name: shown(t.library.downloadLabel, { title }) }),
        ),
      )
    ).join(' ');
    expect(pdf).toContain(upcoming.en);
    expect(pdf).toContain(messages.en.catalogPdf.preliminary);
    expect(pdf).toContain(messages.en.catalogPdf.expectedLaunch);
  });

  test('FR-UNT-04 FR-CAT-01 FR-CAT-02 FR-CAT-03 from the full units list; reorder by drag and by keyboard; plan; an internal note and a hidden section are absent from the PDF', async () => {
    test.setTimeout(300_000);
    const t = messages.en.catalogs;
    const b = t.builder;
    const title = `E2E Notes ${stamp}`;
    const clientNote = `E2E note for the client ${stamp}`;
    const internalNote = `E2E internal note ${stamp}`;
    await apiCall(broker, 'patch', '/me/preferences', { language: 'en' });

    // FR-UNT-04 from the full units list: a new catalog with B-101, then B-103 into it.
    for (const [number, newTitle, count] of [
      ['B-101', title, 2],
      ['B-103', undefined, 3],
    ] as const) {
      await broker.goto(`https://app.localhost/en/projects/${projectId}/units`);
      await broker
        .locator('tbody tr')
        .filter({ hasText: number })
        .getByRole('button')
        .first()
        .click();
      const card = broker.getByRole('article');
      await expect(card).toContainText(number);
      await card.getByRole('button', { name: messages.en.project.addToCatalog }).click();
      if (!newTitle)
        await dialog()
          .getByRole('radio', { name: new RegExp(title) })
          .check();
      await addInDialog('en', newTitle);
      await expectAdded('en', title, count);
    }
    await toast().getByRole('link', { name: t.add.open }).click();
    await expect(broker).toHaveURL(/\/en\/catalogs\/[0-9a-f-]{36}$/);
    const catalogId = broker.url().split('/').pop()!;
    // The catalog loads after the URL changes: wait for its units, as the order checks below do.
    await expect.poll(() => unitOrder(names.en)).toEqual(['B-101', 'B-103']);

    // FR-CAT-02: drag B-103 above B-101.
    await unitRow('B-103')
      .locator('.reih-drag-handle')
      .dragTo(unitRow('B-101'), { targetPosition: { x: 40, y: 4 } });
    await expect.poll(() => unitOrder(names.en)).toEqual(['B-103', 'B-101']);
    await expect(status()).toHaveText(
      shown(b.moved, { name: 'unit B-103', position: 1, count: 2 }),
    );

    // NFR-14: the same by keyboard; the focus stays on the button that moved the unit.
    const down = broker.getByRole('button', { name: shown(b.moveUnitDown, { number: 'B-103' }) });
    await down.focus();
    await broker.keyboard.press('Enter');
    await expect.poll(() => unitOrder(names.en)).toEqual(['B-101', 'B-103']);
    await expect(down).toBeFocused();
    await expect(status()).toHaveText(
      shown(b.moved, { name: 'unit B-103', position: 2, count: 2 }),
    );
    await broker.reload();
    await expect.poll(() => unitOrder(names.en)).toEqual(['B-101', 'B-103']);

    // FR-CAT-02: the plan shown, a note for the client and an internal note.
    const section = projectSection(names.en);
    await section.getByLabel(b.plan).selectOption({ label: plans.other });
    await expect(status()).toHaveText(b.planSaved);
    // A new item's note is internal until the broker says it is for the client (the API's default).
    const projectNote = section.locator('.reih-catalog-item-body > .reih-form-grid');
    await expect(projectNote.getByRole('radio', { name: b.note.internal })).toBeChecked();
    await section.getByLabel(shown(b.note.label, { name: names.en })).fill(clientNote);
    await projectNote.getByRole('radio', { name: b.note.client }).check();
    await expect(projectNote.locator('.reih-note')).not.toHaveAttribute('data-internal', 'true');
    await projectNote.getByRole('button', { name: b.note.save }).click();
    await expect(status()).toHaveText(b.note.saved);
    await unitRow('B-101')
      .getByRole('button', { name: shown(b.note.addLabel, { number: 'B-101' }) })
      .click();
    await unitRow('B-101')
      .getByLabel(shown(b.note.label, { name: 'unit B-101' }))
      .fill(internalNote);
    await unitRow('B-101').getByRole('radio', { name: b.note.internal }).check();
    await expect(unitRow('B-101').locator('.reih-note')).toHaveAttribute('data-internal', 'true');
    await unitRow('B-101').getByRole('button', { name: b.note.save }).click();
    await expect(status()).toHaveText(b.note.saved);

    // FR-CAT-03: prices hidden.
    await broker.getByLabel(t.settings.prices, { exact: true }).uncheck();
    await expect
      .poll(
        async () =>
          (await apiGet<{ settings: { showPrices: boolean } }>(broker, `/catalogs/${catalogId}`))
            .settings.showPrices,
      )
      .toBe(false);
    await expect(broker.getByLabel(t.settings.prices, { exact: true })).not.toBeChecked();

    await broker.getByRole('button', { name: t.versions.generate }).click();
    await versionReady('en', 1);
    const text = (await pdfLines(await downloadVersion('en', 1))).join(' ');
    expect(text).toContain(names.en);
    expect(text).toContain(clientNote);
    expect(text, 'FR-CAT-02 an internal note never appears in the PDF').not.toContain(internalNote);
    expect(text).toContain(plans.other);
    expect(text).not.toContain(plans.standard);
    for (const price of ['2,180,000', '2,390,000', '1,990,000']) {
      expect(text, 'FR-CAT-03 the hidden prices').not.toContain(price);
    }
  });

  test('FR-CAT-01 the library lists the catalogs made here; the main one opens from it', async () => {
    await broker.goto('https://app.localhost/en/catalogs');
    const rows = broker.locator('tbody tr');
    await expect(rows.filter({ hasText: `E2E Notes ${stamp}` })).toHaveCount(1);
    await rows
      .filter({ hasText: `كتالوج العائلة ${stamp}` })
      .getByRole('link')
      .click();
    await expect(broker).toHaveURL(new RegExp(`/en/catalogs/${mainCatalog}$`));
    await expect(broker.getByRole('heading', { level: 1 })).toHaveText(`كتالوج العائلة ${stamp}`);
  });
});
