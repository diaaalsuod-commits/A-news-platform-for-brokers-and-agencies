import { expect, type Page } from '@playwright/test';
import { apiCall, OPS } from './support';

/** A UAE calendar day (UTC+4) as YYYY-MM-DD, `days` before today (NFR-06). */
export function uaeDay(days = 0): string {
  return new Date(Date.now() + 4 * 3_600_000 - days * 86_400_000).toISOString().slice(0, 10);
}

/** An API GET with this page's session. */
export async function apiGet<T>(page: Page, path: string): Promise<T> {
  const response = await page.request.get(`${new URL(page.url()).origin}/api/v1${path}`);
  expect(response.status(), path).toBe(200);
  return (await response.json()) as T;
}

/**
 * A picture drawn here (D-02, BR-14: never someone else's photo): a tower at dusk, one colour per
 * number, as PNG bytes.
 */
export async function drawnPicture(page: Page, number: number): Promise<Buffer> {
  const url = await page.evaluate((hue) => {
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 640;
    const context = canvas.getContext('2d')!;
    const sky = context.createLinearGradient(0, 0, 0, 640);
    sky.addColorStop(0, `hsl(${hue} 45% 45%)`);
    sky.addColorStop(1, `hsl(${hue + 30} 70% 85%)`);
    context.fillStyle = sky;
    context.fillRect(0, 0, 1200, 640);
    for (const [x, width, top] of [
      [140, 150, 260],
      [330, 190, 90],
      [560, 130, 320],
      [730, 220, 170],
      [990, 120, 290],
    ] as const) {
      context.fillStyle = `hsl(${hue} 25% 25%)`;
      context.fillRect(x, top, width, 640 - top);
      context.fillStyle = 'hsl(45 90% 75%)';
      for (let y = top + 18; y < 620; y += 30) {
        for (let w = x + 14; w < x + width - 16; w += 28) {
          if ((w + y) % 3 !== 0) context.fillRect(w, y, 12, 14);
        }
      }
    }
    return canvas.toDataURL('image/png');
  }, number * 55);
  return Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
}

async function created(page: Page, path: string, body: object): Promise<string> {
  const answer = await apiCall(page, 'post', path, body);
  expect(answer.status, `${path}: ${JSON.stringify(answer.body)}`).toBe(201);
  return answer.body.id as string;
}

/** A licensed file of a project (FR-DAT-06), uploaded by the Data Operator. */
export async function uploadMedia(
  operator: Page,
  projectId: string,
  file: { type: string; title: string; name: string; mimeType: string; buffer: Buffer },
): Promise<string> {
  const { token } = await apiGet<{ token: string }>(operator, '/auth/csrf');
  const answer = await operator.request.post(`${OPS}/api/v1/content/projects/${projectId}/media`, {
    headers: { 'x-csrf-token': token },
    multipart: {
      type: file.type,
      title: file.title,
      sourceNote: 'E2E: made by the test',
      licenseNote: 'E2E: our own file (D-02)',
      file: { name: file.name, mimeType: file.mimeType, buffer: file.buffer },
    },
  });
  expect(answer.status(), `${file.title}: ${await answer.text()}`).toBe(201);
  return ((await answer.json()) as { id: string }).id;
}

interface Named {
  id: string;
  nameEn: string;
}

export interface FixtureUnit {
  unitNumber: string;
  bedrooms: number;
  internalAreaSqm: string;
  priceAed: string | null;
  floorLabel?: string;
  status?: 'available' | 'reserved' | 'sold' | 'on_request';
}

export interface FixtureProject {
  nameAr: string;
  nameEn: string;
  descriptionAr?: string;
  descriptionEn?: string;
  /** A new one by its names, or an existing one by its id. */
  developer: { nameAr: string; nameEn: string } | { id: string };
  community: { nameAr: string; nameEn: string } | { id: string };
  location: { lng: number; lat: number };
  stage?: 'upcoming' | 'under_construction' | 'ready';
  expectedLaunchDate?: string;
  serviceChargeAedPerSqm?: string;
  leaseTermYears?: number;
  /** How many drawn pictures the gallery has. */
  images?: number;
  units?: readonly FixtureUnit[];
  verified?: { date: string; source: string };
}

/**
 * A published project made by a Data Operator through the API, with its own developer, community
 * and licensed pictures. `broker` gives the reference data a broker can already choose.
 */
export async function publishProject(
  operator: Page,
  broker: Page,
  project: FixtureProject,
): Promise<{ id: string; developerId: string; communityId: string }> {
  const options = await apiGet<{
    layouts: (Named & { bedrooms: number })[];
    propertyTypes: Named[];
  }>(broker, '/map/filter-options');
  const newCommunity = async (names: { nameAr: string; nameEn: string }) => {
    const emirates = await apiGet<{ items: Named[] }>(
      operator,
      '/content/areas?level=emirate&active=true&pageSize=100',
    );
    const emirate = emirates.items.find((item) => item.nameEn === 'Dubai') ?? emirates.items[0]!;
    return created(operator, '/content/areas', {
      level: 'community',
      parentId: emirate.id,
      ...names,
      center: project.location,
    });
  };
  const communityId =
    'id' in project.community ? project.community.id : await newCommunity(project.community);
  const developerId =
    'id' in project.developer
      ? project.developer.id
      : await created(operator, '/content/developers', project.developer);
  const id = await created(operator, '/content/projects', {
    nameAr: project.nameAr,
    nameEn: project.nameEn,
    descriptionAr: project.descriptionAr,
    descriptionEn: project.descriptionEn,
    developerId,
    communityId,
    location: project.location,
    stage: project.stage ?? 'under_construction',
    expectedLaunchDate: project.expectedLaunchDate,
    expectedHandover: { quarter: 4, year: 2027 },
    ownershipType: project.leaseTermYears ? 'leasehold' : 'freehold',
    leaseTermYears: project.leaseTermYears,
    serviceChargeAedPerSqm: project.serviceChargeAedPerSqm,
  });
  for (let number = 1; number <= (project.images ?? 1); number += 1) {
    await uploadMedia(operator, id, {
      type: 'image',
      title: `Picture ${number} of ${project.nameEn}`,
      name: `picture-${number}.png`,
      mimeType: 'image/png',
      buffer: await drawnPicture(operator, number),
    });
  }
  for (const { bedrooms, ...unit } of project.units ?? []) {
    // A demo layout, not one an admin test left.
    const layout = options.layouts.find(
      (item) => item.bedrooms === bedrooms && !item.nameEn.startsWith('E2E'),
    );
    expect(layout, `a layout with ${bedrooms} bedrooms (pnpm db:seed:demo)`).toBeTruthy();
    await created(operator, `/content/projects/${id}/units`, {
      ...unit,
      layoutId: layout!.id,
      propertyTypeId: options.propertyTypes[0]!.id,
    });
  }
  const verified = await apiCall(
    operator,
    'post',
    `/content/projects/${id}/verify`,
    project.verified ?? { date: uaeDay(), source: 'E2E: the test set it up' },
  );
  expect(verified.status, 'verify').toBe(200);
  const published = await apiCall(operator, 'post', `/content/projects/${id}/publish`);
  expect(published.status, `publish: ${JSON.stringify(published.body)}`).toBe(200);
  return { id, developerId, communityId };
}

/** Off the map again, so a later run never meets this one's project. */
export async function unpublishProject(operator: Page, id: string | undefined): Promise<void> {
  if (!id) return;
  const done = await apiCall(operator, 'post', `/content/projects/${id}/unpublish`);
  expect.soft(done.status, 'unpublish').toBe(200);
}

const STORAGE_KEY = 'reih.explore.v1';

/** What the map keeps for the tab (SRS 3.1): the view, and the open card. */
export interface SavedMap {
  view: { lng: number; lat: number; zoom: number } | null;
  project?: { id: string; tab: string; full: boolean } | null;
}

export const savedMap = (page: Page): Promise<SavedMap> =>
  page.evaluate(
    (key) => JSON.parse(sessionStorage.getItem(key) ?? '{"view":null}') as SavedMap,
    STORAGE_KEY,
  );

/** Opens the map on a view, in the user's saved language, with no filter and no open card. */
export async function openMapAt(
  page: Page,
  view: { lng: number; lat: number; zoom: number },
  lang: 'en' | 'ar' = 'en',
): Promise<void> {
  const origin = new URL(page.url()).origin;
  const saved = await apiCall(page, 'patch', '/me/preferences', { language: lang });
  expect(saved.status).toBe(200);
  // Set on another page of the app, so the map on screen cannot write over it first.
  await page.goto(`${origin}/${lang}/profile`);
  await page.evaluate(([key, value]) => sessionStorage.setItem(key, value), [
    STORAGE_KEY,
    JSON.stringify({
      filters: {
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
      },
      currency: 'AED',
      areaUnit: 'sqm',
      view,
    }),
  ] as const);
  await page.goto(`${origin}/${lang}/map`);
  await expect(page.locator('.reih-explore-map')).toHaveAttribute('aria-busy', 'false');
}
