import { readFileSync } from 'node:fs';
import { expect, type Page, test } from '@playwright/test';
import { messages } from '@reih/i18n';
import { retireCreated } from './e2e-content';
import { pdfLines } from './pdf-text';
import { publishProject, marketDay } from './project-fixture';
import {
  activateAndLogIn,
  apiCall,
  createDataOperator,
  inviteAgencyAdmin,
  shown,
  watchMissingMessages,
} from './support';

const t = messages.en.catalogs;

/**
 * P7.3, FR-CAT-07 and BR-12 through the library screen: search, rename, duplicate, delete, generate
 * again and download, with the last generation date and status; another user (a broker of the same
 * agency, and the admin of another agency) can neither see nor open the catalog. The project is
 * unpublished at the end.
 */
test.describe.serial('catalog library through the screens', () => {
  let operator: Page;
  let owner: Page;
  let colleague: Page;
  let stranger: Page;
  const stamp = `${Date.now()}`;
  const title = `E2E Library ${stamp}`;
  const renamed = `E2E Library renamed ${stamp}`;
  let projectId = '';
  let catalogId = '';

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(300_000);
    ({ operator } = await createDataOperator(browser));
    owner = await activateAndLogIn(browser, inviteAgencyAdmin('en').email);
    // A broker of the owner's own agency, invited by the owner (FR-AGY-03).
    const email = `e2e-catalog-colleague-${stamp}@reih.test`;
    const invited = await apiCall(owner, 'post', '/agency/invitations', {
      email,
      role: 'broker',
      language: 'en',
    });
    expect(invited.status).toBe(201);
    colleague = await activateAndLogIn(browser, email);
    stranger = await activateAndLogIn(browser, inviteAgencyAdmin('en').email);
    ({ id: projectId } = await publishProject(operator, owner, {
      nameAr: `مشروع المكتبة ${stamp}`,
      nameEn: `E2E Library Project ${stamp}`,
      developer: { nameAr: `مطوّر المكتبة ${stamp}`, nameEn: `E2E Library Developer ${stamp}` },
      district: { nameAr: `حي المكتبة ${stamp}`, nameEn: `E2E Library District ${stamp}` },
      location: {
        lng: Number((37.6 + Math.random() * 1.4).toFixed(4)),
        lat: Number((33.6 + Math.random() * 0.9).toFixed(4)),
      },
      verified: { date: marketDay(1), source: `E2E list ${stamp}` },
      units: [{ unitNumber: 'L-1', bedrooms: 1, internalAreaSqm: '80', priceSyp: '2000000' }],
    }));
  });

  test.afterAll(async () => {
    await retireCreated(operator);
  });

  const library = async (page: Page = owner) => {
    await page.goto('https://app.localhost/en/catalogs');
    await expect(page.getByRole('heading', { level: 1, name: t.title })).toBeVisible();
  };
  const row = (text: string, page: Page = owner) =>
    page.locator('tbody tr').filter({ hasText: text });
  const notice = (page: Page = owner) => page.locator('p[role="status"].reih-status-notice');
  const search = async (text: string, page: Page = owner) => {
    await page.getByLabel(t.library.search).fill(text);
    await page.getByRole('button', { name: t.library.searchButton }).click();
  };
  const more = async (name: string, action: 'rename' | 'duplicate' | 'delete') => {
    await row(name)
      .getByRole('button', { name: shown(t.library.moreLabel, { title: name }) })
      .click();
    await owner.getByRole('dialog').getByRole('button', { name: t.library[action] }).click();
  };

  test('FR-CAT-07 a new catalog from the library opens in the builder; the library shows it as a draft', async () => {
    const missing = watchMissingMessages(owner);
    await library();
    await owner.getByRole('button', { name: t.new }).click();
    await owner.getByRole('dialog').getByLabel(t.fields.title).fill(title);
    await owner.getByRole('dialog').getByLabel(t.fields.clientName).fill('Khalid Mansour');
    await owner.getByRole('dialog').getByRole('button', { name: t.create.submit }).click();
    await expect(owner).toHaveURL(/\/en\/catalogs\/[0-9a-f-]{36}$/);
    catalogId = owner.url().split('/').pop()!;
    await expect(owner.getByRole('heading', { level: 1 })).toHaveText(title);
    await expect(owner.getByText(t.builder.empty)).toBeVisible();
    // Set-up: one unit (adding from the cards is covered by catalog-builder.spec.ts).
    const added = await apiCall(owner, 'post', `/catalogs/${catalogId}/items`, { projectId });
    expect(added.status).toBe(201);

    await library();
    await expect(row(title)).toContainText('Khalid Mansour');
    await expect(row(title)).toContainText('1 project');
    await expect(row(title)).toContainText(t.library.never);
    await expect(row(title).locator('.reih-badge')).toHaveText(t.status.draft);
    await expect(
      row(title).getByRole('button', { name: shown(t.library.downloadLabel, { title }) }),
    ).toBeDisabled();
    expect(missing).toEqual([]);
  });

  test('FR-CAT-07 search by title and by client', async () => {
    await library();
    await search(stamp);
    await expect(owner.locator('tbody tr')).toHaveCount(1);
    await search('Khalid Mansour');
    await expect(row(title)).toHaveCount(1);
    await search(`nothing like this ${stamp}`);
    await expect(owner.getByText(t.library.noMatch)).toBeVisible();
  });

  test('FR-CAT-07 generate from the library, read until ready, then download; the date and status', async () => {
    test.setTimeout(240_000);
    await library();
    await row(title)
      .getByRole('button', { name: shown(t.library.generateLabel, { title }) })
      .click();
    await expect(notice()).toContainText(title);
    await expect(row(title).locator('.reih-badge')).toHaveText(t.status.ready, {
      timeout: 150_000,
    });
    // The last generation date, in Syria time (YYYY-MM-DD HH:mm), and Generate again.
    await expect(row(title).locator('td').nth(2)).toHaveText(
      /^\d{1,2} [A-Z][a-z]{2,3} \d{4}, \d{2}:\d{2}$/,
    );
    await expect(
      row(title).getByRole('button', { name: shown(t.library.generateAgainLabel, { title }) }),
    ).toBeEnabled();
    const [download] = await Promise.all([
      owner.waitForEvent('download'),
      row(title)
        .getByRole('button', { name: shown(t.library.downloadLabel, { title }) })
        .click(),
    ]);
    const bytes = readFileSync((await download.path()) as string);
    expect(bytes.subarray(0, 5).toString()).toBe('%PDF-');
    expect((await pdfLines(bytes)).join(' ')).toContain(`E2E Library Project ${stamp}`);
  });

  test('FR-CAT-07 rename and duplicate', async () => {
    await library();
    await more(title, 'rename');
    const rename = owner.getByRole('dialog');
    await expect(rename.getByLabel(t.fields.title)).toHaveValue(title);
    await rename.getByLabel(t.fields.title).fill(renamed);
    await rename.getByRole('button', { name: t.rename.submit }).click();
    await expect(row(renamed)).toHaveCount(1);
    await expect(notice()).toContainText(renamed);

    await more(renamed, 'duplicate');
    const copyTitle = shown(t.duplicate.defaultTitle, { title: renamed });
    await expect(owner.getByRole('dialog').getByLabel(t.fields.title)).toHaveValue(copyTitle);
    await owner.getByRole('dialog').getByRole('button', { name: t.duplicate.submit }).click();
    await expect(row(copyTitle)).toHaveCount(1);
    // The copy has the items and no versions (FR-CAT-07).
    await expect(row(copyTitle)).toContainText('1 project');
    await expect(row(copyTitle).locator('.reih-badge')).toHaveText(t.status.draft);
  });

  test('FR-CAT-07 BR-11 delete says what happens to the PDFs; the catalog is gone and cannot be opened', async () => {
    await library();
    const copyTitle = shown(t.duplicate.defaultTitle, { title: renamed });
    const copyId = (await row(copyTitle).getByRole('link').getAttribute('href'))!.split('/').pop()!;
    await more(copyTitle, 'delete');
    const confirm = owner.getByRole('dialog');
    await expect(confirm).toContainText(shown(t.delete.body, { title: copyTitle }));
    await confirm.getByRole('button', { name: t.delete.confirm }).click();
    await expect(row(copyTitle)).toHaveCount(0);
    await expect(notice()).toContainText(copyTitle);
    await expect(notice()).toBeFocused();
    await owner.goto(`https://app.localhost/en/catalogs/${copyId}`);
    await expect(owner.locator('.reih-alert[role="alert"]')).toContainText(t.builder.notFound);
  });

  for (const who of ['colleague', 'stranger'] as const) {
    test(`FR-CAT-07 BR-12 another user (${who === 'colleague' ? 'same agency' : 'another agency'}) can neither see nor open the catalog`, async () => {
      const page = who === 'colleague' ? colleague : stranger;
      await library(page);
      await search(stamp, page);
      await expect(page.locator('tbody tr')).toHaveCount(0);
      await page.goto(`https://app.localhost/en/catalogs/${catalogId}`);
      await expect(page.locator('.reih-alert[role="alert"]')).toContainText(t.builder.notFound);
      await expect(page.getByText(renamed)).toHaveCount(0);
    });
  }
});
