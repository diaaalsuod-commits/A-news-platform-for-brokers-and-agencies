import { expect, type Locator, type Page, type Route, test } from '@playwright/test';
import { messages } from '@reih/i18n';
import { retireCreated, runAll } from './e2e-content';
import {
  apiCall,
  createDataOperator,
  OPS,
  PNG,
  readPublishedProject,
  shown,
  useLocalMapStyle,
} from './support';

const en = messages.en;
const copy = en.content.projects;
const developers = en.content.developers;

/** A Syria calendar day (UTC+3) as YYYY-MM-DD, `daysAgo` days before today (NFR-06). */
function marketDay(daysAgo = 0): string {
  return new Date(Date.now() + 3 * 3_600_000 - daysAgo * 86_400_000).toISOString().slice(0, 10);
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** "Page n of N" as the pager says it, for any N. */
function pageOf(page: number): RegExp {
  return new RegExp(
    escapeRegExp(shown(en.table.pageOf, { page, pages: '\u0000' })).replace('\u0000', '\\d+'),
  );
}

/**
 * P4.4 part d: a project from nothing to published, in the Data Operator's screens, with the
 * screen-level checks of FR-DAT-01, 04, 05, 06, 07, 08, 10 and FR-ADM-04. Its own Data Operator
 * comes from the real Staff invitation flow (docs/plans/p4.4.md, rule 11); the tests run in order
 * and build on each other.
 */
test.describe.serial('content: a project from draft to published', () => {
  let operator: Page;
  let admin: Page;
  const stamp = `${Date.now()}`;
  const developerName = `E2E CP Developer ${stamp}`;
  const governorateName = `E2E CP Governorate ${stamp}`;
  const districtName = `E2E CP District ${stamp}`;
  const projectName = `E2E CP Project ${stamp}`;
  const imageTitle = `E2E CP Lobby ${stamp}`;
  const verificationSource = 'Call with the developer sales office';
  let developerId = '';
  let projectId = '';
  let draftId = '';

  test.beforeAll(async ({ browser }) => {
    ({ operator, admin } = await createDataOperator(browser));
    await useLocalMapStyle(operator);
  });

  test.afterAll(async () => {
    await runAll(
      () => retireCreated(operator),
      () => operator?.context().close(),
      () => admin?.context().close(),
    );
  });

  const header = () => operator.getByRole('region', { name: en.content.common.status });
  const lastVerified = () =>
    header().locator('dl > div').filter({ hasText: copy.columns.lastVerified }).locator('dd');
  const checklist = () => operator.getByRole('dialog', { name: copy.publish.checklistTitle });
  const openProject = (id: string, tab = 'details') =>
    operator.goto(`${OPS}/en/projects/${id}?tab=${tab}`);

  /** A developer from the Developers screen; returns its id. */
  async function createDeveloper(nameEn: string): Promise<string> {
    await operator.goto(`${OPS}/en`);
    await operator.getByRole('link', { name: en.nav.developers }).click();
    await operator.getByRole('button', { name: developers.new }).click();
    const dialog = operator.getByRole('dialog');
    await dialog.getByLabel(en.content.common.nameAr).fill(`مطوّر ${nameEn}`);
    await dialog.getByLabel(en.content.common.nameEn).fill(nameEn);
    await dialog.getByRole('button', { name: developers.create }).click();
    await expect(operator).toHaveURL(new RegExp(`${OPS}/en/developers/[0-9a-f-]{36}$`));
    return new URL(operator.url()).pathname.split('/').pop() as string;
  }

  /** A project from the New project screen, with everything publishing asks of its details. */
  async function createProject(nameEn: string, developer: string): Promise<string> {
    await operator.goto(`${OPS}/en`);
    await operator.getByRole('link', { name: en.nav.projects }).click();
    await operator.getByRole('link', { name: copy.new }).click();
    await expect(operator).toHaveURL(`${OPS}/en/projects/new`);
    await operator.getByLabel(en.content.common.nameAr).fill(`مشروع ${nameEn}`);
    await operator.getByLabel(en.content.common.nameEn).fill(nameEn);
    await operator.getByLabel(copy.columns.developer).selectOption({ label: developer });
    await operator
      .getByLabel(copy.columns.district)
      .selectOption({ label: `${districtName} — ${governorateName}` });
    await operator
      .getByLabel(copy.columns.stage)
      .selectOption({ label: copy.stage.under_construction });
    await operator.getByLabel(copy.quarter).selectOption({ label: 'Q3' });
    await operator.getByLabel(copy.year).fill('2029');
    await operator.getByLabel(copy.lng).fill('36.2919');
    await operator.getByLabel(copy.lat).fill('33.5132');
    await operator.getByRole('button', { name: copy.create }).click();
    await expect(operator).toHaveURL(new RegExp(`${OPS}/en/projects/[0-9a-f-]{36}$`));
    await expect(operator.getByRole('heading', { level: 1 })).toHaveText(nameEn);
    return new URL(operator.url()).pathname.split('/').pop() as string;
  }

  /** The items of the open checklist, in the order shown. */
  async function checklistItems(): Promise<Locator> {
    await expect(checklist()).toBeVisible();
    return checklist().getByRole('listitem');
  }

  test('FR-DAT-01 FR-DAT-03 FR-DAT-04 a developer, a district and a project from the screens; the new project is a draft', async () => {
    developerId = await createDeveloper(developerName);

    const areas = en.content.areas;
    await operator.getByRole('link', { name: en.nav.areas }).click();
    await operator.getByRole('button', { name: areas.new.governorate }).click();
    const dialog = operator.getByRole('dialog');
    await dialog.getByLabel(en.content.common.nameAr).fill(`محافظة ${stamp}`);
    await dialog.getByLabel(en.content.common.nameEn).fill(governorateName);
    await dialog.getByLabel(areas.lng).fill('36.3');
    await dialog.getByLabel(areas.lat).fill('33.51');
    await dialog.getByRole('button', { name: areas.create.governorate }).click();
    await expect(dialog).toBeHidden();
    await operator.getByRole('tab', { name: areas.tabs.district, exact: true }).click();
    await operator.getByRole('button', { name: areas.new.district }).click();
    await dialog.getByLabel(en.content.common.nameAr).fill(`حي ${stamp}`);
    await dialog.getByLabel(en.content.common.nameEn).fill(districtName);
    await dialog.getByLabel(areas.columns.governorate).selectOption({ label: governorateName });
    await dialog.getByLabel(areas.lng).fill('36.29');
    await dialog.getByLabel(areas.lat).fill('33.51');
    await dialog.getByRole('button', { name: areas.create.district }).click();
    await expect(dialog).toBeHidden();

    projectId = await createProject(projectName, developerName);
    // FR-DAT-04: a new project is always a draft, never verified, with Publish, Verify and Archive.
    await expect(header().getByText(copy.status.draft, { exact: true })).toBeVisible();
    await expect(lastVerified()).toHaveText(copy.neverVerified);
    for (const name of [copy.actions.publish, copy.actions.verify, copy.actions.archive]) {
      await expect(header().getByRole('button', { name, exact: true })).toBeVisible();
    }
    await expect(header().getByRole('button', { name: copy.actions.unpublish })).toHaveCount(0);
  });

  test('FR-DAT-05 Publish is refused with the checklist, each item linking to where it is fixed', async () => {
    await openProject(projectId);
    await header().getByRole('button', { name: copy.actions.publish, exact: true }).click();
    const items = await checklistItems();
    // In the API's order: the details are complete; the image and the verification are not.
    await expect(items).toHaveCount(2);
    await expect(items.nth(0)).toContainText(copy.publish.blockers.licensed_image_missing);
    await expect(items.nth(1)).toContainText(copy.publish.blockers.verification_missing);
    await expect(items.nth(1).getByRole('button', { name: copy.publish.verifyNow })).toBeVisible();
    await expect(header().getByText(copy.status.draft, { exact: true })).toBeVisible();

    // NFR-14: Esc closes the checklist and gives the focus back to Publish; then it opens again.
    const publishButton = header().getByRole('button', { name: copy.actions.publish, exact: true });
    await operator.keyboard.press('Escape');
    await expect(checklist()).toBeHidden();
    await expect(publishButton).toBeFocused();
    await operator.keyboard.press('Enter');
    await expect(items).toHaveCount(2);

    await items
      .nth(0)
      .getByRole('link', { name: shown(copy.publish.fixIn, { tab: copy.tabs.media }) })
      .click();
    await expect(checklist()).toBeHidden();
    await expect(operator).toHaveURL(new RegExp(`/projects/${projectId}\\?tab=media$`));
    await expect(operator.getByRole('tab', { selected: true })).toHaveText(copy.tabs.media);
  });

  test('FR-DAT-06 BR-14 an empty license note is refused on its field and nothing is sent; a licensed PNG uploads with progress', async () => {
    const media = copy.media;
    const uploads = `/content/projects/${projectId}/media`;
    let posts = 0;
    const countPosts = (request: { method: () => string; url: () => string }) => {
      if (request.method() === 'POST' && request.url().endsWith(uploads)) posts += 1;
    };
    await openProject(projectId, 'media');
    await expect(operator.getByText(media.empty)).toBeVisible();
    operator.on('request', countPosts);

    await operator.getByLabel(media.fields.title).fill(imageTitle);
    await operator.getByLabel(media.fields.sourceNote).fill('Own photo of the show apartment');
    await operator
      .getByLabel(media.fields.file, { exact: true })
      .setInputFiles({ name: 'lobby.png', mimeType: 'image/png', buffer: PNG });
    await operator.getByRole('button', { name: media.upload, exact: true }).click();
    const license = operator.getByLabel(media.fields.licenseNote);
    await expect(license).toHaveAttribute('aria-invalid', 'true');
    await expect(license).toHaveAccessibleDescription(
      new RegExp(escapeRegExp(en.validation.required)),
    );
    expect(posts).toBe(0);

    // The upload is held for a moment so its progress can be seen; only the POST is held.
    const hold = async (route: Route) => {
      if (route.request().method() !== 'POST') return route.fallback();
      await new Promise((done) => setTimeout(done, 1_500));
      await route.continue().catch(() => undefined);
    };
    await operator.route(`**/api/v1${uploads}`, hold);
    await license.fill('Self-produced, all rights held');
    await operator.getByRole('button', { name: media.upload, exact: true }).click();
    const progress = operator.getByRole('progressbar', { name: media.uploading });
    await expect(progress).toBeVisible();
    await expect(operator.getByRole('status').filter({ hasText: imageTitle })).toBeVisible();
    await expect(progress).toBeHidden();
    await operator.unroute(`**/api/v1${uploads}`, hold);
    operator.off('request', countPosts);
    expect(posts).toBe(1);

    const rows = operator.getByRole('table', { name: media.listTitle }).locator('tbody tr');
    await expect(rows).toHaveCount(1);
    await expect(rows.nth(0)).toContainText(imageTitle);
    await expect(rows.nth(0)).toContainText('Self-produced, all rights held');
  });

  test('FR-DAT-07 BR-02 a plan of 33.33 + 33.33 + 33.34 shows 100.00 and saves', async () => {
    const plans = copy.plans;
    const name = `E2E CP 33/33/34 ${stamp}`;
    const editor = operator.getByRole('dialog');
    const milestone = (n: number) =>
      editor.getByRole('group', { name: shown(plans.milestone, { n }) });
    const fill = async (n: number, labelEn: string, percentage: string, timing: string) => {
      await milestone(n).getByLabel(plans.fields.labelAr).fill(`دفعة ${n}`);
      await milestone(n).getByLabel(plans.fields.labelEn).fill(labelEn);
      await milestone(n).getByLabel(plans.fields.percentage).fill(percentage);
      await milestone(n).getByLabel(plans.fields.timing).selectOption(timing);
    };

    await openProject(projectId, 'plans');
    await operator.getByRole('button', { name: plans.new }).click();
    await editor.getByLabel(plans.fields.name).fill(name);
    await fill(1, 'On booking', '33.33', 'on_booking');
    await editor.getByRole('button', { name: plans.addMilestone }).click();
    await fill(2, 'Half built', '33.33', 'construction_stage');
    await milestone(2).getByLabel(plans.fields.constructionPct).fill('50');
    await editor.getByRole('button', { name: plans.addMilestone }).click();
    await fill(3, 'On handover', '33.34', 'on_handover');
    await expect(editor.getByText(shown(plans.totalComplete, { total: '100.00' }))).toBeVisible();
    await editor.getByRole('button', { name: plans.save }).click();
    await expect(editor).toBeHidden();
    await expect(operator.getByText(shown(plans.created, { name }))).toBeVisible();
    const rows = operator.getByRole('table', { name: plans.title }).locator('tbody tr');
    await expect(rows).toHaveCount(1);
    await expect(rows.nth(0)).toContainText(plans.default);
    await expect(rows.nth(0)).toContainText('33.34% On handover');
  });

  test('FR-DAT-08 FR-DAT-09 BR-16 three units, a repeated unit number refused, and a price edited in its row lands in the history "by you"', async () => {
    const units = copy.units;
    const typeName = `E2E CP Type ${stamp}`;
    const layoutName = `E2E CP Layout ${stamp}`;
    // The Platform Admin's reference data, set up through the API (FR-ADM-04 has its own test).
    await admin.goto(`${OPS}/en`);
    const type = await apiCall(admin, 'post', '/admin/reference/property-types', {
      code: `e2e_cp_type_${stamp}`,
      nameAr: `نوع ${stamp}`,
      nameEn: typeName,
    });
    expect(type.status).toBe(201);
    const layout = await apiCall(admin, 'post', '/admin/reference/layouts', {
      code: `e2e_cp_layout_${stamp}`,
      nameAr: `تصميم ${stamp}`,
      nameEn: layoutName,
      bedrooms: 1,
    });
    expect(layout.status).toBe(201);

    const rows = operator.getByRole('table', { name: units.title }).locator('tbody tr');
    const row = (unit: string) => rows.filter({ hasText: unit });
    const dialog = operator.getByRole('dialog');
    const fillUnit = async (unit: string, price: string) => {
      await operator.getByRole('button', { name: units.new }).click();
      await dialog.getByLabel(units.fields.unitNumber, { exact: true }).fill(unit);
      await dialog
        .getByLabel(units.fields.propertyTypeId, { exact: true })
        .selectOption({ label: typeName });
      await dialog
        .getByLabel(units.fields.layoutId, { exact: true })
        .selectOption({ label: layoutName });
      await dialog.getByLabel(units.fields.internalAreaSqm, { exact: true }).fill('72');
      await dialog.getByLabel(units.fields.floorLabel, { exact: true }).fill('3');
      await dialog.getByLabel(units.fields.priceSyp, { exact: true }).fill(price);
      await dialog.getByLabel(units.fields.status, { exact: true }).selectOption('available');
      await dialog.getByRole('button', { name: units.create }).click();
    };

    await openProject(projectId, 'units');
    await expect(operator.getByText(units.empty)).toBeVisible();
    for (const [unit, price] of [
      ['CP-301', '980000'],
      ['CP-302', '1015000'],
      ['CP-303', '1050000'],
    ] as const) {
      await fillUnit(unit, price);
      await expect(dialog).toBeHidden();
      await expect(row(unit)).toHaveCount(1);
    }
    await expect(rows).toHaveCount(3);

    // FR-DAT-08: a unit number is unique within its project.
    await fillUnit('CP-301', '990000');
    await expect(dialog.getByText(en.errors.UNIT_NUMBER_TAKEN)).toBeVisible();
    await dialog.getByRole('button', { name: en.dialog.cancel }).click();
    await expect(dialog).toBeHidden();
    await expect(rows).toHaveCount(3);

    await row('CP-302').getByRole('button', { name: units.editPrice }).click();
    const priceField = operator.getByLabel(shown(units.priceOf, { unit: 'CP-302' }));
    await priceField.fill('1025000');
    await priceField.press('Enter');
    await expect(row('CP-302')).toContainText('SYP 1,025,000');
    await row('CP-302').getByRole('button', { name: units.history.open }).click();
    const history = dialog.getByRole('table', { name: units.history.caption }).locator('tbody tr');
    await expect(history).toHaveCount(1);
    await expect(history.nth(0)).toContainText(units.history.fields.price);
    await expect(history.nth(0)).toContainText('SYP 1,015,000');
    await expect(history.nth(0)).toContainText('SYP 1,025,000');
    await expect(history.nth(0)).toContainText(units.history.you);
    await dialog.getByRole('button', { name: en.dialog.close }).click();
    await expect(dialog).toBeHidden();
  });

  test('FR-DAT-05 FR-DAT-10 with everything but a verification the checklist names only that; Verify now updates Last verified at once', async () => {
    await openProject(projectId);
    // Set on this page: still there at the end means the page was never reloaded.
    await operator.evaluate(() => {
      (window as unknown as { e2eSamePage?: boolean }).e2eSamePage = true;
    });
    await header().getByRole('button', { name: copy.actions.publish, exact: true }).click();
    const items = await checklistItems();
    await expect(items).toHaveCount(1);
    await expect(items.nth(0)).toContainText(copy.publish.blockers.verification_missing);

    await items.nth(0).getByRole('button', { name: copy.publish.verifyNow }).click();
    await expect(checklist()).toBeHidden();
    const verify = operator.getByRole('dialog', {
      name: shown(copy.verify.title, { name: projectName }),
    });
    // Today in Syria by default, and never a later day.
    await expect(verify.getByLabel(copy.verify.date)).toHaveValue(marketDay());
    await expect(verify.getByLabel(copy.verify.date)).toHaveAttribute('max', marketDay());
    await verify.getByLabel(copy.verify.source).fill(verificationSource);
    await verify.getByRole('button', { name: copy.verify.submit }).click();
    await expect(verify).toBeHidden();

    await expect(lastVerified()).toHaveText(marketDay());
    await expect(header().getByRole('status')).toHaveText(copy.statusChanged.verified);
    await expect(header().getByText(copy.status.draft, { exact: true })).toBeVisible();
    expect(
      await operator.evaluate(
        () => (window as unknown as { e2eSamePage?: boolean }).e2eSamePage === true,
      ),
    ).toBe(true);
  });

  test('FR-DAT-04 BR-08 BR-14 Publish succeeds, and e2e:read-project returns the project and its licensed image', async () => {
    await openProject(projectId);
    await header().getByRole('button', { name: copy.actions.publish, exact: true }).click();
    await expect(header().getByText(copy.status.published, { exact: true })).toBeVisible();
    await expect(header().getByRole('status')).toHaveText(copy.statusChanged.published);
    await expect(header().getByRole('status')).toBeFocused();
    await expect(header().getByRole('button', { name: copy.actions.unpublish })).toBeVisible();
    await expect(
      header().getByRole('button', { name: copy.actions.publish, exact: true }),
    ).toHaveCount(0);

    // What brokers' screens will read, through content's ProjectReadModel (published only).
    const read = readPublishedProject(projectId);
    expect(read.project).not.toBeNull();
    expect(read.project?.id).toBe(projectId);
    expect(read.project?.nameEn).toBe(projectName);
    expect(read.project?.developer.nameEn).toBe(developerName);
    expect(read.project?.district.nameEn).toBe(districtName);
    expect(read.project?.lastVerificationSource).toBe(verificationSource);
    expect(read.media).toHaveLength(1);
    expect(read.media[0]).toMatchObject({
      type: 'image',
      title: imageTitle,
      mimeType: 'image/png',
    });
  });

  test('FR-DAT-01 the developer of a published project cannot be archived, and says why', async () => {
    await operator.goto(`${OPS}/en/developers/${developerId}`);
    await expect(operator.getByRole('heading', { level: 1 })).toHaveText(developerName);
    await operator.getByRole('button', { name: developers.archive }).click();
    const dialog = operator.getByRole('dialog', { name: developers.archiveTitle });
    await dialog.getByRole('button', { name: developers.archive }).click();
    await expect(dialog.getByRole('alert')).toHaveText(en.errors.DEVELOPER_HAS_PUBLISHED_PROJECTS);
    await dialog.getByRole('button', { name: en.dialog.cancel }).click();
    await expect(dialog).toBeHidden();
    await operator.reload();
    await expect(operator.getByRole('button', { name: developers.archive })).toBeVisible();
    await expect(operator.getByRole('button', { name: developers.restore })).toHaveCount(0);
  });

  test('FR-DAT-01 FR-DAT-05 a draft whose developer was archived lists "developer archived" first in the checklist', async () => {
    const otherName = `E2E CP Archived Developer ${stamp}`;
    const otherId = await createDeveloper(otherName);
    draftId = await createProject(`E2E CP Draft ${stamp}`, otherName);

    await operator.goto(`${OPS}/en/developers/${otherId}`);
    await operator.getByRole('button', { name: developers.archive }).click();
    await operator
      .getByRole('dialog', { name: developers.archiveTitle })
      .getByRole('button', { name: developers.archive })
      .click();
    await expect(operator.getByRole('button', { name: developers.restore })).toBeVisible();

    await openProject(draftId);
    await header().getByRole('button', { name: copy.actions.publish, exact: true }).click();
    const items = await checklistItems();
    await expect(items).toHaveCount(3);
    await expect(items.nth(0)).toContainText(copy.publish.blockers.developer_archived);
    await expect(items.nth(1)).toContainText(copy.publish.blockers.licensed_image_missing);
    await expect(items.nth(2)).toContainText(copy.publish.blockers.verification_missing);
    await items
      .nth(0)
      .getByRole('link', { name: shown(copy.publish.fixIn, { tab: copy.tabs.details }) })
      .click();
    await expect(checklist()).toBeHidden();
    await expect(operator).toHaveURL(new RegExp(`/projects/${draftId}\\?tab=details$`));
    await expect(header().getByText(copy.status.draft, { exact: true })).toBeVisible();
  });

  test('FR-ADM-04 an amenity the Platform Admin deactivates on the Reference data screen is not offered to a project that never had it', async () => {
    const reference = en.admin.reference;
    const kept = `E2E CP Kept amenity ${stamp}`;
    const retired = `E2E CP Retired amenity ${stamp}`;
    // Set up through the API; the deactivation below is the step under test.
    await admin.goto(`${OPS}/en`);
    const category = await apiCall(admin, 'post', '/admin/reference/amenity-categories', {
      nameAr: `فئة ${stamp}`,
      nameEn: `E2E CP Category ${stamp}`,
    });
    expect(category.status).toBe(201);
    for (const nameEn of [kept, retired]) {
      const amenity = await apiCall(admin, 'post', '/admin/reference/amenities', {
        nameAr: `مرفق ${nameEn}`,
        nameEn,
        categoryId: category.body.id,
      });
      expect(amenity.status).toBe(201);
    }

    // Both are offered to the draft, which has neither.
    await openProject(draftId, 'amenities');
    await expect(operator.getByLabel(kept, { exact: true })).not.toBeChecked();
    await expect(operator.getByLabel(retired, { exact: true })).not.toBeChecked();

    await admin.goto(`${OPS}/en/reference-data`);
    await admin.getByRole('tab', { name: reference.kinds.amenities, exact: true }).click();
    const table = admin.getByRole('table', { name: reference.kinds.amenities });
    const row = table.locator('tbody tr').filter({ hasText: retired });
    // The whole list is paged on the screen; earlier runs add their own amenities.
    await expect(table.locator('tbody tr').first()).toBeVisible();
    const next = admin
      .getByRole('navigation', { name: en.table.pages })
      .getByRole('button', { name: en.table.next });
    for (let page = 2; (await row.count()) === 0; page += 1) {
      expect(await next.isEnabled(), `${retired} on a page of the list`).toBe(true);
      await next.click();
      await expect(admin.getByRole('navigation', { name: en.table.pages })).toContainText(
        pageOf(page),
      );
    }
    await row.getByRole('button', { name: reference.deactivate }).click();
    await expect(row).toContainText(reference.inactive);
    await expect(row.getByRole('button', { name: reference.activate })).toBeVisible();

    await operator.reload();
    await expect(operator.getByLabel(kept, { exact: true })).toBeVisible();
    await expect(operator.getByText(retired)).toHaveCount(0);
  });

  test('FR-DAT-10 Needs verification lists never-verified projects first, then the oldest verification, page by page', async () => {
    const needs = en.content.needsVerification;
    // Three drafts like the published project, set up through the API; two verified long ago.
    const response = await operator.request.get(`${OPS}/api/v1/content/projects/${projectId}`);
    expect(response.status()).toBe(200);
    const base = (await response.json()) as {
      developer: { id: string };
      district: { id: string };
      location: { lng: number; lat: number };
      stage: string;
      expectedHandover: { quarter: number; year: number } | null;
      ownershipType: string;
    };
    const names = {
      never: `E2E CP Never verified ${stamp}`,
      old400: `E2E CP Verified 400 days ago ${stamp}`,
      old380: `E2E CP Verified 380 days ago ${stamp}`,
    };
    const ids: Record<string, string> = {};
    for (const [key, nameEn] of Object.entries(names)) {
      const created = await apiCall(operator, 'post', '/content/projects', {
        nameAr: `مشروع ${nameEn}`,
        nameEn,
        developerId: base.developer.id,
        districtId: base.district.id,
        location: base.location,
        stage: base.stage,
        expectedHandover: base.expectedHandover,
        ownershipType: base.ownershipType,
      });
      expect(created.status).toBe(201);
      ids[key] = created.body.id as string;
    }
    for (const [key, daysAgo] of [
      ['old400', 400],
      ['old380', 380],
    ] as const) {
      const verified = await apiCall(operator, 'post', `/content/projects/${ids[key]}/verify`, {
        date: marketDay(daysAgo),
        source: 'E2E: an old verification',
      });
      expect(verified.status).toBe(200);
    }

    await operator.goto(`${OPS}/en`);
    await operator.getByRole('link', { name: en.nav.needsVerification }).click();
    await expect(operator.getByRole('heading', { name: needs.title, level: 1 })).toBeVisible();
    const table = operator.getByRole('table', { name: needs.title });
    const rows = table.locator('tbody tr');
    const pager = operator.getByRole('navigation', { name: en.table.pages });
    const next = pager.getByRole('button', { name: en.table.next });
    const seen: { name: string; verified: string; source: string }[] = [];
    for (let page = 1; ; page += 1) {
      await expect(rows.first()).toBeVisible();
      seen.push(
        ...(await rows.evaluateAll((list) =>
          list.map((row) => {
            const cells = (row as HTMLTableRowElement).cells;
            return {
              // A badge is a flex box, so innerText puts its date on a line of its own.
              name: (cells[0]?.innerText ?? '').trim(),
              verified: (cells[4]?.innerText ?? '').replace(/\s+/g, ' ').trim(),
              source: (cells[5]?.innerText ?? '').trim(),
            };
          }),
        )),
      );
      if ((await pager.count()) === 0 || !(await next.isEnabled())) break;
      const first = (await rows.first().textContent()) ?? '';
      // Each page comes from the API (server paging).
      const loaded = operator.waitForResponse(
        (answer) =>
          new URL(answer.url()).pathname === '/api/v1/content/projects/needs-verification' &&
          new URL(answer.url()).searchParams.get('page') === String(page + 1),
      );
      await next.click();
      expect((await loaded).status()).toBe(200);
      await expect(rows.first()).not.toHaveText(first);
      await expect(pager).toContainText(pageOf(page + 1));
    }

    const at = (name: string) => seen.findIndex((row) => row.name === name);
    const [never, old400, old380] = [at(names.never), at(names.old400), at(names.old380)];
    expect(never, `${names.never} is listed`).toBeGreaterThanOrEqual(0);
    expect(old400, `${names.old400} is listed`).toBeGreaterThan(never);
    expect(old380, `${names.old380} is listed after the older one`).toBeGreaterThan(old400);
    // Every row is stale (design phase D3): an amber "Never verified" or "Stale · day" badge, and the
    // source of the last verification beside it.
    const stale = (day: string) => shown(needs.stale, { date: day });
    expect(seen[never]?.verified).toBe(copy.neverVerified);
    expect(seen[never]?.source).toBe('—');
    expect(seen[old400]?.verified).toBe(stale(marketDay(400)));
    expect(seen[old380]?.verified).toBe(stale(marketDay(380)));
    expect(seen[old400]?.source).toBe('E2E: an old verification');
    const badges = table.locator('tbody .reih-badge[data-tone="warning"]');
    await expect(badges).toHaveCount(await rows.count());
    // The project verified today is not stale, so it is not listed.
    expect(at(projectName)).toBe(-1);
    // Every row seen: never verified first, then the days going up.
    const firstDated = seen.findIndex((row) => row.verified !== copy.neverVerified);
    const dated = seen
      .slice(firstDated)
      .map((row) => /\d{4}-\d{2}-\d{2}$/.exec(row.verified)?.[0] ?? '');
    expect(dated.every((day, index) => stale(day) === seen[firstDated + index]?.verified)).toBe(
      true,
    );
    expect(dated).toEqual([...dated].sort());
  });
});
