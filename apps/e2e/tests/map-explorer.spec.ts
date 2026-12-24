import { expect, type Page, test } from '@playwright/test';
import { messages } from '@reih/i18n';
import { retireCreated, runAll } from './e2e-content';
import {
  activateAndLogIn,
  apiCall,
  createDataOperator,
  dayText,
  failMapStyle,
  inviteAgencyAdmin,
  MAP_STYLE_URL,
  OPS,
  PNG,
  shown,
  useLocalMapStyle,
  useRealMapStyle,
  watchMissingMessages,
} from './support';

const en = messages.en;
const copy = en.explore;
const STORAGE_KEY = 'reih.explore.v2';

/** A Syria calendar day (UTC+3) as YYYY-MM-DD (NFR-06). */
function marketToday(): string {
  return new Date(Date.now() + 3 * 3_600_000).toISOString().slice(0, 10);
}

/** What the map keeps for the tab (answer 9): the view is read back to compare views. */
interface Saved {
  view: { lng: number; lat: number; zoom: number } | null;
  filters?: { developerIds: string[] };
}

/**
 * P5.2, the Broker's map explorer (FR-MAP-01 to FR-MAP-04, FR-FLT-01 to FR-FLT-09, NFR-07, NFR-12),
 * on its own published projects, made through the API by a Data Operator of the real invitation
 * flow. They sit in an empty part of the desert, at a spot that changes with each run, so earlier
 * runs and the demo data stay out of the boxes the tests look at. The tests run in order.
 */
test.describe.serial('map explorer', () => {
  let operator: Page;
  let admin: Page;
  let broker: Page;
  const stamp = `${Date.now()}`;
  const number = Number(stamp.slice(-6));
  /**
   * The Syrian desert, far from the demo data: no demo project, no district. Moved in beforeAll to
   * a place with no published project nearby.
   */
  const spot = {
    lng: Number((37.6 + (number % 1000) * 0.0014).toFixed(4)),
    lat: Number((33.6 + Math.floor(number / 1000) * 0.0009).toFixed(4)),
  };
  const names = {
    district: `E2E Map District ${stamp}`,
    developer: `E2E Map Developer ${stamp}`,
    a: `E2E Map Alpha ${stamp}`,
    b: `E2E Map Bravo ${stamp}`,
    c: `E2E Map Charlie ${stamp}`,
    upcoming: `E2E Map Upcoming ${stamp}`,
    twin1: `E2E Map Twin One ${stamp}`,
    twin2: `E2E Map Twin Two ${stamp}`,
    dragNorth: `E2E Map Drag North ${stamp}`,
    dragSouth: `E2E Map Drag South ${stamp}`,
  };
  const ids: Record<string, string> = {};
  let districtId = '';
  let governorateName = '';
  let developerId = '';
  let twoBedrooms = { id: '', nameEn: '' };

  async function json<T>(page: Page, path: string): Promise<T> {
    const origin = new URL(page.url()).origin;
    const response = await page.request.get(`${origin}/api/v1${path}`);
    expect(response.status(), path).toBe(200);
    return (await response.json()) as T;
  }

  /** A published project with a licensed image, verified today, and its units. */
  async function publishedProject(
    key: string,
    at: { lng: number; lat: number },
    stage: 'upcoming' | 'under_construction' | 'ready',
    units: { layoutId: string; propertyTypeId: string; priceSyp: string; areaSqm: string }[],
    developerId: string,
  ) {
    const created = await apiCall(operator, 'post', '/content/projects', {
      nameAr: `مشروع ${names[key as keyof typeof names]}`,
      nameEn: names[key as keyof typeof names],
      developerId,
      districtId,
      location: at,
      stage,
      expectedHandover: { quarter: 4, year: 2028 },
      ownershipType: 'green_title_deed',
    });
    expect(created.status, `create ${key}`).toBe(201);
    const id = created.body.id as string;
    ids[key] = id;
    const csrf = (await (await operator.request.get(`${OPS}/api/v1/auth/csrf`)).json()) as {
      token: string;
    };
    const upload = await operator.request.post(`${OPS}/api/v1/content/projects/${id}/media`, {
      headers: { 'x-csrf-token': csrf.token },
      multipart: {
        type: 'image',
        title: `E2E map image ${stamp}`,
        sourceNote: 'E2E: made by the test',
        licenseNote: 'E2E: our own image (D-02)',
        file: { name: 'map.png', mimeType: 'image/png', buffer: PNG },
      },
    });
    expect(upload.status(), `image of ${key}`).toBe(201);
    for (const [index, unit] of units.entries()) {
      const made = await apiCall(operator, 'post', `/content/projects/${id}/units`, {
        unitNumber: `U-${index + 1}`,
        propertyTypeId: unit.propertyTypeId,
        layoutId: unit.layoutId,
        internalAreaSqm: unit.areaSqm,
        priceSyp: unit.priceSyp,
      });
      expect(made.status, `unit ${index + 1} of ${key}`).toBe(201);
    }
    const verified = await apiCall(operator, 'post', `/content/projects/${id}/verify`, {
      date: marketToday(),
      source: 'E2E: the test set it up',
    });
    expect(verified.status, `verify ${key}`).toBe(200);
    const published = await apiCall(operator, 'post', `/content/projects/${id}/publish`);
    expect(published.status, `publish ${key}: ${JSON.stringify(published.body)}`).toBe(200);
  }

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(240_000);
    ({ operator, admin } = await createDataOperator(browser));
    broker = await activateAndLogIn(browser, inviteAgencyAdmin('en').email);
    await useLocalMapStyle(broker);

    // Move to a spot with no published project within 0.1°
    // (more than any box the tests count in) and none where the empty-state test looks, so every
    // box holds this run's projects only. The broker is on the map page, which json() uses.
    const empty = async (lng: number, lat: number, half: number) => {
      const box = [lng - half, lat - half, lng + half, lat + half]
        .map((v) => v.toFixed(4))
        .join(',');
      return (await json<{ total: number }>(broker, `/map/projects/count?bbox=${box}`)).total === 0;
    };
    for (let attempt = 0; ; attempt += 1) {
      if (
        (await empty(spot.lng, spot.lat, 0.1)) &&
        (await empty(spot.lng + 0.5, spot.lat + 0.3, 0.05))
      ) {
        break;
      }
      expect(attempt, 'a free spot in the Syrian desert').toBeLessThan(40);
      spot.lng = Number((37.6 + Math.random() * 1.4).toFixed(4));
      spot.lat = Number((33.6 + Math.random() * 0.9).toFixed(4));
    }

    // Reference data: a two-bedroom layout and a property type the broker can already choose.
    type Options = {
      layouts: { id: string; nameEn: string; bedrooms: number }[];
      propertyTypes: { id: string; nameEn: string }[];
      governorates: { id: string; nameEn: string }[];
    };
    const options = await json<Options>(broker, '/map/filter-options');
    await admin.goto(`${OPS}/en`);
    let layout = options.layouts.find((item) => item.bedrooms === 2);
    if (!layout) {
      const made = await apiCall(admin, 'post', '/admin/reference/layouts', {
        code: `e2e_map_2br_${stamp}`,
        nameAr: `غرفتان ${stamp}`,
        nameEn: `E2E 2 bedrooms ${stamp}`,
        bedrooms: 2,
      });
      expect(made.status).toBe(201);
      layout = made.body as unknown as Options['layouts'][number];
    }
    twoBedrooms = { id: layout.id, nameEn: layout.nameEn };
    let oneBedroom = options.layouts.find((item) => item.bedrooms === 1);
    if (!oneBedroom) {
      const made = await apiCall(admin, 'post', '/admin/reference/layouts', {
        code: `e2e_map_1br_${stamp}`,
        nameAr: `غرفة ${stamp}`,
        nameEn: `E2E 1 bedroom ${stamp}`,
        bedrooms: 1,
      });
      expect(made.status).toBe(201);
      oneBedroom = made.body as unknown as Options['layouts'][number];
    }
    let type = options.propertyTypes[0];
    if (!type) {
      const made = await apiCall(admin, 'post', '/admin/reference/property-types', {
        code: `e2e_map_type_${stamp}`,
        nameAr: `نوع ${stamp}`,
        nameEn: `E2E Map Type ${stamp}`,
      });
      expect(made.status).toBe(201);
      type = made.body as unknown as Options['propertyTypes'][number];
    }

    // Content: a district under an existing governorate, a developer, six published projects.
    await operator.goto(`${OPS}/en`);
    const governorates = await json<{ items: { id: string; nameEn: string }[] }>(
      operator,
      '/content/areas?level=governorate&active=true&pageSize=100',
    );
    const governorate =
      governorates.items.find((item) => item.nameEn === 'Damascus') ?? governorates.items[0];
    expect(governorate, 'an active governorate').toBeTruthy();
    governorateName = governorate!.nameEn;
    const district = await apiCall(operator, 'post', '/content/areas', {
      level: 'district',
      parentId: governorate!.id,
      nameAr: `حي ${stamp}`,
      nameEn: names.district,
      center: spot,
    });
    expect(district.status).toBe(201);
    districtId = district.body.id as string;
    const developer = await apiCall(operator, 'post', '/content/developers', {
      nameAr: `مطوّر ${stamp}`,
      nameEn: names.developer,
    });
    expect(developer.status).toBe(201);
    developerId = developer.body.id as string;

    const two = (priceSyp: string) => ({
      layoutId: twoBedrooms.id,
      propertyTypeId: type!.id,
      priceSyp,
      areaSqm: '110',
    });
    const one = (priceSyp: string) => ({
      layoutId: oneBedroom!.id,
      propertyTypeId: type!.id,
      priceSyp,
      areaSqm: '70',
    });
    // About 2 km apart: separate pins at zoom 13, one cluster at zoom 10.
    await publishedProject(
      'a',
      { lng: spot.lng - 0.02, lat: spot.lat },
      'under_construction',
      [two('1200000')],
      developerId,
    );
    await publishedProject(
      'b',
      { lng: spot.lng, lat: spot.lat },
      'ready',
      [one('900000')],
      developerId,
    );
    await publishedProject(
      'c',
      { lng: spot.lng + 0.02, lat: spot.lat },
      'under_construction',
      [two('3500000')],
      developerId,
    );
    await publishedProject(
      'upcoming',
      { lng: spot.lng, lat: spot.lat + 0.015 },
      'upcoming',
      [],
      developerId,
    );
    // Change G: two projects on the very same spot.
    const twin = { lng: spot.lng, lat: spot.lat - 0.015 };
    await publishedProject('twin1', twin, 'ready', [one('800000')], developerId);
    await publishedProject('twin2', twin, 'ready', [one('850000')], developerId);
  });

  test.afterAll(async () => {
    await runAll(
      () => retireCreated(operator),
      () => operator?.context().close(),
      () => admin?.context().close(),
      () => broker?.context().close(),
    );
  });

  /** The map, by its name in either language. */
  const region = (page: Page = broker) =>
    page.getByRole('region', {
      name: new RegExp(`^(${messages.en.explore.region}|${messages.ar.explore.region})$`),
    });
  const markers = (page: Page = broker) => region(page).locator('.reih-marker');
  const clusters = (page: Page = broker) => region(page).locator('.reih-cluster');
  const pins = (page: Page = broker) => region(page).locator('.reih-pin');
  /** A project's marker: its accessible name starts with the project's name. */
  const pin = (name: string, page: Page = broker) =>
    region(page).locator(`.reih-pin[aria-label*="${name}"]`);

  async function saved(page: Page = broker): Promise<Saved> {
    return page.evaluate(
      (key) => JSON.parse(sessionStorage.getItem(key) ?? '{"view":null}') as Saved,
      STORAGE_KEY,
    );
  }

  /** Opens the map on a view, with no filter (answer 9: the tab's sessionStorage is read). */
  async function openAt(
    view: { lng: number; lat: number; zoom: number },
    page: Page = broker,
    lang = 'en',
  ) {
    const origin = new URL(page.url()).origin;
    // Set on another page of the app, so the map on screen cannot write over it first.
    await page.goto(`${origin}/${lang}/profile`);
    await page.evaluate(([key, value]) => sessionStorage.setItem(key, value), [
      STORAGE_KEY,
      JSON.stringify({ filters: emptyFilters(), currency: 'SYP', view }),
    ] as const);
    await page.goto(`${origin}/${lang}/map`);
    await expect(region(page)).toHaveAttribute('aria-busy', 'false');
  }

  /** The "N projects match" line as a number. */
  async function matchCount(page: Page = broker): Promise<number> {
    const line = page.locator('.reih-explore-count');
    await expect(line).not.toBeEmpty();
    return Number(((await line.innerText()).match(/\d[\d,]*/)?.[0] ?? 'NaN').replace(/,/g, ''));
  }

  async function markerTotal(page: Page = broker): Promise<number> {
    const counts = await clusters(page).allInnerTexts();
    return counts.reduce((sum, text) => sum + Number(text), 0) + (await pins(page).count());
  }

  test("FR-MAP-01 the broker's home is the map, on Damascus, with its credits and its worker served", async () => {
    await useRealMapStyle(broker);
    let reachable: string | null = null;
    try {
      const response = await broker.request.get(MAP_STYLE_URL, { timeout: 15_000 });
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
    const workerScripts: number[] = [];
    const workerErrors: string[] = [];
    broker.on('response', (response) => {
      if (/maplibre-gl-worker[^/]*\.mjs$/.test(new URL(response.url()).pathname)) {
        workerScripts.push(response.status());
      }
    });
    broker.on('console', (message) => {
      if (/worker/i.test(message.text())) workerErrors.push(message.text());
    });
    const origin = new URL(broker.url()).origin;
    await broker.goto(`${origin}/en/profile`);
    await broker.evaluate((key) => sessionStorage.removeItem(key), STORAGE_KEY);
    await broker.goto(`${origin}/en`);
    await expect(broker).toHaveURL(`${origin}/en/map`);
    await expect(broker.getByRole('link', { name: en.nav.map })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await expect(region()).toHaveAttribute('aria-busy', 'false', { timeout: 30_000 });
    const view = (await saved()).view;
    expect(view, 'the map keeps its view').not.toBeNull();
    // FR-MAP-01: Damascus.
    expect(Math.abs(view!.lng - 36.2919)).toBeLessThan(0.01);
    expect(Math.abs(view!.lat - 33.5132)).toBeLessThan(0.01);
    const attribution = broker.locator('.maplibregl-ctrl-attrib-inner');
    await expect(attribution).toContainText('OpenStreetMap', { timeout: 30_000 });
    await expect(broker.locator('.maplibregl-compact')).toHaveCount(0);
    await expect.poll(() => workerScripts, { timeout: 15_000 }).toContain(200);
    expect(workerErrors).toEqual([]);
    await useLocalMapStyle(broker);
  });

  test('FR-MAP-04 dragging the live map loads the projects of the new view, with no reload', async () => {
    const origin = new URL(broker.url()).origin;
    // The map opens on Damascus by itself: the tab keeps no view, and this test never writes one.
    await broker.goto(`${origin}/en/profile`);
    await broker.evaluate((key) => sessionStorage.removeItem(key), STORAGE_KEY);
    const first = broker.waitForResponse((response) => isMapBox(response.url()) && response.ok(), {
      timeout: 20_000,
    });
    await broker.goto(`${origin}/en/map`);
    const opening = boxOf((await first).url());
    await expect(region()).toHaveAttribute('aria-busy', 'false');

    // Two projects just past the east edge of the opening view, 0.06° apart (two pins at this
    // zoom), in a box with no other published project, so no cluster can take them in.
    const width = opening.maxLng - opening.minLng;
    const height = opening.maxLat - opening.minLat;
    const middleLat = (opening.minLat + opening.maxLat) / 2;
    let place = { lng: 0, lat: 0 };
    for (let attempt = 0; ; attempt += 1) {
      expect(attempt, 'an empty box just east of the opening view').toBeLessThan(40);
      place = {
        lng: Number((opening.maxLng + (0.08 + Math.random() * 0.12) * width).toFixed(4)),
        lat: Number((middleLat + (Math.random() - 0.5) * 0.3 * height).toFixed(4)),
      };
      const box = [place.lng - 0.05, place.lat - 0.09, place.lng + 0.05, place.lat + 0.09]
        .map((v) => v.toFixed(4))
        .join(',');
      if ((await json<{ total: number }>(broker, `/map/projects/count?bbox=${box}`)).total === 0) {
        break;
      }
    }

    try {
      await publishedProject(
        'dragNorth',
        { lng: place.lng, lat: place.lat + 0.03 },
        'ready',
        [],
        developerId,
      );
      await publishedProject(
        'dragSouth',
        { lng: place.lng, lat: place.lat - 0.03 },
        'ready',
        [],
        developerId,
      );
      // Published while the map was open: outside the view, so not drawn yet.
      await expect(pin(names.dragNorth)).toHaveCount(0);
      await expect(pin(names.dragSouth)).toHaveCount(0);
      await broker.evaluate(() => {
        (window as unknown as { reihFrMap04?: boolean }).reihFrMap04 = true;
      });

      // Drag the map to the west by 45% of its width, from a point of the canvas with no marker.
      const canvas = (await region().locator('.reih-explore-canvas').boundingBox())!;
      const start = await broker.evaluate(({ x, y, width, height }) => {
        for (let dy = 0; dy < height / 2; dy += 12) {
          for (const sign of [1, -1]) {
            const point = { x: x + width * 0.75, y: y + height / 2 + sign * dy };
            if (document.elementFromPoint(point.x, point.y)?.tagName === 'CANVAS') return point;
          }
        }
        return null;
      }, canvas);
      expect(start, 'a point of the map with no marker on it').not.toBeNull();
      const reloaded = broker.waitForResponse(
        (response) => {
          if (!isMapBox(response.url()) || !response.ok()) return false;
          const box = boxOf(response.url());
          return box.minLng < place.lng && place.lng < box.maxLng;
        },
        { timeout: 20_000 },
      );
      await broker.mouse.move(start!.x, start!.y);
      await broker.mouse.down();
      await broker.mouse.move(start!.x - canvas.width * 0.45, start!.y, { steps: 25 });
      // Held still before the release, so the map does not fling on past the projects.
      await broker.waitForTimeout(300);
      await broker.mouse.up();

      // The view's own request brings the two projects in; the page was not reloaded.
      const moved = boxOf((await reloaded).url());
      expect(moved.minLng).toBeGreaterThan(opening.minLng + 0.3 * width);
      await expect(pin(names.dragNorth)).toBeVisible();
      await expect(pin(names.dragSouth)).toBeVisible();
      expect(
        await broker.evaluate(() => (window as unknown as { reihFrMap04?: boolean }).reihFrMap04),
      ).toBe(true);
      // A drag is not a click: no project was selected on the way.
      await expect(region().locator('.reih-pin[aria-pressed="true"]')).toHaveCount(0);
    } finally {
      // Off the map again, so the opening view of Damascus never shows this test's projects later.
      for (const key of ['dragNorth', 'dragSouth']) {
        if (!ids[key]) continue;
        const done = await apiCall(operator, 'post', `/content/projects/${ids[key]}/unpublish`);
        expect.soft(done.status, `unpublish ${key}`).toBe(200);
      }
    }
  });

  test('FR-MAP-02 FR-MAP-04 BR-06 the projects in the box are pins; an upcoming one is the Preliminary diamond', async () => {
    await openAt({ ...spot, zoom: 13 });
    await expect(pin(names.a)).toBeVisible();
    // The amount sits between Unicode isolates, the text form of <bdi dir="ltr">.
    await expect(pin(names.a)).toHaveText(/^SYP \u2066?1\.20M\u2069?$/);
    await expect(pin(names.b)).toHaveText(/^SYP \u2066?900K\u2069?$/);
    // Each pin sits on its own spot: B in the middle of the map, A and C the same distance either
    // side on the same line, the upcoming one straight above B.
    const middle = async (name: string) => {
      const box = (await pin(name).boundingBox())!;
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    };
    const canvas = (await region().locator('.reih-explore-canvas').boundingBox())!;
    const [a, b, c, up] = await Promise.all([
      middle(names.a),
      middle(names.b),
      middle(names.c),
      middle(names.upcoming),
    ]);
    expect(Math.abs(b.x - (canvas.x + canvas.width / 2))).toBeLessThan(3);
    expect(Math.abs(b.y - (canvas.y + canvas.height / 2))).toBeLessThan(3);
    expect(Math.abs(b.x - a.x - (c.x - b.x))).toBeLessThan(3);
    expect(Math.abs(a.y - b.y) + Math.abs(c.y - b.y)).toBeLessThan(3);
    expect(Math.abs(up.x - b.x)).toBeLessThan(3);
    expect(up.y).toBeLessThan(b.y - 100);
    const upcoming = pin(names.upcoming);
    await expect(upcoming).toHaveAttribute('data-look', 'upcoming');
    // Drawn as a diamond: the 45° turn is on what the marker draws, as MapLibre owns its transform.
    const turn = await upcoming.evaluate((element) => {
      const { a, b } = new DOMMatrix(getComputedStyle(element, '::before').transform);
      return Math.round((Math.atan2(b, a) * 180) / Math.PI);
    });
    expect(turn).toBe(45);
    await expect(upcoming).toHaveAttribute(
      'aria-label',
      shown(copy.marker.upcoming, { name: names.upcoming }),
    );
    // FR-MAP-04: a project outside the box is not drawn.
    await openAt({ lng: spot.lng + 0.5, lat: spot.lat, zoom: 13 });
    await expect(pin(names.a)).toHaveCount(0);
  });

  test('FR-MAP-03 change G clusters and pins add up to the total; a cluster click zooms; the same spot stays a cluster at the deepest zoom', async () => {
    await openAt({ ...spot, zoom: 13 });
    // The twins share one spot: one cluster of 2 even here.
    await expect(clusters()).toHaveCount(1);
    await expect(clusters().first()).toHaveText('2');
    expect(await markerTotal()).toBe(await matchCount());

    await openAt({ ...spot, zoom: 10 });
    await expect(clusters().first()).toBeVisible();
    expect(await markerTotal()).toBe(await matchCount());
    // At zoom 9 the six projects are at most 29 px apart, well inside the 50 px cluster radius:
    // one cluster in the middle of the map (projects of earlier runs nearby may join it), with no
    // pin over it.
    await openAt({ ...spot, zoom: 9 });
    const canvas = (await region().locator('.reih-explore-canvas').boundingBox())!;
    const middle = { x: canvas.x + canvas.width / 2, y: canvas.y + canvas.height / 2 };
    const boxes = await clusters().evaluateAll((items) =>
      items.map((item) => {
        const box = item.getBoundingClientRect();
        return {
          x: box.x + box.width / 2,
          y: box.y + box.height / 2,
          count: Number(item.textContent),
        };
      }),
    );
    const distance = (box: { x: number; y: number }) =>
      Math.hypot(box.x - middle.x, box.y - middle.y);
    const ours = boxes.reduce((best, box) => (distance(box) < distance(best) ? box : best));
    expect(ours.count).toBeGreaterThanOrEqual(6);
    const before = (await saved()).view!.zoom;
    await broker.mouse.click(ours.x, ours.y);
    await expect.poll(async () => (await saved()).view!.zoom).toBeGreaterThan(before);

    // Change G: the twins' cluster, clicked at the deepest zoom, keeps its count.
    await openAt({ lng: spot.lng, lat: spot.lat - 0.015, zoom: 17 });
    const twins = clusters().filter({ hasText: /^2$/ });
    await expect(twins).toHaveCount(1);
    await twins.click();
    await expect.poll(async () => (await saved()).view!.zoom).toBe(18);
    await expect(clusters().filter({ hasText: /^2$/ })).toHaveCount(1);
  });

  test('FR-MAP-02 BR-06 change H a pin opens the panel with its name; Close gives the focus back to the pin, same view', async () => {
    await openAt({ ...spot, zoom: 13 });
    const before = (await saved()).view;
    await pin(names.a).click();
    const panel = broker.getByRole('complementary', { name: names.a });
    await expect(panel).toBeVisible();
    await expect(panel.getByRole('heading', { name: names.a })).toBeFocused();
    await expect(panel).toContainText('Under construction');
    // FR-PRJ-02: the whole card, with the price range of its available units.
    await expect(panel).toContainText('SYP 1,200,000');
    await expect(pin(names.a)).toHaveAttribute('aria-pressed', 'true');
    await panel.getByRole('button', { name: copy.panel.close }).click();
    await expect(panel).toBeHidden();
    await expect(pin(names.a)).toBeFocused();
    await expect(pin(names.a)).toHaveAttribute('aria-pressed', 'false');
    expect((await saved()).view).toEqual(before);

    // BR-06: the upcoming project's panel says Preliminary; Esc closes it the same way.
    await pin(names.upcoming).click();
    const upcoming = broker.getByRole('complementary', { name: names.upcoming });
    await expect(upcoming).toContainText(copy.preliminary);
    await expect(upcoming).toContainText(copy.panel.noPrice);
    await broker.keyboard.press('Escape');
    await expect(upcoming).toBeHidden();
    await expect(pin(names.upcoming)).toBeFocused();
    expect((await saved()).view).toEqual(before);
  });

  test('FR-FLT-01 BR-06 search suggests projects, districts and developers; a pick moves the map or adds the filter', async () => {
    await openAt({ ...spot, zoom: 11 });
    const box = broker.getByRole('combobox', { name: copy.search.label });
    const list = broker.getByRole('listbox', { name: copy.search.suggestions });

    // A project, picked with the keyboard: the map centres on it and selects it.
    await box.fill(`Upcoming ${stamp}`);
    const project = list.getByRole('option', { name: new RegExp(names.upcoming) });
    await expect(project).toBeVisible();
    await expect(list.getByRole('group', { name: copy.search.projects })).toBeVisible();
    // BR-06, change B: an upcoming project is Preliminary in the suggestions too.
    await expect(project).toContainText(copy.preliminary);
    await box.press('ArrowDown');
    await expect(box).toHaveAttribute('aria-activedescendant', /option/);
    await box.press('Enter');
    await expect(list).toBeHidden();
    await expect(box).toHaveValue('');
    await expect
      .poll(async () => Math.abs((await saved()).view!.lat - (spot.lat + 0.015)))
      .toBeLessThan(0.001);
    expect((await saved()).view!.zoom).toBeGreaterThanOrEqual(15);
    await expect(pin(names.upcoming)).toHaveAttribute('aria-pressed', 'true');
    // The plan: a picked project opens the panel.
    await expect(broker.getByRole('complementary', { name: names.upcoming })).toContainText(
      copy.preliminary,
    );
    await broker.keyboard.press('Escape');

    // A district: the map moves to it.
    await openAt({ lng: spot.lng + 1, lat: spot.lat + 1, zoom: 9 });
    await box.fill(names.district);
    await list.getByRole('option', { name: new RegExp(names.district) }).click();
    await expect
      .poll(async () => Math.abs((await saved()).view!.lng - spot.lng))
      .toBeLessThan(0.001);
    expect(Math.abs((await saved()).view!.lat - spot.lat)).toBeLessThan(0.001);

    // A developer joins the developer filter (answer 3); the view stays where it is.
    const before = (await saved()).view!;
    await box.fill(names.developer);
    await expect(list.getByRole('group', { name: copy.search.developers })).toBeVisible();
    await list.getByRole('option', { name: names.developer }).click();
    await expect.poll(async () => (await saved()).filters?.developerIds).toEqual([developerId]);
    expect((await saved()).view).toEqual(before);

    // Esc closes the suggestions, a second Esc clears the box.
    await box.fill(names.developer);
    await expect(list).toBeVisible();
    await box.press('Escape');
    await expect(list).toBeHidden();
    await expect(box).toHaveValue(names.developer);
    await box.press('Escape');
    await expect(box).toHaveValue('');
  });

  test('FR-FLT-01 the same project is suggested for an all-lowercase and an all-uppercase query', async () => {
    const part = `Map Alpha ${stamp}`;
    for (const query of [part.toLowerCase(), part.toUpperCase()]) {
      expect(names.a).not.toContain(query);
      // A new page each time, so no suggestion of the earlier query is still there.
      await openAt({ ...spot, zoom: 11 });
      const box = broker.getByRole('combobox', { name: copy.search.label });
      const list = broker.getByRole('listbox', { name: copy.search.suggestions });
      await box.fill(query);
      await expect(list.getByRole('option')).toHaveCount(1);
      await expect(list.getByRole('option')).toContainText(names.a);
      await list.getByRole('option').click();
      await expect(broker.getByRole('complementary', { name: names.a })).toBeVisible();
      await expect(
        region().locator(`.reih-pin[data-project-id="${ids.a}"][aria-pressed="true"]`),
      ).toBeVisible();
    }
  });

  test('FR-FLT-02 FR-FLT-03 FR-FLT-04 FR-FLT-05 FR-FLT-06 FR-FLT-07 FR-FLT-09 chips, tags, Show N projects, the count and Clear all', async () => {
    const f = copy.filters;
    await openAt({ ...spot, zoom: 13 });
    await expect.poll(() => matchCount()).toBe(6);
    const chips = broker.getByRole('group', { name: f.label });
    const chip = (group: keyof typeof f.group) =>
      chips.getByRole('button', { name: new RegExp(`^${f.group[group]}`) });
    const popover = (group: keyof typeof f.dialog) =>
      broker.getByRole('dialog', { name: f.dialog[group] });
    const show = (group: keyof typeof f.dialog) =>
      popover(group).getByRole('button', { name: /^Show/ });
    const tags = broker.getByRole('list', { name: f.applied });

    // FR-FLT-06, FR-FLT-09: the popover counts before it applies.
    await chip('stage').click();
    await popover('stage')
      .getByRole('checkbox', { name: /Upcoming/ })
      .check();
    // The English "one" form of f.showCount.
    await expect(show('stage')).toHaveText('Show 1 project');
    await show('stage').click();
    await expect(popover('stage')).toBeHidden();
    await expect.poll(() => matchCount()).toBe(1);
    await expect(chip('stage')).toHaveText(
      shown(f.chipWithCount, { name: f.group.stage, count: 1 }),
    );
    await expect(pin(names.upcoming)).toBeVisible();
    await tags.getByRole('button', { name: shown(f.remove, { name: 'Upcoming' }) }).click();
    await expect(tags).toBeHidden();
    await expect.poll(() => matchCount()).toBe(6);

    // FR-FLT-07 and FR-FLT-04: one unit matches the layout and the price (BR-09).
    await chip('unit').click();
    await popover('unit').getByRole('checkbox', { name: twoBedrooms.nameEn }).check();
    await expect(show('unit')).toContainText('2');
    await show('unit').click();
    await expect.poll(() => matchCount()).toBe(2);
    await chip('price').click();
    await popover('price')
      .getByLabel(shown(f.priceMax, { currency: 'SYP' }))
      .fill('2000000');
    await show('price').click();
    await expect.poll(() => matchCount()).toBe(1);
    await expect(pin(names.a)).toBeVisible();
    await expect(tags.getByRole('button', { name: /Price up to SYP 2,000,000/ })).toBeVisible();

    // FR-FLT-05: a refused range says why and cannot be applied.
    await chip('handover').click();
    await popover('handover').getByLabel(f.handoverFrom).selectOption({ label: 'Q1 2029' });
    await popover('handover').getByLabel(f.handoverTo).selectOption({ label: 'Q4 2028' });
    await expect(popover('handover')).toContainText(f.issue.before_from);
    await expect(show('handover')).toBeDisabled();
    await broker.keyboard.press('Escape');
    await expect(popover('handover')).toBeHidden();
    await expect(chip('handover')).toBeFocused();

    // Clear all.
    await broker.getByRole('button', { name: f.clearAll, exact: true }).click();
    await expect(tags).toBeHidden();
    await expect.poll(() => matchCount()).toBe(6);

    // FR-FLT-02 and FR-FLT-03: a governorate, its district and the developer.
    await chip('location').click();
    await popover('location').getByRole('checkbox', { name: governorateName, exact: true }).check();
    await popover('location').getByRole('checkbox', { name: names.district }).check();
    await show('location').click();
    await chip('developer').click();
    await popover('developer').getByLabel(f.findDeveloper).fill(names.developer);
    await popover('developer').getByRole('checkbox', { name: names.developer }).check();
    await show('developer').click();
    await expect.poll(() => matchCount()).toBe(6);
    await expect(tags.getByRole('listitem')).toHaveCount(2);
    await expect(tags).toContainText(names.district);
    await expect(tags).toContainText(names.developer);

    // NFR-12: no match under the filters; "Clear all filters" brings the projects back.
    await chip('handover').click();
    await popover('handover').getByLabel(f.handoverFrom).selectOption({ label: 'Q1 2029' });
    await show('handover').click();
    await expect(region()).toContainText(copy.state.noMatch);
    await region().getByRole('button', { name: copy.state.clearAll }).click();
    await expect(tags).toBeHidden();
    await expect.poll(() => matchCount()).toBe(6);
  });

  test('FR-FLT-02 selecting Damascus in the location filter lists only the districts of Damascus', async () => {
    // What the areas screen records, not what the filter itself was sent.
    type Area = { id: string; nameEn: string; isActive: boolean };
    const areas = async (query: string) => {
      const items: Area[] = [];
      for (let page = 1; ; page += 1) {
        const answer = await json<{ items: Area[]; total: number }>(
          operator,
          `/content/areas?${query}&pageSize=100&page=${page}`,
        );
        items.push(...answer.items);
        if (answer.items.length === 0 || items.length >= answer.total) return items;
      }
    };
    const governorates = await areas('level=governorate');
    const districtsOf = (nameEn: string) => {
      const governorate = governorates.find((item) => item.nameEn === nameEn);
      expect(governorate, `${nameEn} in the reference data (pnpm db:seed:demo)`).toBeTruthy();
      return areas(`level=district&parentId=${governorate!.id}`);
    };
    const damascus = await districtsOf('Damascus');
    const rural = await districtsOf('Rural Damascus');
    expect(rural.map((item) => item.nameEn)).toContain('Jaramana');

    await openAt({ ...spot, zoom: 11 });
    await broker
      .getByRole('group', { name: copy.filters.label })
      .getByRole('button', { name: new RegExp(`^${copy.filters.group.location}`) })
      .click();
    const popover = broker.getByRole('dialog', { name: copy.filters.dialog.location });
    const choice = (name: string) => popover.getByRole('checkbox', { name, exact: true });
    await expect(choice('Damascus')).toBeVisible();
    const before = await popover
      .locator('label', { has: broker.getByRole('checkbox') })
      .allInnerTexts();
    // Nothing chosen yet: governorates only.
    expect(before).toContain('Rural Damascus');
    const known = new Set(governorates.map((item) => item.nameEn));
    expect(before.filter((name) => !known.has(name))).toEqual([]);

    await choice('Damascus').check();
    await expect(choice('Mezzeh')).toBeVisible();
    const after = await popover
      .locator('label', { has: broker.getByRole('checkbox') })
      .allInnerTexts();
    const listed = after.filter((name) => !before.includes(name));
    const ofDamascus = new Set(damascus.map((item) => item.nameEn));
    expect(listed.filter((name) => !ofDamascus.has(name))).toEqual([]);
    const active = damascus.filter((item) => item.isActive).map((item) => item.nameEn);
    expect(active.filter((name) => !listed.includes(name))).toEqual([]);
    for (const { nameEn } of rural) await expect(choice(nameEn)).toHaveCount(0);
    await broker.keyboard.press('Escape');
    await expect(popover).toBeHidden();
  });

  test('FR-ACC-06 FR-LOC-01 FR-LOC-02 the display currency and the area unit; a change clears the price or size filter', async () => {
    const f = copy.filters;
    const p = copy.prefs;
    // A currency other than SYP with a stored rate; enabled for this test if it was not.
    await admin.goto(`${OPS}/en`);
    type Currency = {
      code: string;
      isEnabled: boolean;
      latestRate: { sypPerUnit: string; effectiveDate: string } | null;
    };
    const list = await json<{ items: Currency[] }>(admin, '/admin/currencies?pageSize=100');
    const rated = list.items.filter((item) => item.code !== 'SYP' && item.latestRate);
    const other = rated.find((item) => item.isEnabled) ?? rated[0];
    expect(other, 'a currency other than SYP with an exchange rate').toBeTruthy();
    const enabledHere = !other!.isEnabled;
    if (enabledHere) {
      const enabled = await apiCall(admin, 'patch', `/admin/currencies/${other!.code}`, {
        isEnabled: true,
      });
      expect(enabled.status).toBe(200);
    }
    try {
      await openAt({ ...spot, zoom: 13 });
      const chips = broker.getByRole('group', { name: f.label });
      const chip = (group: keyof typeof f.group) =>
        chips.getByRole('button', { name: new RegExp(`^${f.group[group]}`) });
      const popover = (group: keyof typeof f.dialog) =>
        broker.getByRole('dialog', { name: f.dialog[group] });
      const show = (group: keyof typeof f.dialog) =>
        popover(group).getByRole('button', { name: /^Show/ });
      const tags = broker.getByRole('list', { name: f.applied });
      const prefs = broker.getByRole('group', { name: p.label });

      await chip('price').click();
      await popover('price')
        .getByLabel(shown(f.priceMax, { currency: 'SYP' }))
        .fill('2000000');
      await show('price').click();
      await expect.poll(() => matchCount()).toBe(4);

      // FR-ACC-06: the currency is saved; the price typed in SYP is cleared (answer 8).
      await prefs
        .getByRole('button', { name: shown(p.currencyButton, { currency: 'SYP' }) })
        .click();
      await broker
        .getByRole('dialog', { name: p.currencyTitle })
        .getByRole('button', { name: new RegExp(`^${other!.code}`) })
        .click();
      await expect(
        prefs.getByRole('button', { name: shown(p.currencyButton, { currency: other!.code }) }),
      ).toBeVisible();
      await expect(tags).toBeHidden();
      await expect.poll(() => matchCount()).toBe(6);
      const me = await json<{ preferences: { currency: string } }>(broker, '/me');
      expect(me.preferences.currency).toBe(other!.code);

      // FR-LOC-01: a price typed in that currency shows the SYP range and the rate's date.
      await chip('price').click();
      await popover('price')
        .getByLabel(shown(f.priceMax, { currency: other!.code }))
        .fill('500000');
      await show('price').click();
      const priceTag = tags.getByRole('button', { name: new RegExp(`Price up to ${other!.code}`) });
      await expect(priceTag).toContainText(`rate of ${dayText(other!.latestRate!.effectiveDate)}`);
      await expect(priceTag).toContainText('SYP');

      // FR-LOC-02, BR-04: the internal area is in m² (110 m² and 70 m² units), with no unit to choose.
      await tags.getByRole('button', { name: new RegExp(`Price up to ${other!.code}`) }).click();
      await expect(prefs.getByRole('button')).toHaveCount(1);
      await chip('unit').click();
      await popover('unit')
        .getByLabel(shown(f.sizeMin, { unit: 'm²' }))
        .fill('100');
      await show('unit').click();
      await expect.poll(() => matchCount()).toBe(2);
      await expect(tags).toContainText('Internal area from 100 m²');
      await tags.getByRole('button', { name: /Internal area from 100 m²/ }).click();
      await expect(tags).toBeHidden();
      await expect.poll(() => matchCount()).toBe(6);

      // Back to SYP for the tests that follow.
      await prefs
        .getByRole('button', { name: shown(p.currencyButton, { currency: other!.code }) })
        .click();
      await broker
        .getByRole('dialog', { name: p.currencyTitle })
        .getByRole('button', { name: /^SYP/ })
        .click();
      await expect(
        prefs.getByRole('button', { name: shown(p.currencyButton, { currency: 'SYP' }) }),
      ).toBeVisible();
    } finally {
      if (enabledHere) {
        await apiCall(admin, 'patch', `/admin/currencies/${other!.code}`, { isEnabled: false });
      }
    }
  });

  test('NFR-07 on a phone: Filters · N opens the full-screen sheet, the tags scroll sideways, a pin opens the bottom card', async () => {
    const f = copy.filters;
    await broker.setViewportSize({ width: 375, height: 812 });
    try {
      await openAt({ ...spot, zoom: 12 });
      await expect(broker.getByRole('group', { name: f.label })).toBeHidden();
      const filters = broker.getByRole('button', { name: f.all, exact: true });
      await filters.click();
      const sheet = broker.getByRole('dialog', { name: f.sheetTitle });
      await expect(sheet).toBeVisible();
      const box = (await sheet.boundingBox())!;
      expect(box.width).toBeGreaterThanOrEqual(374);
      expect(box.height).toBeGreaterThanOrEqual(811);
      await sheet.getByRole('checkbox', { name: /Upcoming/ }).check();
      await sheet.getByRole('checkbox', { name: /Under construction/ }).check();
      await sheet.getByRole('button', { name: /^Show/ }).click();
      await expect(sheet).toBeHidden();
      await expect(
        broker.getByRole('button', { name: shown(f.allWithCount, { count: 2 }) }),
      ).toBeVisible();

      // The tags stay on one line and scroll sideways; the page itself never scrolls sideways.
      const tags = broker.locator('.reih-tags');
      expect(await tags.evaluate((element) => getComputedStyle(element).overflowX)).toBe('auto');
      const lines = await broker
        .getByRole('list', { name: f.applied })
        .getByRole('listitem')
        .evaluateAll(
          (items) =>
            new Set(items.map((item) => Math.round(item.getBoundingClientRect().top))).size,
        );
      expect(lines).toBe(1);
      expect(await broker.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        375,
      );

      // A pin opens the card at the bottom of the map.
      await pin(names.a).click();
      const card = broker.getByRole('complementary', { name: names.a });
      await expect(card).toBeVisible();
      const map = (await region().boundingBox())!;
      const placed = (await card.boundingBox())!;
      expect(Math.abs(map.y + map.height - (placed.y + placed.height) - 26)).toBeLessThan(3);
      // NFR-15: the map credits stay readable under it.
      const credits = (await broker.locator('.maplibregl-ctrl-attrib').boundingBox())!;
      expect(credits.y).toBeGreaterThanOrEqual(placed.y + placed.height);
      expect(placed.width).toBeGreaterThan(340);
      await card.getByRole('button', { name: copy.panel.close }).click();
      await broker.getByRole('button', { name: f.clearAll, exact: true }).click();
    } finally {
      await broker.setViewportSize({ width: 1280, height: 720 });
    }
  });

  test('NFR-06 FR-LOC-03 the map in English and Arabic: every popover, the search, the panel and the states, with no missing message', async () => {
    const missing = watchMissingMessages(broker);
    for (const lang of ['en', 'ar'] as const) {
      const text = messages[lang].explore;
      // The saved language decides the page's language (FR-ACC-06).
      const saved = await apiCall(broker, 'patch', '/me/preferences', { language: lang });
      expect(saved.status).toBe(200);
      await openAt({ ...spot, zoom: 13 }, broker, lang);
      await expect(broker.locator('html')).toHaveAttribute('dir', lang === 'ar' ? 'rtl' : 'ltr');
      // Answer 2: the pins show SYP in both languages (ل.س in Arabic, after the amount).
      await expect(pin(names.a)).toHaveText(
        lang === 'ar' ? /^\u2066?1\.20M\u2069? ل\.س$/ : /^SYP \u2066?1\.20M\u2069?$/,
      );
      // NFR-15: the legend never covers the map credits (both are at the right in Arabic).
      const legend = (await region().getByRole('list', { name: text.legend.title }).boundingBox())!;
      const credits = (await broker.locator('.maplibregl-ctrl-attrib').boundingBox())!;
      expect(
        legend.y + legend.height <= credits.y ||
          legend.x + legend.width <= credits.x ||
          credits.x + credits.width <= legend.x,
        `legend and credits apart (${lang})`,
      ).toBe(true);
      const chips = broker.getByRole('group', { name: text.filters.label });
      for (const group of [
        'location',
        'developer',
        'price',
        'handover',
        'stage',
        'unit',
      ] as const) {
        await chips
          .getByRole('button', { name: new RegExp(`^${text.filters.group[group]}`) })
          .click();
        const popover = broker.getByRole('dialog', { name: text.filters.dialog[group] });
        await expect(popover).toBeVisible();
        await expect(popover.getByRole('button', { name: text.filters.clear })).toBeVisible();
        await broker.keyboard.press('Escape');
        await expect(popover).toBeHidden();
      }
      const prefs = broker.getByRole('group', { name: text.prefs.label });
      await prefs.getByRole('button').first().click();
      await expect(broker.getByRole('dialog', { name: text.prefs.currencyTitle })).toBeVisible();
      await broker.keyboard.press('Escape');

      const box = broker.getByRole('combobox', { name: text.search.label });
      await box.fill(stamp);
      await expect(broker.getByRole('group', { name: text.search.projects })).toBeVisible();
      await box.fill(`zz-${stamp}`);
      await expect(
        broker.getByRole('status').filter({ hasText: text.search.noMatch }),
      ).toBeVisible();
      await box.press('Escape');
      await box.press('Escape');

      await pin(names.upcoming).click();
      await expect(broker.getByRole('complementary')).toContainText(text.preliminary);
      await broker.keyboard.press('Escape');
      await pin(names.b).click();
      await expect(broker.getByRole('complementary')).toContainText('900,000');
      // FR-LOC-03: the Arabic interface shows the Arabic name.
      await expect(broker.getByRole('complementary').getByRole('heading')).toHaveText(
        lang === 'ar' ? `مشروع ${names.b}` : names.b,
      );
      await broker.keyboard.press('Escape');

      // A filter with no match: the no-match state and its Clear all filters.
      await chips
        .getByRole('button', { name: new RegExp(`^${text.filters.group.handover}`) })
        .click();
      const handover = broker.getByRole('dialog', { name: text.filters.dialog.handover });
      await handover.getByLabel(text.filters.handoverFrom).selectOption({ index: 40 });
      await handover.getByRole('button').last().click();
      await expect(region()).toContainText(text.state.noMatch);
      await region().getByRole('button', { name: text.state.clearAll }).click();
      await expect(region()).not.toContainText(text.state.noMatch);
    }
    expect((await apiCall(broker, 'patch', '/me/preferences', { language: 'en' })).status).toBe(
      200,
    );
    expect(missing).toEqual([]);
  });

  test('NFR-12 a failed request says so with Retry; Retry brings the projects back', async () => {
    let fail = true;
    await broker.route('**/api/v1/map/projects?*', (route) =>
      fail
        ? route.fulfill({
            status: 503,
            contentType: 'application/json',
            body: '{"error":{"code":"SERVICE_UNAVAILABLE","message":"down","details":{}}}',
          })
        : route.continue(),
    );
    await openAt({ ...spot, zoom: 14 });
    const alert = region().getByRole('alert');
    await expect(alert).toContainText(copy.state.dataError);
    fail = false;
    await alert.getByRole('button', { name: copy.state.retry }).click();
    await expect(pin(names.a)).toBeVisible();
    await broker.unroute('**/api/v1/map/projects?*');

    // A style that cannot load: the map says so, and Retry builds it again.
    await failMapStyle(broker);
    await openAt({ ...spot, zoom: 14 }).catch(() => undefined);
    const mapAlert = region().getByRole('alert');
    await expect(mapAlert).toContainText(copy.state.mapError);
    await useLocalMapStyle(broker);
    await mapAlert.getByRole('button', { name: copy.state.retry }).click();
    await expect(pin(names.a)).toBeVisible();
  });

  test('NFR-12 no project in the box: the empty state says so', async () => {
    await openAt({ lng: spot.lng + 0.5, lat: spot.lat + 0.3, zoom: 15 });
    await expect(region()).toContainText(copy.state.noProjects);
    await expect(markers()).toHaveCount(0);
  });
});

/** A map request of the explorer (not its count). */
function isMapBox(url: string): boolean {
  return new URL(url).pathname === '/api/v1/map/projects';
}

/** The box a map request asked for (west, south, east, north). */
function boxOf(url: string) {
  const [minLng, minLat, maxLng, maxLat] = (new URL(url).searchParams.get('bbox') ?? '')
    .split(',')
    .map(Number);
  return { minLng: minLng!, minLat: minLat!, maxLng: maxLng!, maxLat: maxLat! };
}

function emptyFilters() {
  return {
    location: [],
    developerIds: [],
    priceMin: '',
    priceMax: '',
    handoverFrom: '',
    handoverTo: '',
    ready: false,
    stages: [],
    propertyTypeIds: [],
    layoutIds: [],
    sizeMin: '',
    sizeMax: '',
  };
}
