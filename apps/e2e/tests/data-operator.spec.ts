import {
  type ConsoleMessage,
  expect,
  type Page,
  type Response,
  type Route,
  test,
} from '@playwright/test';
import { messages } from '@reih/i18n';
import { retireCreated, runAll } from './e2e-content';
import {
  apiCall,
  createDataOperator,
  failMapStyle,
  MAP_STYLE_URL,
  OPS,
  PNG,
  shown,
  switchToArabic,
  useLocalMapStyle,
  useRealMapStyle,
  watchMissingMessages,
} from './support';

const en = messages.en;

/**
 * P4.4 parts a and b: the Data Operator's developers, sales contacts, areas and projects screens.
 * The Data Operator comes from the real Staff invitation flow (docs/plans/p4.4.md, rule 11).
 */
test.describe.serial('data operator: developers, sales contacts, areas, projects', () => {
  let operator: Page;
  let admin: Page;
  const stamp = `${Date.now()}`;
  const developerName = `E2E Developer ${stamp}`;
  const governorateName = `E2E Governorate ${stamp}`;
  const districtName = `E2E District ${stamp}`;
  const contactName = `E2E Contact ${stamp}`;
  const projectName = `E2E Project ${stamp}`;
  const amenityName = `E2E Amenity ${stamp}`;
  let projectPath = '';

  test.beforeAll(async ({ browser }) => {
    ({ operator, admin } = await createDataOperator(browser));
  });

  test.afterAll(async () => {
    await runAll(
      () => retireCreated(operator),
      () => operator?.context().close(),
      () => admin?.context().close(),
    );
  });

  /**
   * Narrows the list on screen to one name. The lists page by 20, and every run adds its own rows
   * to the shared dev database, so a new row may land on a later page.
   */
  async function searchFor(text: string, apply: string = en.content.common.apply) {
    const form = operator.getByRole('search');
    await form.getByRole('searchbox').fill(text);
    await form.getByRole('button', { name: apply }).click();
  }

  test("FR-ACC-04 NFR-09 the content screens are the Data Operator's only", async () => {
    const nav = operator.getByRole('navigation', { name: en.nav.main });
    for (const label of [en.nav.projects, en.nav.developers, en.nav.salesContacts, en.nav.areas]) {
      await expect(nav.getByRole('link', { name: label })).toBeVisible();
    }
    await expect(nav.getByRole('link', { name: en.nav.agencies })).toHaveCount(0);
    await operator.goto(`${OPS}/en/agencies`);
    await expect(operator.getByRole('main').getByRole('alert')).toHaveText(en.errors.FORBIDDEN);

    await expect(admin.getByRole('link', { name: en.nav.developers })).toHaveCount(0);
    for (const path of ['projects', 'projects/new', 'developers', 'sales-contacts', 'areas']) {
      await admin.goto(`${OPS}/en/${path}`);
      await expect(admin.getByRole('main').getByRole('alert')).toHaveText(en.errors.FORBIDDEN);
    }
  });

  test('FR-DAT-01 FR-LOC-03 a developer is created, archived and restored', async () => {
    const copy = en.content.developers;
    await operator.goto(`${OPS}/en`);
    await operator.getByRole('link', { name: en.nav.developers }).click();
    await expect(operator.getByRole('heading', { name: copy.title, level: 1 })).toBeVisible();

    await operator.getByRole('button', { name: copy.new }).click();
    const dialog = operator.getByRole('dialog');
    await expect(dialog.getByLabel(en.content.common.nameAr)).toBeFocused();
    // Both names are required (FR-DAT-01); the summary takes the focus (NFR-14).
    await dialog.getByRole('button', { name: copy.create }).click();
    await expect(dialog.getByText(en.validation.summary)).toBeFocused();

    await dialog.getByLabel(en.content.common.nameAr).fill(`مطوّر تجريبي ${stamp}`);
    await dialog.getByLabel(en.content.common.nameEn).fill(developerName);
    await dialog.getByLabel(en.content.common.descriptionEn).fill('Built for the e2e tests.');
    await dialog.getByLabel(copy.website).fill('http://insecure.example');
    await dialog.getByRole('button', { name: copy.create }).click();
    await expect(dialog.getByText(en.validation.invalidFormat)).toBeVisible();
    await dialog.getByLabel(copy.website).fill('https://developer.example');
    await dialog.getByRole('button', { name: copy.create }).click();

    await expect(operator).toHaveURL(new RegExp(`${OPS}/en/developers/[0-9a-f-]{36}$`));
    await expect(operator.getByRole('heading', { level: 1 })).toHaveText(developerName);
    await expect(operator.getByText(copy.noLogo)).toBeVisible();

    await operator.getByRole('button', { name: copy.archive }).click();
    await operator.getByRole('dialog').getByRole('button', { name: copy.archive }).click();
    await expect(operator.getByRole('button', { name: copy.restore })).toBeVisible();
    await operator.getByRole('button', { name: copy.restore }).click();
    await operator.getByRole('dialog').getByRole('button', { name: copy.restore }).click();
    await expect(operator.getByRole('button', { name: copy.archive })).toBeVisible();

    await operator.getByRole('link', { name: copy.back }).click();
    await searchFor(developerName);
    await expect(operator.getByRole('row', { name: new RegExp(developerName) })).toBeVisible();
  });

  test('FR-DAT-03 FR-LOC-04 a governorate and its district, with a center inside Syria', async () => {
    const copy = en.content.areas;
    await operator.getByRole('link', { name: en.nav.areas }).click();
    await expect(operator.getByRole('heading', { name: copy.title, level: 1 })).toBeVisible();
    // FR-LOC-04: Syria is shown as the only market.
    await expect(operator.getByText('Country: Syria')).toBeVisible();

    await operator.getByRole('button', { name: copy.new.governorate }).click();
    const dialog = operator.getByRole('dialog');
    await dialog.getByLabel(en.content.common.nameAr).fill(`محافظة تجريبية ${stamp}`);
    await dialog.getByLabel(en.content.common.nameEn).fill(governorateName);
    // A point outside Syria is refused by the API with its own message, on the center.
    await dialog.getByLabel(copy.lng).fill('70');
    await dialog.getByLabel(copy.lat).fill('33.5');
    await dialog.getByRole('button', { name: copy.create.governorate }).click();
    await expect(dialog.getByText(en.validation.server.outside_market)).toBeVisible();
    await dialog.getByLabel(copy.lng).fill('36.3');
    await dialog.getByRole('button', { name: copy.create.governorate }).click();
    await expect(dialog).toBeHidden();
    await searchFor(governorateName);
    await expect(operator.getByRole('row', { name: new RegExp(governorateName) })).toBeVisible();

    await operator.getByRole('tab', { name: copy.tabs.district, exact: true }).click();
    await operator.getByRole('button', { name: copy.new.district }).click();
    // A district needs its governorate (FR-DAT-03).
    await dialog.getByLabel(en.content.common.nameAr).fill(`حي تجريبي ${stamp}`);
    await dialog.getByLabel(en.content.common.nameEn).fill(districtName);
    await dialog.getByLabel(copy.lng).fill('36.31');
    await dialog.getByLabel(copy.lat).fill('33.52');
    await dialog.getByRole('button', { name: copy.create.district }).click();
    await expect(dialog.getByText(en.validation.required)).toBeVisible();
    await dialog.getByLabel(copy.columns.governorate).selectOption({ label: governorateName });
    await dialog.getByRole('button', { name: copy.create.district }).click();
    await expect(dialog).toBeHidden();
    await searchFor(districtName);
    const row = operator.getByRole('row', { name: new RegExp(districtName) });
    await expect(row).toContainText(governorateName);

    // A governorate with a district is in use: deleting it is refused with its message.
    await operator.getByRole('tab', { name: copy.tabs.governorate, exact: true }).click();
    await searchFor(governorateName);
    await operator
      .getByRole('row', { name: new RegExp(governorateName) })
      .getByRole('button', { name: en.content.common.delete })
      .click();
    await dialog.getByRole('button', { name: en.content.common.delete }).click();
    await expect(dialog.getByRole('alert')).toHaveText(en.errors.AREA_IN_USE);
    await operator.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  });

  test('FR-DAT-02 a sales contact of the developer, with languages checked', async () => {
    const copy = en.content.contacts;
    await operator.getByRole('link', { name: en.nav.salesContacts }).click();
    await expect(operator.getByRole('heading', { name: copy.title, level: 1 })).toBeVisible();

    await operator.getByRole('button', { name: copy.new }).click();
    const dialog = operator.getByRole('dialog');
    await expect(dialog.getByText(copy.form.projectsChooseDeveloper)).toBeVisible();
    await dialog.getByLabel(copy.form.developer).selectOption({ label: developerName });
    await expect(dialog.getByText(copy.form.projectsNone)).toBeVisible();
    await dialog.getByLabel(copy.form.fullName).fill(contactName);
    await dialog.getByLabel(copy.form.title).fill('Sales manager');
    await dialog.getByLabel(copy.form.phone).fill('+963970000032');
    await dialog.getByLabel(copy.form.languages).fill('ar, english');
    await dialog.getByRole('button', { name: copy.create }).click();
    await expect(dialog.getByText(en.validation.invalidFormat)).toBeVisible();

    await dialog.getByLabel(copy.form.languages).fill('ar, en');
    await dialog.getByRole('button', { name: copy.create }).click();
    await expect(dialog).toBeHidden();
    await searchFor(contactName);
    const row = operator.getByRole('row', { name: new RegExp(contactName) });
    await expect(row).toContainText(developerName);
    await expect(row).toContainText('ar, en');

    await row.getByRole('button', { name: en.content.common.deactivate }).click();
    await expect(row).toContainText(en.content.common.inactive);
  });

  // ---------------------------------------------------------------- projects (P4.4 part b)

  const projectCopy = en.content.projects;
  /** The map's container, named for screen readers. */
  const projectMap = () => operator.getByRole('group', { name: projectCopy.locationMap });
  const mapReady = () => expect(operator.getByText(en.map.clickHint)).toBeVisible();
  const marker = () => operator.locator('.maplibregl-marker');

  test('FR-DAT-04 a project is created from the screens and starts as a draft', async () => {
    await useLocalMapStyle(operator);
    await operator.goto(`${OPS}/en`);
    // The list is paged by the API (server paging of the DataTable).
    const listRequest = operator.waitForRequest(
      (request) => new URL(request.url()).pathname === '/api/v1/content/projects',
    );
    await operator.getByRole('link', { name: en.nav.projects }).click();
    await expect(
      operator.getByRole('heading', { name: projectCopy.title, level: 1 }),
    ).toBeVisible();
    const query = new URL((await listRequest).url()).searchParams;
    expect([query.get('page'), query.get('pageSize')]).toEqual(['1', '20']);

    await operator.getByRole('link', { name: projectCopy.new }).click();
    await expect(operator).toHaveURL(`${OPS}/en/projects/new`);
    await expect(
      operator.getByRole('heading', { name: projectCopy.newTitle, level: 1 }),
    ).toBeVisible();
    // Required fields are named before anything is sent (FR-DAT-04).
    await operator.getByRole('button', { name: projectCopy.create }).click();
    await expect(operator.getByText(en.validation.summary)).toBeFocused();

    await operator.getByLabel(en.content.common.nameAr).fill(`مشروع تجريبي ${stamp}`);
    await operator.getByLabel(en.content.common.nameEn).fill(projectName);
    await operator.getByLabel(projectCopy.columns.developer).selectOption({ label: developerName });
    await operator
      .getByLabel(projectCopy.columns.district)
      .selectOption({ label: `${districtName} — ${governorateName}` });
    await operator
      .getByLabel(projectCopy.columns.stage)
      .selectOption({ label: projectCopy.stage.under_construction });
    await operator.getByLabel(projectCopy.quarter).selectOption({ label: 'Q3' });
    await operator.getByLabel(projectCopy.year).fill('2029');
    await operator.getByLabel(projectCopy.serviceCharge).fill('15.50');

    // The location by a click on the map (a local style: no network needed).
    await mapReady();
    await expect(marker()).toHaveCount(0);
    await projectMap().click();
    await expect(marker()).toHaveCount(1);
    const lng = Number(await operator.getByLabel(projectCopy.lng).inputValue());
    const lat = Number(await operator.getByLabel(projectCopy.lat).inputValue());
    // The map opens on Damascus, so its middle is in the city.
    expect(lng).toBeGreaterThan(36.1);
    expect(lng).toBeLessThan(36.5);
    expect(lat).toBeGreaterThan(33.4);
    expect(lat).toBeLessThan(33.7);

    await operator.getByRole('button', { name: projectCopy.create }).click();
    await expect(operator).toHaveURL(new RegExp(`${OPS}/en/projects/[0-9a-f-]{36}$`));
    projectPath = new URL(operator.url()).pathname.replace(/^\/en/, '');
    await expect(operator.getByRole('heading', { level: 1 })).toHaveText(projectName);
    // FR-DAT-04: a new project is always a draft.
    await expect(
      operator
        .getByRole('region', { name: en.content.common.status })
        .getByText(projectCopy.status.draft, { exact: true }),
    ).toBeVisible();
    await expect(operator.getByLabel(projectCopy.lng)).toHaveValue(String(lng));

    // The location typed in the fields moves the marker and is stored.
    await operator.getByLabel(projectCopy.lng).fill('36.2919');
    await operator.getByLabel(projectCopy.lat).fill('33.5132');
    await expect(marker()).toHaveCount(1);
    await operator.getByRole('button', { name: en.content.common.save }).click();
    await expect(operator.getByText(projectCopy.saved)).toBeVisible();
    await operator.reload();
    await expect(operator.getByLabel(projectCopy.lng)).toHaveValue('36.2919');
    await expect(operator.getByLabel(projectCopy.lat)).toHaveValue('33.5132');

    await operator.getByRole('link', { name: projectCopy.back }).click();
    await operator.getByLabel(projectCopy.search).fill(projectName);
    await operator.getByRole('button', { name: en.content.common.apply }).click();
    const row = operator.getByRole('row', { name: new RegExp(projectName) });
    await expect(row).toContainText(projectCopy.status.draft);
    await expect(row).toContainText(developerName);
  });

  test('FR-DAT-04 the map starts its worker from a file the app serves, with no console error', async () => {
    // MapLibre's own worker address pointed at a file Next does not serve (docs/decisions.md,
    // 2026-12-05): the worker answered 404 and the console said "Worker failed to load".
    await useLocalMapStyle(operator);
    const workerErrors: string[] = [];
    const onConsole = (message: ConsoleMessage) => {
      if (/worker/i.test(message.text())) workerErrors.push(message.text());
    };
    const workerScripts: number[] = [];
    const onResponse = (response: Response) => {
      if (/maplibre-gl-worker[^/]*\.mjs$/.test(new URL(response.url()).pathname)) {
        workerScripts.push(response.status());
      }
    };
    operator.on('console', onConsole);
    operator.on('response', onResponse);
    await operator.goto(`${OPS}/en${projectPath}?tab=details`);
    await mapReady();
    await expect(marker()).toHaveCount(1);
    await expect.poll(() => workerScripts, { timeout: 10_000 }).toContain(200);
    operator.off('console', onConsole);
    operator.off('response', onResponse);
    expect(workerErrors).toEqual([]);
  });

  test('NFR-12 FR-DAT-04 when the map cannot load, it says so with Retry and the fields still work', async () => {
    await failMapStyle(operator);
    await operator.goto(`${OPS}/en${projectPath}?tab=details`);
    const alert = operator.getByRole('alert').filter({ hasText: en.map.error });
    await expect(alert).toBeVisible();
    await operator.getByLabel(projectCopy.lng).fill('36.25');
    await operator.getByLabel(projectCopy.lat).fill('33.5');
    await operator.getByRole('button', { name: en.content.common.save }).click();
    await expect(operator.getByText(projectCopy.saved)).toBeVisible();

    await useLocalMapStyle(operator);
    await alert.getByRole('button', { name: en.map.retry }).click();
    await mapReady();
    await expect(marker()).toHaveCount(1);
  });

  test('NFR-15 the map credits its data, uncollapsed, from the real OpenFreeMap style', async () => {
    await useRealMapStyle(operator);
    // A clear cause when the network is the problem, not a generic timeout.
    let reachable: string | null = null;
    try {
      const response = await operator.request.get(MAP_STYLE_URL, { timeout: 15_000 });
      if (!response.ok()) reachable = `it answered HTTP ${response.status()}`;
    } catch (error) {
      reachable = `the request failed: ${(error as Error).message.split('\n')[0]}`;
    }
    if (reachable !== null) {
      throw new Error(
        `NETWORK: ${MAP_STYLE_URL} could not be reached from this machine (${reachable}). ` +
          'This one check needs the real style; the other map tests use a local style.',
      );
    }

    await operator.goto(`${OPS}/en${projectPath}?tab=details`);
    const attribution = operator.locator('.maplibregl-ctrl-attrib-inner');
    await expect(attribution).toContainText('OpenStreetMap', { timeout: 30_000 });
    await expect(operator.locator('.maplibregl-compact')).toHaveCount(0);
    const text = (await attribution.innerText()).replace(/\s+/g, ' ').trim();
    test.info().annotations.push({ type: 'map attribution', description: text });
    console.log(`MAP_ATTRIBUTION ${text}`);
    await useLocalMapStyle(operator);
  });

  test('P4.4 rule 3 maplibre-gl is downloaded only by a page that shows a map', async () => {
    await useLocalMapStyle(operator);
    // A string only maplibre-gl's own code carries (its attribution control's class).
    const SIGNATURE = 'maplibregl-ctrl-attrib-inner';
    const scripts: { url: string; body: Promise<string | null> }[] = [];
    const collect = (response: import('@playwright/test').Response) => {
      if (response.request().resourceType() !== 'script') return;
      // Read at once, while the page still holds the body; a body that never ends is reported.
      const body = Promise.race([
        response.text().catch(() => null),
        new Promise<null>((done) => setTimeout(() => done(null), 15_000)),
      ]);
      scripts.push({ url: response.url(), body });
    };
    const carriers = async () => {
      const found: string[] = [];
      const unread: string[] = [];
      for (const script of scripts) {
        const body = await script.body;
        if (body === null) unread.push(script.url);
        else if (body.includes(SIGNATURE)) found.push(script.url);
      }
      return { found, unread };
    };
    operator.on('response', collect);
    try {
      // A full load of a page without a map: none of its scripts is maplibre-gl.
      await operator.goto(`${OPS}/en/developers`);
      await expect(
        operator.getByRole('heading', { name: en.content.developers.title, level: 1 }),
      ).toBeVisible();
      await expect(operator.getByRole('table')).toBeVisible();
      await operator.waitForLoadState('load');
      expect(scripts.length, 'the page loaded scripts').toBeGreaterThan(0);
      const page = await carriers();
      const scriptsWithoutMap = scripts.length;
      expect(page.unread, 'every script of the page could be read').toEqual([]);
      expect(page.found, 'scripts of a page without a map that carry maplibre-gl').toEqual([]);

      // Control: the same check finds maplibre-gl once a map is shown.
      scripts.length = 0;
      await operator.goto(`${OPS}/en/projects/new`);
      await mapReady();
      const withMap = await carriers();
      expect(withMap.found.length, 'a script carrying maplibre-gl').toBeGreaterThan(0);
      console.log(
        `MAPLIBRE_CHECK without map: ${page.found.length} of ${scriptsWithoutMap} scripts; ` +
          `with map: ${withMap.found.map((url) => new URL(url).pathname).join(', ')}`,
      );
    } finally {
      operator.off('response', collect);
    }
  });

  test('FR-DAT-04 FR-ADM-04 amenities are saved; a deactivated one stays, marked, and cannot be chosen again', async () => {
    // The Platform Admin's reference data, set up through the API (FR-ADM-04 has its own tests).
    await admin.goto(`${OPS}/en`);
    const category = await apiCall(admin, 'post', '/admin/reference/amenity-categories', {
      nameAr: `فئة ${stamp}`,
      nameEn: `E2E Category ${stamp}`,
    });
    expect(category.status).toBe(201);
    const amenity = await apiCall(admin, 'post', '/admin/reference/amenities', {
      nameAr: `مرفق ${stamp}`,
      nameEn: amenityName,
      categoryId: category.body.id,
    });
    expect(amenity.status).toBe(201);

    await operator.goto(`${OPS}/en${projectPath}?tab=amenities`);
    await expect(operator.getByRole('tab', { name: projectCopy.tabs.amenities })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await operator.getByLabel(amenityName, { exact: true }).check();
    await operator.getByRole('button', { name: projectCopy.amenities.save }).click();
    await expect(operator.getByText(projectCopy.amenities.saved)).toBeVisible();

    const off = await apiCall(admin, 'patch', `/admin/reference/amenities/${amenity.body.id}`, {
      isActive: false,
    });
    expect(off.status).toBe(200);

    await operator.reload();
    const marked = operator.getByLabel(`${amenityName} ${projectCopy.amenities.deactivated}`, {
      exact: true,
    });
    await expect(marked).toBeChecked();
    await expect(marked).toBeEnabled();
    await expect(operator.getByText(projectCopy.amenities.deactivatedHint)).toBeVisible();
    // Unchecked, it cannot be checked again.
    await marked.uncheck();
    await expect(marked).toBeDisabled();
    await operator.reload();
    await expect(marked).toBeChecked();
  });

  test('FR-DAT-06 BR-14 files are uploaded from the Media tab, reordered, edited and deleted', async () => {
    const media = projectCopy.media;
    const lobby = `E2E Lobby ${stamp}`;
    const pool = `E2E Pool ${stamp}`;
    const list = operator.getByRole('table', { name: media.listTitle });
    const rows = list.locator('tbody tr');
    const upload = async (title: string, file: { name: string; mimeType: string }) => {
      await operator.getByLabel(media.fields.title).fill(title);
      await operator.getByLabel(media.fields.sourceNote).fill('Own photo of the show apartment');
      await operator.getByLabel(media.fields.licenseNote).fill('Self-produced, all rights held');
      await operator
        .getByLabel(media.fields.file, { exact: true })
        .setInputFiles({ ...file, buffer: PNG });
      await operator.getByRole('button', { name: media.upload, exact: true }).click();
    };

    await operator.goto(`${OPS}/en${projectPath}?tab=media`);
    await expect(operator.getByRole('tab', { selected: true })).toHaveText(projectCopy.tabs.media);
    await expect(operator.getByText(media.empty)).toBeVisible();

    // The browser's quick check: a PDF is not an image, and nothing is sent.
    let posts = 0;
    const countPosts = (request: { method: () => string; url: () => string }) => {
      if (request.method() === 'POST' && request.url().endsWith(`/content${projectPath}/media`)) {
        posts += 1;
      }
    };
    operator.on('request', countPosts);
    await upload(lobby, { name: 'plan.pdf', mimeType: 'application/pdf' });
    await expect(operator.getByText(media.fileProblem.wrongType)).toBeVisible();
    expect(posts).toBe(0);

    await upload(lobby, { name: 'lobby.png', mimeType: 'image/png' });
    await expect(operator.getByRole('status').filter({ hasText: lobby })).toBeVisible();
    await upload(pool, { name: 'pool.png', mimeType: 'image/png' });
    await expect(operator.getByRole('status').filter({ hasText: pool })).toBeVisible();
    expect(posts).toBe(2);
    operator.off('request', countPosts);
    // Both without an order (0): shown by upload time.
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0)).toContainText(lobby);
    await expect(rows.nth(1)).toContainText(pool);
    // The source and license notes go with the file (BR-14).
    await expect(rows.nth(0)).toContainText('Self-produced, all rights held');

    // Cancel while the upload is held: a neutral status, and nothing new in the list.
    // Only this route is removed afterwards: the page keeps the local map style of earlier tests.
    const uploadsPath = `**/api/v1/content${projectPath}/media`;
    const holdUpload = async (route: Route) => {
      await new Promise((resolve) => setTimeout(resolve, 5_000));
      await route.continue().catch(() => undefined);
    };
    await operator.route(uploadsPath, holdUpload);
    await upload(`E2E Cancelled ${stamp}`, { name: 'cancelled.png', mimeType: 'image/png' });
    await expect(operator.getByText(media.uploading)).toBeVisible();
    await operator.getByRole('button', { name: media.cancel }).click();
    const cancelled = operator
      .getByRole('status')
      .filter({ hasText: en.clientErrors.UPLOAD_CANCELLED });
    await expect(cancelled).toBeVisible();
    await expect(cancelled).toHaveAttribute('data-tone', 'info');
    await operator.unroute(uploadsPath, holdUpload);
    await operator.reload();
    await expect(rows).toHaveCount(2);

    // Move down: with shared orders the list is numbered again, and the focus follows the file.
    await rows.nth(0).getByRole('button', { name: media.moveDown }).click();
    await expect(rows.nth(0)).toContainText(pool);
    await expect(rows.nth(1)).toContainText(lobby);
    await expect(rows.nth(1).getByRole('button', { name: media.moveUp })).toBeFocused();
    await expect(rows.nth(0).getByRole('cell').first()).toHaveText('0');
    await expect(rows.nth(1).getByRole('cell').first()).toHaveText('1');
    await expect(rows.nth(0).getByRole('button', { name: media.moveUp })).toBeDisabled();
    await expect(rows.nth(1).getByRole('button', { name: media.moveDown })).toBeDisabled();

    // Edit in a dialog; the type stays.
    await rows.nth(0).getByRole('button', { name: en.content.common.edit }).click();
    const dialog = operator.getByRole('dialog');
    await expect(dialog.getByLabel(media.fields.title)).toHaveValue(pool);
    await dialog.getByLabel(media.fields.title).fill(`${pool} deck`);
    await dialog.getByRole('button', { name: en.content.common.save }).click();
    await expect(dialog).toBeHidden();
    await expect(rows.nth(0)).toContainText(`${pool} deck`);

    // Delete behind a confirmation.
    await rows.nth(1).getByRole('button', { name: en.content.common.delete }).click();
    await operator
      .getByRole('dialog')
      .getByRole('button', { name: en.content.common.delete })
      .click();
    await expect(rows).toHaveCount(1);
    await expect(list).not.toContainText(lobby);
  });

  test('FR-DAT-07 BR-02 a plan of 33.33 + 33.33 + 33.34 shows 100.00 and saves; defaults and the refused delete', async () => {
    const plans = projectCopy.plans;
    const first = `E2E 33/33/34 ${stamp}`;
    const second = `E2E Full payment ${stamp}`;
    const rows = operator.getByRole('table', { name: plans.title }).locator('tbody tr');
    const editor = operator.getByRole('dialog');
    const milestone = (n: number) =>
      editor.getByRole('group', { name: shown(plans.milestone, { n }) });
    const fillMilestone = async (
      n: number,
      labelEn: string,
      labelAr: string,
      percentage: string,
      timing: string,
    ) => {
      const row = milestone(n);
      await row.getByLabel(plans.fields.labelAr).fill(labelAr);
      await row.getByLabel(plans.fields.labelEn).fill(labelEn);
      await row.getByLabel(plans.fields.percentage).fill(percentage);
      await row.getByLabel(plans.fields.timing).selectOption(timing);
    };
    const total = (key: 'totalComplete' | 'totalIncomplete', value: string) =>
      editor.getByText(shown(plans[key], { total: value }));
    let writes = 0;
    const countWrites = (request: { method: () => string; url: () => string }) => {
      if (
        request.method() === 'POST' &&
        request.url().endsWith(`/content${projectPath}/payment-plans`)
      ) {
        writes += 1;
      }
    };

    await operator.goto(`${OPS}/en${projectPath}?tab=plans`);
    await expect(operator.getByRole('tab', { selected: true })).toHaveText(projectCopy.tabs.plans);
    await expect(operator.getByText(plans.empty)).toBeVisible();

    await operator.getByRole('button', { name: plans.new }).click();
    await editor.getByLabel(plans.fields.name).fill(first);
    await fillMilestone(1, 'On booking', 'عند الحجز', '33.33', 'on_booking');
    await editor.getByRole('button', { name: plans.addMilestone }).click();
    await fillMilestone(2, 'Half built', 'نصف البناء', '33.33', 'construction_stage');
    await milestone(2).getByLabel(plans.fields.constructionPct).fill('50');
    await editor.getByRole('button', { name: plans.addMilestone }).click();
    // The live total, in hundredths: 33.33 + 33.33 is 66.66, never 66.66000000000001.
    await expect(total('totalIncomplete', '66.66')).toBeVisible();
    await fillMilestone(3, 'On handover', 'عند التسليم', '33.33', 'on_handover');
    await expect(total('totalIncomplete', '99.99')).toBeVisible();

    // A total other than 100.00 is not sent, and says why.
    operator.on('request', countWrites);
    await editor.getByRole('button', { name: plans.save }).click();
    await expect(editor.getByText(en.validation.server.total_not_100)).toBeVisible();
    expect(writes).toBe(0);

    await milestone(3).getByLabel(plans.fields.percentage).fill('33.34');
    await expect(total('totalComplete', '100.00')).toBeVisible();
    await expect(editor.getByText(en.validation.server.total_not_100)).toBeHidden();
    await editor.getByRole('button', { name: plans.save }).click();
    await expect(editor).toBeHidden();
    expect(writes).toBe(1);
    operator.off('request', countWrites);
    await expect(operator.getByText(shown(plans.created, { name: first }))).toBeVisible();
    // The first plan is the default; its milestones are listed in order with their timing.
    await expect(rows).toHaveCount(1);
    await expect(rows.nth(0)).toContainText(plans.default);
    await expect(rows.nth(0)).toContainText('33.34% On handover');
    await expect(rows.nth(0)).toContainText(
      shown(plans.timing.constructionStageValue, { pct: 50 }),
    );

    await operator.getByRole('button', { name: plans.new }).click();
    await editor.getByLabel(plans.fields.name).fill(second);
    await fillMilestone(1, 'In full', 'كامل المبلغ', '100', 'on_booking');
    await editor.getByRole('button', { name: plans.save }).click();
    await expect(editor).toBeHidden();
    await expect(rows).toHaveCount(2);
    const firstRow = rows.filter({ hasText: first });
    const secondRow = rows.filter({ hasText: second });
    await expect(secondRow).not.toContainText(plans.default);

    // The default plan cannot be deleted while another plan exists.
    await firstRow.getByRole('button', { name: en.content.common.delete }).click();
    await editor.getByRole('button', { name: en.content.common.delete }).click();
    await expect(editor.getByText(en.errors.DEFAULT_PLAN_REQUIRED)).toBeVisible();
    await editor.getByRole('button', { name: en.dialog.cancel }).click();
    await expect(rows).toHaveCount(2);

    await secondRow.getByRole('button', { name: plans.makeDefault }).click();
    await expect(operator.getByText(shown(plans.defaultSet, { name: second }))).toBeVisible();
    await expect(secondRow).toContainText(plans.default);
    await expect(firstRow).not.toContainText(plans.default);
    await expect(firstRow.getByRole('button', { name: plans.makeDefault })).toBeVisible();
    // The default comes first.
    await expect(rows.nth(0)).toContainText(second);
  });

  test('FR-DAT-08 FR-DAT-09 BR-16 units: a price edited in its row and a status change land in the history "by you"', async () => {
    const units = projectCopy.units;
    const typeName = `E2E Type ${stamp}`;
    const layoutName = `E2E Layout ${stamp}`;
    // The Platform Admin's reference data, set up through the API (FR-ADM-04 has its own tests).
    await admin.goto(`${OPS}/en`);
    const type = await apiCall(admin, 'post', '/admin/reference/property-types', {
      code: `e2e_type_${stamp}`,
      nameAr: `نوع ${stamp}`,
      nameEn: typeName,
    });
    expect(type.status).toBe(201);
    const layout = await apiCall(admin, 'post', '/admin/reference/layouts', {
      code: `e2e_layout_${stamp}`,
      nameAr: `تصميم ${stamp}`,
      nameEn: layoutName,
      bedrooms: 2,
    });
    expect(layout.status).toBe(201);

    const rows = operator.getByRole('table', { name: units.title }).locator('tbody tr');
    const row = (unit: string) => rows.filter({ hasText: unit });
    const dialog = operator.getByRole('dialog');
    const create = async (unit: string, floor: string, price: string, status = 'available') => {
      await operator.getByRole('button', { name: units.new }).click();
      await dialog.getByLabel(units.fields.unitNumber, { exact: true }).fill(unit);
      await dialog
        .getByLabel(units.fields.propertyTypeId, { exact: true })
        .selectOption({ label: typeName });
      await dialog
        .getByLabel(units.fields.layoutId, { exact: true })
        .selectOption({ label: layoutName });
      await dialog.getByLabel(units.fields.internalAreaSqm, { exact: true }).fill('85.5');
      await dialog.getByLabel(units.fields.floorLabel, { exact: true }).fill(floor);
      await dialog.getByLabel(units.fields.priceSyp, { exact: true }).fill(price);
      await dialog.getByLabel(units.fields.status, { exact: true }).selectOption(status);
      await dialog.getByRole('button', { name: units.create }).click();
      await expect(dialog).toBeHidden();
      await expect(row(unit)).toHaveCount(1);
    };
    const openHistory = async (unit: string) => {
      await row(unit).getByRole('button', { name: units.history.open }).click();
      await expect(
        dialog.getByRole('heading', { name: shown(units.history.title, { unit }) }),
      ).toBeVisible();
      return dialog.getByRole('table', { name: units.history.caption }).locator('tbody tr');
    };
    let patches = 0;
    const countPatches = (request: { method: () => string; url: () => string }) => {
      if (request.method() === 'PATCH' && request.url().includes(`/content${projectPath}/units/`)) {
        patches += 1;
      }
    };

    await operator.goto(`${OPS}/en${projectPath}?tab=units`);
    await expect(operator.getByRole('tab', { selected: true })).toHaveText(projectCopy.tabs.units);
    await expect(operator.getByText(units.empty)).toBeVisible();
    await create('E2E-101', '1', '1250000');
    await create('E2E-102', '1', '1400000.5');
    // A price is required unless the unit is on request (docs/decisions.md 2026-11-14, Q4).
    await create('E2E-201', '2', '', 'on_request');
    await expect(rows).toHaveCount(3);
    // SYP in whole pounds from the decimal string, rounded half up, never through a float (BR-03).
    await expect(row('E2E-101')).toContainText('SYP 1,250,000');
    await expect(row('E2E-102')).toContainText('SYP 1,400,001');
    await expect(row('E2E-201')).toContainText(units.noPrice);
    await expect(row('E2E-101')).toContainText(typeName);

    // Esc cancels the inline edit and sends nothing.
    operator.on('request', countPatches);
    await row('E2E-101').getByRole('button', { name: units.editPrice }).click();
    const priceField = operator.getByLabel(shown(units.priceOf, { unit: 'E2E-101' }));
    await expect(priceField).toBeFocused();
    await priceField.fill('999');
    await priceField.press('Escape');
    await expect(priceField).toBeHidden();
    await expect(row('E2E-101').getByRole('button', { name: units.editPrice })).toBeFocused();
    await expect(row('E2E-101')).toContainText('SYP 1,250,000');
    expect(patches).toBe(0);
    // A price cannot be removed once set: said at once, nothing sent.
    await row('E2E-101').getByRole('button', { name: units.editPrice }).click();
    await priceField.fill('');
    await priceField.press('Enter');
    await expect(row('E2E-101').getByRole('alert')).toHaveText(units.priceCannotClear);
    await priceField.press('Escape');
    expect(patches).toBe(0);

    // Enter saves, and the history names the change "you".
    await row('E2E-101').getByRole('button', { name: units.editPrice }).click();
    await priceField.fill('1300000');
    await priceField.press('Enter');
    await expect(row('E2E-101')).toContainText('SYP 1,300,000');
    expect(patches).toBe(1);
    let history = await openHistory('E2E-101');
    await expect(history).toHaveCount(1);
    await expect(history.nth(0)).toContainText(units.history.fields.price);
    await expect(history.nth(0)).toContainText('SYP 1,250,000');
    await expect(history.nth(0)).toContainText('SYP 1,300,000');
    await expect(history.nth(0)).toContainText(units.history.you);
    await dialog.getByRole('button', { name: en.dialog.close }).click();
    await expect(dialog).toBeHidden();

    // A status change is saved at once and lands in the history too.
    await row('E2E-102')
      .getByLabel(shown(units.statusOf, { unit: 'E2E-102' }))
      .selectOption('reserved');
    await expect.poll(() => patches).toBe(2);
    history = await openHistory('E2E-102');
    await expect(history).toHaveCount(1);
    await expect(history.nth(0)).toContainText(units.history.fields.status);
    await expect(history.nth(0)).toContainText(`${units.status.available}`);
    await expect(history.nth(0)).toContainText(`${units.status.reserved}`);
    await expect(history.nth(0)).toContainText(units.history.you);
    await operator.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    operator.off('request', countPatches);

    // A unit with history cannot be deleted (UNIT_IN_USE); one without, of a never published
    // project, can.
    await row('E2E-101').getByRole('button', { name: en.content.common.delete }).click();
    await dialog.getByRole('button', { name: en.content.common.delete }).click();
    await expect(dialog.getByText(en.errors.UNIT_IN_USE)).toBeVisible();
    await dialog.getByRole('button', { name: en.dialog.cancel }).click();
    await row('E2E-201').getByRole('button', { name: en.content.common.delete }).click();
    await dialog.getByRole('button', { name: en.content.common.delete }).click();
    await expect(dialog).toBeHidden();
    await expect(rows).toHaveCount(2);

    // FR-ADM-04: a layout deactivated later stays on the unit, by name and marked, through include.
    const off = await apiCall(admin, 'patch', `/admin/reference/layouts/${layout.body.id}`, {
      isActive: false,
    });
    expect(off.status).toBe(200);
    await operator.reload();
    const marked = `${layoutName} ${units.deactivated}`;
    await expect(row('E2E-102')).toContainText(marked);
    await row('E2E-102').getByRole('button', { name: en.content.common.edit, exact: true }).click();
    const layoutSelect = dialog.getByLabel(units.fields.layoutId, { exact: true });
    await expect(layoutSelect.locator('option:checked')).toHaveText(marked);
    await expect(dialog.getByLabel(units.fields.unitNumber, { exact: true })).toHaveValue(
      'E2E-102',
    );
    await dialog.getByRole('button', { name: en.dialog.cancel }).click();
    await expect(dialog).toBeHidden();
  });

  test('FR-DAT-04 an archived project is read-only, and Restore makes it an editable draft again', async () => {
    // Archived with the header's Archive button, behind its confirmation (FR-DAT-04).
    await operator.goto(`${OPS}/en${projectPath}?tab=details`);
    const header = operator.getByRole('region', { name: en.content.common.status });
    await header.getByRole('button', { name: projectCopy.actions.archive }).click();
    await operator
      .getByRole('dialog', { name: projectCopy.archiveTitle })
      .getByRole('button', { name: projectCopy.actions.archive })
      .click();
    await expect(header.getByText(projectCopy.status.archived, { exact: true })).toBeVisible();
    await expect(header.getByRole('status')).toHaveText(projectCopy.statusChanged.archived);

    await operator.reload();
    await expect(header.getByText(projectCopy.status.archived, { exact: true })).toBeVisible();
    await expect(operator.getByText(projectCopy.archivedNotice)).toBeVisible();
    await expect(operator.getByLabel(en.content.common.nameEn)).toBeDisabled();
    await expect(operator.getByRole('button', { name: en.content.common.save })).toBeDisabled();
    await expect(operator.getByText(en.map.readOnly)).toBeVisible();
    await operator.getByRole('tab', { name: projectCopy.tabs.amenities }).click();
    await expect(operator).toHaveURL(/\?tab=amenities$/);
    await expect(operator.getByRole('button', { name: projectCopy.amenities.save })).toBeDisabled();
    // Media: the files stay visible; upload, reorder, edit and delete are gone.
    await operator.getByRole('tab', { name: projectCopy.tabs.media }).click();
    await expect(operator).toHaveURL(/\?tab=media$/);
    await expect(operator.getByText(projectCopy.media.readOnly)).toBeVisible();
    await expect(
      operator.getByRole('table', { name: projectCopy.media.listTitle }).getByRole('link'),
    ).toHaveCount(1);
    for (const name of [
      projectCopy.media.upload,
      projectCopy.media.moveUp,
      projectCopy.media.moveDown,
      en.content.common.edit,
      en.content.common.delete,
    ]) {
      await expect(operator.getByRole('button', { name, exact: true })).toHaveCount(0);
    }
    // Payment plans: both plans and the default badge stay; nothing can be created or changed.
    await operator.getByRole('tab', { name: projectCopy.tabs.plans }).click();
    await expect(operator).toHaveURL(/\?tab=plans$/);
    await expect(operator.getByText(projectCopy.plans.readOnly)).toBeVisible();
    const planRows = operator
      .getByRole('table', { name: projectCopy.plans.title })
      .locator('tbody tr');
    await expect(planRows).toHaveCount(2);
    await expect(planRows.nth(0)).toContainText(projectCopy.plans.default);
    for (const name of [
      projectCopy.plans.new,
      projectCopy.plans.makeDefault,
      en.content.common.edit,
      en.content.common.delete,
    ]) {
      await expect(operator.getByRole('button', { name, exact: true })).toHaveCount(0);
    }
    // Units: shown with no change at all, and History still opens and closes.
    const units = projectCopy.units;
    await operator.getByRole('tab', { name: projectCopy.tabs.units }).click();
    await expect(operator).toHaveURL(/\?tab=units$/);
    await expect(operator.getByText(units.readOnly)).toBeVisible();
    const unitTable = operator.getByRole('table', { name: units.title });
    await expect(unitTable.locator('tbody tr')).toHaveCount(2);
    await expect(unitTable.getByRole('combobox')).toHaveCount(0);
    for (const name of [
      units.new,
      units.editPrice,
      en.content.common.edit,
      en.content.common.delete,
    ]) {
      await expect(operator.getByRole('button', { name })).toHaveCount(0);
    }
    await unitTable
      .locator('tbody tr')
      .filter({ hasText: 'E2E-101' })
      .getByRole('button', { name: units.history.open })
      .click();
    const historyDialog = operator.getByRole('dialog');
    await expect(
      historyDialog.getByRole('table', { name: units.history.caption }).locator('tbody tr'),
    ).toHaveCount(1);
    await historyDialog.getByRole('button', { name: en.dialog.close }).click();
    await expect(historyDialog).toBeHidden();
    await operator.getByRole('tab', { name: projectCopy.tabs.amenities }).click();

    await header.getByRole('button', { name: projectCopy.restore }).click();
    await operator.getByRole('dialog').getByRole('button', { name: projectCopy.restore }).click();
    await expect(header.getByText(projectCopy.status.draft, { exact: true })).toBeVisible();
    await expect(header.getByRole('button', { name: projectCopy.restore })).toHaveCount(0);
    await expect(operator.getByRole('button', { name: projectCopy.amenities.save })).toBeEnabled();
    await operator.getByRole('tab', { name: projectCopy.tabs.details }).click();
    await expect(operator.getByLabel(en.content.common.nameEn)).toBeEnabled();
  });

  test('FR-DAT-04 FR-ADM-04 an archived developer and a deactivated district stay on the project, marked', async () => {
    await operator.goto(`${OPS}/en${projectPath}?tab=details`);
    const read = await operator.request.get(`${OPS}/api/v1/content${projectPath}`);
    expect(read.status()).toBe(200);
    const project = (await read.json()) as { developer: { id: string }; district: { id: string } };
    const developerPath = `/content/developers/${project.developer.id}`;
    const districtPath = `/content/areas/${project.district.id}`;
    expect((await apiCall(operator, 'patch', developerPath, { status: 'archived' })).status).toBe(
      200,
    );
    expect((await apiCall(operator, 'patch', districtPath, { isActive: false })).status).toBe(200);
    try {
      await operator.reload();
      await expect(
        operator.getByLabel(projectCopy.columns.developer).locator('option:checked'),
      ).toHaveText(`${developerName} ${projectCopy.archivedMark}`);
      await expect(
        operator.getByLabel(projectCopy.columns.district).locator('option:checked'),
      ).toHaveText(`${districtName} — ${governorateName} ${projectCopy.inactiveMark}`);
      // Kept on the project: the form still saves with them (Q7 of P4.2).
      await operator.getByRole('button', { name: en.content.common.save }).click();
      await expect(operator.getByText(projectCopy.saved)).toBeVisible();

      // A new project is never offered them.
      await operator.goto(`${OPS}/en/projects/new`);
      // Once both lists have loaded (more than the "Choose…" option).
      for (const label of [projectCopy.columns.developer, projectCopy.columns.district]) {
        await expect
          .poll(() => operator.getByLabel(label).locator('option').count())
          .toBeGreaterThan(1);
      }
      await expect(
        operator
          .getByLabel(projectCopy.columns.developer)
          .getByRole('option', { name: developerName }),
      ).toHaveCount(0);
      await expect(
        operator
          .getByLabel(projectCopy.columns.district)
          .getByRole('option', { name: new RegExp(districtName) }),
      ).toHaveCount(0);
    } finally {
      await apiCall(operator, 'patch', developerPath, { status: 'active' });
      await apiCall(operator, 'patch', districtPath, { isActive: true });
    }
  });

  test('NFR-06 NFR-12 every Data Operator screen opens in English and Arabic with all its text', async () => {
    const missing = watchMissingMessages(operator);
    await useLocalMapStyle(operator);
    for (const lang of ['en', 'ar'] as const) {
      const copy = messages[lang];
      if (lang === 'ar') {
        // Switching language keeps the screen and its tab (the tab is in the address).
        await operator.goto(`${OPS}/en${projectPath}?tab=amenities`);
        await expect(operator.getByRole('tab', { selected: true })).toHaveText(
          en.content.projects.tabs.amenities,
        );
        await switchToArabic(operator);
        await expect(operator).toHaveURL(`${OPS}/ar${projectPath}?tab=amenities`);
        await expect(operator.getByRole('tab', { selected: true })).toHaveText(
          copy.content.projects.tabs.amenities,
        );
      }

      await operator.goto(`${OPS}/${lang}/developers`);
      await expect(
        operator.getByRole('heading', { name: copy.content.developers.title, level: 1 }),
      ).toBeVisible();
      await operator.getByRole('button', { name: copy.content.developers.new }).click();
      await expect(
        operator.getByRole('dialog').getByLabel(copy.content.common.descriptionAr),
      ).toBeVisible();
      await operator.keyboard.press('Escape');
      await searchFor(developerName, copy.content.common.apply);
      await operator
        .getByRole('row', { name: new RegExp(developerName) })
        .getByRole('link')
        .click();
      await expect(
        operator.getByRole('heading', { name: copy.content.developers.logo.title, exact: true }),
      ).toBeVisible();

      await operator.goto(`${OPS}/${lang}/sales-contacts`);
      await expect(
        operator.getByRole('heading', { name: copy.content.contacts.title, level: 1 }),
      ).toBeVisible();
      await searchFor(contactName, copy.content.common.apply);
      await operator
        .getByRole('row', { name: new RegExp(contactName) })
        .getByRole('button', { name: copy.content.common.edit })
        .click();
      await expect(
        operator.getByRole('dialog').getByLabel(copy.content.contacts.form.fullName),
      ).toHaveValue(contactName);
      await operator.keyboard.press('Escape');

      await operator.goto(`${OPS}/${lang}/areas`);
      for (const tab of Object.values(copy.content.areas.tabs)) {
        await operator.getByRole('tab', { name: tab, exact: true }).click();
        await expect(operator.getByRole('tabpanel')).not.toContainText(copy.state.loading);
        await expect(operator.getByRole('tabpanel').getByRole('table')).toBeVisible();
      }
      // The area form with its map picker.
      await operator
        .getByRole('tab', { name: copy.content.areas.tabs.governorate, exact: true })
        .click();
      await operator.getByRole('button', { name: copy.content.areas.new.governorate }).click();
      await expect(
        operator.getByRole('dialog').getByRole('group', { name: copy.content.areas.centerMap }),
      ).toBeVisible();
      await expect(operator.getByRole('dialog').getByText(copy.map.clickHint)).toBeVisible();
      await operator.keyboard.press('Escape');

      // Projects: the list, a new project, and each tab of the editor.
      const projects = copy.content.projects;
      await operator.goto(`${OPS}/${lang}/projects`);
      await expect(operator.getByRole('heading', { name: projects.title, level: 1 })).toBeVisible();
      await expect(operator.getByRole('table')).toBeVisible();
      await operator.goto(`${OPS}/${lang}/projects/new`);
      await expect(
        operator.getByRole('heading', { name: projects.newTitle, level: 1 }),
      ).toBeVisible();
      await expect(operator.getByText(copy.map.clickHint)).toBeVisible();
      for (const tab of ['details', 'amenities', 'media', 'plans', 'units'] as const) {
        await operator.goto(`${OPS}/${lang}${projectPath}?tab=${tab}`);
        await expect(operator.getByRole('tab', { selected: true })).toHaveText(projects.tabs[tab]);
        await expect(operator.getByRole('tabpanel')).not.toContainText(copy.state.loading);
        if (tab === 'amenities') {
          await expect(
            operator.getByRole('button', { name: projects.amenities.save }),
          ).toBeVisible();
        }
        if (tab === 'media') {
          // The upload form, the file list, the edit dialog and the delete confirmation.
          await expect(
            operator.getByRole('heading', { name: projects.media.uploadTitle }),
          ).toBeVisible();
          await expect(operator.getByText(projects.media.dropHint)).toBeVisible();
          const mediaRow = operator
            .getByRole('table', { name: projects.media.listTitle })
            .locator('tbody tr')
            .first();
          await expect(mediaRow).toContainText(projects.media.types.image);
          await mediaRow.getByRole('button', { name: copy.content.common.edit }).click();
          await expect(
            operator.getByRole('dialog').getByLabel(projects.media.fields.licenseNote),
          ).toBeVisible();
          await operator.keyboard.press('Escape');
          await mediaRow.getByRole('button', { name: copy.content.common.delete }).click();
          await expect(
            operator.getByRole('dialog').getByRole('heading', { name: projects.media.deleteTitle }),
          ).toBeVisible();
          await operator.keyboard.press('Escape');
        }
        if (tab === 'plans') {
          // The list with its default badge and timings, and the editor with its live total.
          const planRow = operator
            .getByRole('table', { name: projects.plans.title })
            .locator('tbody tr')
            .first();
          await expect(planRow).toContainText(projects.plans.default);
          await operator.getByRole('button', { name: projects.plans.new }).click();
          const editor = operator.getByRole('dialog');
          const first = editor.getByRole('group', {
            name: shown(projects.plans.milestone, { n: 1 }),
          });
          await first.getByLabel(projects.plans.fields.timing).selectOption('after_handover');
          await expect(first.getByLabel(projects.plans.fields.monthsAfterHandover)).toBeVisible();
          await expect(
            editor.getByText(shown(projects.plans.totalIncomplete, { total: '0.00' })),
          ).toBeVisible();
          await editor.getByRole('button', { name: copy.dialog.cancel }).click();
          await expect(editor).toBeHidden();
        }
        if (tab === 'units') {
          // The list, the inline price, the History, edit and new-unit dialogs.
          const units = projects.units;
          const unitRow = operator
            .getByRole('table', { name: units.title })
            .locator('tbody tr')
            .filter({ hasText: 'E2E-101' });
          // "SYP 1,300,000" in English, "1,300,000 ل.س" in Arabic, from the screen's own message.
          await expect(unitRow).toContainText(shown(units.syp, { price: '1,300,000' }));
          await unitRow.getByRole('button', { name: units.history.open }).click();
          const dialog = operator.getByRole('dialog');
          await expect(
            dialog.getByRole('table', { name: units.history.caption }).locator('tbody tr').first(),
          ).toContainText(units.history.you);
          await operator.keyboard.press('Escape');
          await expect(dialog).toBeHidden();
          await unitRow.getByRole('button', { name: units.editPrice }).click();
          await operator.getByLabel(shown(units.priceOf, { unit: 'E2E-101' })).press('Escape');
          await unitRow
            .getByRole('button', { name: copy.content.common.edit, exact: true })
            .click();
          await expect(
            dialog.getByLabel(units.fields.floorPlanMediaId, { exact: true }),
          ).toBeVisible();
          await dialog.getByRole('button', { name: copy.dialog.cancel }).click();
          await operator.getByRole('button', { name: units.new }).click();
          await expect(dialog.getByRole('group', { name: units.fields.tagIds })).toBeVisible();
          await dialog.getByRole('button', { name: copy.dialog.cancel }).click();
          await expect(dialog).toBeHidden();
        }
      }

      // P4.4 part d: the status actions of a draft and their dialogs, each closed with Esc so the
      // project stays a never-verified draft (Publish is refused with the checklist).
      await operator.goto(`${OPS}/${lang}${projectPath}?tab=details`);
      const header = operator.getByRole('region', { name: copy.content.common.status });
      const dialog = operator.getByRole('dialog');
      await expect(header.getByText(projects.status.draft, { exact: true })).toBeVisible();
      await header.getByRole('button', { name: projects.actions.verify }).click();
      await expect(dialog.getByLabel(projects.verify.date)).toBeVisible();
      await expect(dialog.getByLabel(projects.verify.source)).toBeVisible();
      await expect(dialog.getByLabel(projects.verify.notes)).toBeVisible();
      await operator.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
      await header.getByRole('button', { name: projects.actions.archive }).click();
      await expect(dialog.getByRole('heading', { name: projects.archiveTitle })).toBeVisible();
      await operator.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
      await header.getByRole('button', { name: projects.actions.publish }).click();
      await expect(
        dialog.getByRole('heading', { name: projects.publish.checklistTitle }),
      ).toBeVisible();
      await expect(dialog.getByText(projects.publish.blockers.verification_missing)).toBeVisible();
      await expect(dialog.getByRole('button', { name: projects.publish.verifyNow })).toBeVisible();
      await operator.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
      await expect(header.getByText(projects.status.draft, { exact: true })).toBeVisible();

      // Needs verification: its header link, the status filter, and Verify on a row.
      const needs = copy.content.needsVerification;
      await operator.getByRole('link', { name: copy.nav.needsVerification }).click();
      await expect(operator).toHaveURL(`${OPS}/${lang}/needs-verification`);
      await expect(operator.getByRole('heading', { name: needs.title, level: 1 })).toBeVisible();
      const table = operator.getByRole('table', { name: needs.title });
      await expect(table).not.toContainText(copy.state.loading);
      await operator.getByLabel(needs.statusFilter).selectOption('draft');
      await expect(table).not.toContainText(copy.state.loading);
      const firstRow = table.locator('tbody tr').first();
      await expect(firstRow).toContainText(projects.status.draft);
      await firstRow.getByRole('button', { name: needs.verify }).click();
      await expect(dialog.getByLabel(projects.verify.source)).toBeVisible();
      await operator.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
    }
    expect(missing).toEqual([]);
  });
});
