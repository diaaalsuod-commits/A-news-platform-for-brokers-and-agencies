import { readFileSync } from 'node:fs';
import { expect, type Locator, type Page, test } from '@playwright/test';
import { messages } from '@reih/i18n';
import { arabicLetters, pdfLineBoxes, pdfLines, sha256 } from './pdf-text';
import {
  apiGet,
  enableCurrency,
  marketDay,
  openMapAt,
  publishProject,
  unpublishProject,
} from './project-fixture';
import {
  activateAndLogIn,
  apiCall,
  createDataOperator,
  inviteAgencyAdmin,
  shown,
  useLocalMapStyle,
  watchMissingMessages,
} from './support';

const ar = messages.ar;

/**
 * P7.3h, the four IDs the catalog screens reach beyond the builder, in the Arabic interface: the
 * Agency Admin changes the branding (FR-AGY-01), the broker changes the mobile number in the
 * profile (FR-ACC-05), and the broker builds a two-project Arabic catalog in EUR and generates it:
 * right to left with both Arabic names (FR-CAT-04), the new branding and mobile number, and the
 * EUR rate used with its date (FR-ADM-05). After one more change, version 2 has the new values and
 * version 1 is the same file (BR-11). The projects are placed near 39.6, 34.9, where no other
 * spec puts projects, so no old E2E project can cluster with them. Both are unpublished at the end.
 */
test.describe.serial('catalog branding, profile and rate through the screens', () => {
  let operator: Page;
  let admin: Page;
  let broker: Page;
  const stamp = `${Date.now()}`;
  const digits = stamp.slice(-7);
  const at = (offset: number) => ({
    lng: Number((39.6 + offset + Math.random() * 0.01).toFixed(4)),
    lat: Number((34.9 + Math.random() * 0.01).toFixed(4)),
  });
  const projects = [
    { ar: `برج الواحة ${stamp}`, en: `E2E Oasis Tower ${stamp}`, letters: 'برج الواحة' },
    { ar: `حدائق النخيل ${stamp}`, en: `E2E Palm Gardens ${stamp}`, letters: 'حدائق النخيل' },
  ];
  const brand = [`E2E Brand One ${stamp}`, `E2E Brand Two ${stamp}`];
  const mobile = [`+96390${digits}`, `+96395${digits}`];
  const title = `كتالوج اليورو ${stamp}`;
  const ids: string[] = [];
  let restoreEuro: (() => Promise<void>) | undefined;

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(300_000);
    const staff = await createDataOperator(browser);
    operator = staff.operator;
    restoreEuro = await enableCurrency(staff.admin, 'EUR');
    admin = await activateAndLogIn(browser, inviteAgencyAdmin('en').email);
    const email = `e2e-branding-broker-${stamp}@reih.test`;
    const invited = await apiCall(admin, 'post', '/agency/invitations', {
      email,
      role: 'broker',
      // The shared activation helper reads the English page; the broker works in Arabic after it.
      language: 'en',
    });
    expect(invited.status).toBe(201);
    broker = await activateAndLogIn(browser, email);
    await useLocalMapStyle(broker);
    for (const [index, project] of projects.entries()) {
      const { id } = await publishProject(operator, broker, {
        nameAr: project.ar,
        nameEn: project.en,
        developer: { nameAr: `مطوّر ${index} ${stamp}`, nameEn: `E2E Dev ${index} ${stamp}` },
        district: { nameAr: `حي ${index} ${stamp}`, nameEn: `E2E Area ${index} ${stamp}` },
        location: at(index * 0.03),
        verified: { date: marketDay(1), source: `E2E list ${stamp}` },
        units: [
          {
            unitNumber: `W-${index + 1}`,
            bedrooms: 1,
            internalAreaSqm: '80',
            priceSyp: index === 0 ? '1836250' : '2203500',
          },
        ],
      });
      ids.push(id);
    }
  });

  test.afterAll(async () => {
    await restoreEuro?.();
    for (const id of ids) await unpublishProject(operator, id);
  });

  // ---------------------------------------------------------------- helpers

  const panel = () => broker.getByRole('complementary');
  const dialog = () => broker.getByRole('dialog');
  const toast = () => broker.locator('.reih-toast[data-open="true"]');

  /** FR-AGY-01: the Agency Admin saves a new marketing name in the Arabic interface. */
  const saveBranding = async (marketingName: string) => {
    expect((await apiCall(admin, 'patch', '/me/preferences', { language: 'ar' })).status).toBe(200);
    await admin.goto('https://app.localhost/ar/agency-settings');
    const field = admin.getByLabel(ar.agencySettings.branding.marketingName, { exact: true });
    await expect(field).toBeVisible();
    await field.fill(marketingName);
    await admin.getByRole('button', { name: ar.agencySettings.branding.save }).click();
    await expect(admin.getByText(ar.agencySettings.branding.saved)).toBeVisible();
  };

  /** FR-ACC-05: the broker saves a new mobile number in the profile, in Arabic. */
  const saveMobile = async (number: string) => {
    expect((await apiCall(broker, 'patch', '/me/preferences', { language: 'ar' })).status).toBe(
      200,
    );
    await broker.goto('https://app.localhost/ar/profile');
    const details = ar.profile.details;
    await broker.getByLabel(details.fullName, { exact: true }).fill(`E2E Broker ${stamp}`);
    await broker.getByLabel(details.mobile, { exact: true }).fill(number);
    await broker.getByRole('button', { name: details.submit }).click();
    await expect(broker.getByText(details.saved)).toBeVisible();
  };

  /** Search -> the project's card -> Add to catalog (a new catalog the first time). */
  const addProject = async (name: string, newTitle?: string) => {
    await openMapAt(broker, { lng: 39.61, lat: 34.905, zoom: 11 }, 'ar');
    await broker.getByRole('combobox', { name: ar.explore.search.label }).fill(name);
    await broker.getByRole('option', { name: new RegExp(name) }).click();
    await expect(panel().getByRole('heading', { name })).toBeVisible();
    await panel()
      .locator('.reih-card-foot')
      .getByRole('button', { name: ar.project.addToCatalog })
      .click();
    await expect(dialog()).toBeVisible();
    if (newTitle) {
      await dialog().getByRole('radio', { name: ar.catalogs.add.newCatalog }).check();
      await dialog().getByLabel(ar.catalogs.fields.title).fill(newTitle);
    } else {
      await expect(dialog().getByRole('radio', { name: new RegExp(title) })).toBeChecked();
    }
    await dialog().getByRole('button', { name: ar.catalogs.add.submit }).click();
    await expect(dialog()).toBeHidden();
    await expect(toast()).toContainText(title);
  };

  const versionReady = async (number: number) =>
    expect(
      broker.locator('.reih-version h3').filter({
        hasText: shown(ar.catalogs.versions.heading, { number, status: ar.catalogs.status.ready }),
      }),
    ).toBeVisible({ timeout: 150_000 });

  const downloaded = async (button: Locator): Promise<Buffer> => {
    const [download] = await Promise.all([broker.waitForEvent('download'), button.click()]);
    const bytes = readFileSync((await download.path()) as string);
    expect(bytes.subarray(0, 5).toString()).toBe('%PDF-');
    return bytes;
  };
  const downloadVersion = (number: number) =>
    downloaded(
      broker.getByRole('button', {
        name: shown(ar.catalogs.versions.downloadLabel, { number }),
      }),
    );

  // ---------------------------------------------------------------- the test

  test('FR-CAT-04 FR-ADM-05 FR-ACC-05 FR-AGY-01 BR-11 a two-project Arabic catalog in EUR: right to left, the new branding and mobile number, the rate used; after one more change version 1 is unchanged', async () => {
    test.setTimeout(480_000);
    const missing = watchMissingMessages(broker);

    // FR-AGY-01 and FR-ACC-05: the changes, each through its own screen in Arabic.
    await saveBranding(brand[0]!);
    await saveMobile(mobile[0]!);

    // Two projects into one catalog, from their cards.
    await addProject(projects[0]!.ar, title);
    await addProject(projects[1]!.ar);
    await toast().getByRole('link', { name: ar.catalogs.add.open }).click();
    await expect(broker).toHaveURL(/\/ar\/catalogs\/[0-9a-f-]{36}$/);
    const catalogId = broker.url().split('/').pop()!;
    await expect(broker.locator('section.reih-catalog-item')).toHaveCount(2);

    // An Arabic catalog in EUR (FR-CAT-03 settings, FR-ADM-05 conversions).
    const settings = ar.catalogs.settings;
    await expect(broker.getByLabel(settings.language, { exact: true })).toHaveValue('ar');
    await broker.getByLabel(settings.currency, { exact: true }).selectOption('EUR');
    let rate: { currency: string; sypPerUnit: string; effectiveDate: string } | null = null;
    await expect
      .poll(async () => {
        rate = (await apiGet<{ rate: typeof rate }>(broker, `/catalogs/${catalogId}`)).rate;
        return rate?.currency;
      })
      .toBe('EUR');
    // The builder shows the converted prices with the rate (BR-03, FR-LOC-01).
    await expect(broker.locator('.reih-list-rate')).toContainText('EUR');

    await broker.getByRole('button', { name: ar.catalogs.versions.generate }).click();
    await versionReady(1);
    const v1 = await downloadVersion(1);
    const v1Text = (await pdfLines(v1)).join(' ');

    // FR-CAT-04: each project's heading is a right-to-left line that ends at the right margin,
    // with exactly the letters of its Arabic name and its stamp.
    const boxes = await pdfLineBoxes(v1);
    for (const project of projects) {
      const heading = boxes.find(
        (box) =>
          box.text.includes(stamp) &&
          arabicLetters(box.text) === arabicLetters(project.letters) &&
          box.page > 1,
      );
      expect(heading, `the heading of ${project.en}`).toBeTruthy();
      expect(heading!.pageWidth - heading!.right, 'ends at the right margin').toBeLessThan(45);
      expect(heading!.left, 'starts well inside the page').toBeGreaterThan(heading!.pageWidth / 3);
    }
    // A Latin token inside the Arabic text keeps its own order.
    const english = boxes.find((box) => box.text.includes(brand[0]!));
    expect(english, 'the marketing name on the cover').toBeTruthy();

    // FR-AGY-01 and FR-ACC-05: the new branding and the new mobile number are printed.
    expect(v1Text).toContain(brand[0]);
    expect(v1Text).toContain(mobile[0]);

    // FR-ADM-05: the disclaimer names the EUR rate used and its date.
    const r = rate as unknown as { sypPerUnit: string; effectiveDate: string };
    const [year, , day] = r.effectiveDate.split('-');
    // The sentence may wrap: the rate's line and the next one are read together.
    const lines = await pdfLines(v1);
    const rateAt = lines.findIndex((line) => line.includes(r.sypPerUnit) && line.includes('EUR'));
    expect(rateAt, 'the disclaimer line with the rate').toBeGreaterThan(-1);
    const rateText = `${lines[rateAt]} ${lines[rateAt + 1] ?? ''}`;
    expect(rateText).toContain(year);
    expect(rateText).toMatch(new RegExp(`(^|\\D)${Number(day)}(\\D|$)`));

    // One more change of each: version 2 has them, version 1 is the same file (BR-11).
    await saveBranding(brand[1]!);
    await saveMobile(mobile[1]!);
    await broker.goto(`https://app.localhost/ar/catalogs/${catalogId}`);
    await broker.getByRole('button', { name: ar.catalogs.versions.generate }).click();
    await versionReady(2);
    expect(sha256(await downloadVersion(1))).toBe(sha256(v1));
    expect(v1Text).not.toContain(brand[1]);
    expect(v1Text).not.toContain(mobile[1]);
    const v2Text = (await pdfLines(await downloadVersion(2))).join(' ');
    expect(v2Text).toContain(brand[1]);
    expect(v2Text).toContain(mobile[1]);
    expect(v2Text).not.toContain(brand[0]);
    expect(v2Text).not.toContain(mobile[0]);
    expect(missing).toEqual([]);
  });
});
