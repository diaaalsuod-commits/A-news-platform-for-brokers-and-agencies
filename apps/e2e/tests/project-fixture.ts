import { expect, type Page } from '@playwright/test';
import { apiCall, OPS } from './support';

/** A Syria calendar day (UTC+3) as YYYY-MM-DD, `days` before today (NFR-06). */
export function marketDay(days = 0): string {
  return new Date(Date.now() + 3 * 3_600_000 - days * 86_400_000).toISOString().slice(0, 10);
}

/** An API GET with this page's session. */
export async function apiGet<T>(page: Page, path: string): Promise<T> {
  const response = await page.request.get(`${new URL(page.url()).origin}/api/v1${path}`);
  expect(response.status(), path).toBe(200);
  return (await response.json()) as T;
}

/**
 * Makes sure brokers may choose this display currency. The demo data gives each one a rate and leaves
 * it disabled (FR-ADM-05), so the returned function puts back the state found here.
 */
export async function enableCurrency(admin: Page, code: string): Promise<() => Promise<void>> {
  const { items } = await apiGet<{ items: { code: string; isEnabled: boolean }[] }>(
    admin,
    '/admin/currencies?pageSize=100',
  );
  const currency = items.find((item) => item.code === code);
  expect(currency, `${code} in the reference data`).toBeTruthy();
  const set = async (isEnabled: boolean) =>
    expect((await apiCall(admin, 'patch', `/admin/currencies/${code}`, { isEnabled })).status).toBe(
      200,
    );
  if (currency!.isEnabled) return async () => {};
  await set(true);
  return () => set(false);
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

/** A one-page PDF written here (D-02), with the title on the page. */
export function writtenPdf(title: string): Buffer {
  const text = `BT /F1 24 Tf 60 760 Td (${title.replace(/[^\w .-]/g, '')}) Tj ET`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${text.length} >>\nstream\n${text}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let body = '%PDF-1.4\n';
  const offsets = objects.map((object, index) => {
    const offset = body.length;
    body += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return offset;
  });
  const start = body.length;
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) body += `${String(offset).padStart(10, '0')} 00000 n \n`;
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF`;
  return Buffer.from(body, 'latin1');
}

/**
 * A short film recorded here from a moving drawing (D-02, BR-14), as MP4; null when this browser
 * cannot write MP4.
 */
export async function recordedFilm(page: Page, seconds = 6): Promise<Buffer | null> {
  const data = await page.evaluate(async (length) => {
    const type = ['video/mp4;codecs=vp9', 'video/mp4;codecs=avc1.42E01E', 'video/mp4'].find(
      (item) => MediaRecorder.isTypeSupported(item),
    );
    if (!type) return null;
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 360;
    const context = canvas.getContext('2d')!;
    const start = performance.now();
    const draw = () => {
      const at = (performance.now() - start) / 1000;
      context.fillStyle = `hsl(${190 + at * 12} 45% 45%)`;
      context.fillRect(0, 0, 640, 360);
      context.fillStyle = '#1e293b';
      for (let tower = 0; tower < 5; tower += 1) {
        const height = 110 + ((tower * 67) % 150);
        context.fillRect(60 + tower * 115 - at * 8, 360 - height, 80, height);
      }
    };
    draw();
    const timer = setInterval(draw, 40);
    const recorder = new MediaRecorder(canvas.captureStream(25), { mimeType: type });
    const parts: Blob[] = [];
    recorder.ondataavailable = (event) => parts.push(event.data);
    const stopped = new Promise((resolve) => (recorder.onstop = resolve));
    recorder.start();
    await new Promise((resolve) => setTimeout(resolve, length * 1000));
    recorder.stop();
    await stopped;
    clearInterval(timer);
    const bytes = new Uint8Array(await new Blob(parts).arrayBuffer());
    let text = '';
    for (const byte of bytes) text += String.fromCharCode(byte);
    return btoa(text);
  }, seconds);
  return data === null ? null : Buffer.from(data, 'base64');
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
  priceSyp: string | null;
  floorLabel?: string;
  view?: string;
  bathrooms?: number;
  totalAreaSqm?: string;
  /** Gives the unit the first two unit tags. */
  tagged?: boolean;
  /** A document of this project (its title) linked as the unit's floor plan. */
  floorPlan?: string;
  status?: 'available' | 'reserved' | 'sold' | 'on_request';
}

export interface FixturePlan {
  name: string;
  isDefault?: boolean;
  milestones: readonly {
    labelEn: string;
    labelAr: string;
    percentage: string;
    timing: 'on_booking' | 'on_date' | 'construction_stage' | 'on_handover' | 'after_handover';
    dueDate?: string;
    constructionPct?: number;
    monthsAfterHandover?: number;
  }[];
}

export interface FixtureContact {
  fullName: string;
  title?: string;
  phone: string;
  whatsapp?: string;
  email?: string;
  languages?: readonly string[];
  isActive?: boolean;
}

export interface FixtureAmenity {
  nameAr: string;
  nameEn: string;
  categoryId: string;
}

export interface FixtureProject {
  nameAr: string;
  nameEn: string;
  descriptionAr?: string;
  descriptionEn?: string;
  /** A new one by its names, or an existing one by its id. */
  developer: { nameAr: string; nameEn: string } | { id: string };
  district: { nameAr: string; nameEn: string } | { id: string };
  location: { lng: number; lat: number };
  stage?: 'upcoming' | 'under_construction' | 'ready';
  expectedLaunchDate?: string;
  serviceChargeSypPerSqm?: string;
  ownershipType?: 'green_title_deed' | 'court_ruling' | 'regulatory_shares' | 'temporary_register';
  /** How many drawn pictures the gallery has. */
  images?: number;
  units?: readonly FixtureUnit[];
  /** From at least two categories; the amenities used come back with the project. */
  amenities?: number;
  documents?: readonly {
    type: 'brochure' | 'floor_plan' | 'master_plan' | 'video';
    title: string;
    buffer: Buffer;
  }[];
  plans?: readonly FixturePlan[];
  contacts?: readonly FixtureContact[];
  verified?: { date: string; source: string };
}

/**
 * A published project made by a Data Operator through the API, with its own developer, district
 * and licensed pictures, all of which retireCreated takes off the map again. `broker` gives the reference data a broker can already choose.
 */
export async function publishProject(
  operator: Page,
  broker: Page,
  project: FixtureProject,
): Promise<{
  id: string;
  developerId: string;
  districtId: string;
  contactIds: string[];
  amenities: FixtureAmenity[];
}> {
  const options = await apiGet<{
    layouts: (Named & { bedrooms: number })[];
    propertyTypes: Named[];
  }>(broker, '/map/filter-options');
  const newDistrict = async (names: { nameAr: string; nameEn: string }) => {
    const governorates = await apiGet<{ items: Named[] }>(
      operator,
      '/content/areas?level=governorate&active=true&pageSize=100',
    );
    const governorate =
      governorates.items.find((item) => item.nameEn === 'Damascus') ?? governorates.items[0]!;
    return created(operator, '/content/areas', {
      level: 'district',
      parentId: governorate.id,
      ...names,
      center: project.location,
    });
  };
  const districtId =
    'id' in project.district ? project.district.id : await newDistrict(project.district);
  const developerId =
    'id' in project.developer
      ? project.developer.id
      : await created(operator, '/content/developers', project.developer);
  const reference = async <T>(kind: string) =>
    (await apiGet<{ items: T[] }>(operator, `/content/reference/${kind}`)).items;
  const amenities: (FixtureAmenity & { id: string })[] = [];
  if (project.amenities) {
    const all = (await reference<FixtureAmenity & { id: string }>('amenities')).filter(
      (item) => !item.nameEn.startsWith('E2E'),
    );
    const other = all.find((item) => item.categoryId !== all[0]!.categoryId)!;
    const first = all.filter((item) => item.categoryId === all[0]!.categoryId);
    amenities.push(...first.slice(0, project.amenities - 1), other);
  }
  const id = await created(operator, '/content/projects', {
    ...(amenities.length > 0 && { amenityIds: amenities.map((item) => item.id) }),
    nameAr: project.nameAr,
    nameEn: project.nameEn,
    descriptionAr: project.descriptionAr,
    descriptionEn: project.descriptionEn,
    developerId,
    districtId,
    location: project.location,
    stage: project.stage ?? 'under_construction',
    expectedLaunchDate: project.expectedLaunchDate,
    expectedHandover: { quarter: 4, year: 2027 },
    ownershipType: project.ownershipType ?? 'green_title_deed',
    serviceChargeSypPerSqm: project.serviceChargeSypPerSqm,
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
  const documentIds = new Map<string, string>();
  for (const { type, title, buffer } of project.documents ?? []) {
    const video = type === 'video';
    const name = `${title}.${video ? 'mp4' : 'pdf'}`;
    const mimeType = video ? 'video/mp4' : 'application/pdf';
    documentIds.set(
      title,
      await uploadMedia(operator, id, { type, title, name, mimeType, buffer }),
    );
  }
  for (const plan of project.plans ?? []) {
    await created(operator, `/content/projects/${id}/payment-plans`, plan);
  }
  const contactIds: string[] = [];
  for (const contact of project.contacts ?? []) {
    contactIds.push(
      await created(operator, '/content/sales-contacts', {
        ...contact,
        developerId,
        projectIds: [id],
      }),
    );
  }
  const tags = project.units?.some((unit) => unit.tagged)
    ? (await reference<Named>('unit-tags')).slice(0, 2).map((tag) => tag.id)
    : [];
  for (const { bedrooms, tagged, floorPlan, ...unit } of project.units ?? []) {
    // A demo layout, not one an admin test left.
    const layout = options.layouts.find(
      (item) => item.bedrooms === bedrooms && !item.nameEn.startsWith('E2E'),
    );
    expect(layout, `a layout with ${bedrooms} bedrooms (pnpm db:seed:demo)`).toBeTruthy();
    await created(operator, `/content/projects/${id}/units`, {
      ...unit,
      ...(tagged && { tagIds: tags }),
      ...(floorPlan && { floorPlanMediaId: documentIds.get(floorPlan) }),
      layoutId: layout!.id,
      propertyTypeId: options.propertyTypes[0]!.id,
    });
  }
  const verified = await apiCall(
    operator,
    'post',
    `/content/projects/${id}/verify`,
    project.verified ?? { date: marketDay(), source: 'E2E: the test set it up' },
  );
  expect(verified.status, 'verify').toBe(200);
  const published = await apiCall(operator, 'post', `/content/projects/${id}/publish`);
  expect(published.status, `publish: ${JSON.stringify(published.body)}`).toBe(200);
  return { id, developerId, districtId, contactIds, amenities };
}

/**
 * Back to draft in the middle of a test, as a Data Operator would. Not the clean-up: that is
 * retireCreated, in afterAll.
 */
export async function unpublishProject(operator: Page, id: string | undefined): Promise<void> {
  if (!id) return;
  const done = await apiCall(operator, 'post', `/content/projects/${id}/unpublish`);
  expect.soft(done.status, 'unpublish').toBe(200);
}

const STORAGE_KEY = 'reih.explore.v2';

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
      currency: 'SYP',
      view,
    }),
  ] as const);
  await page.goto(`${origin}/${lang}/map`);
  await expect(page.locator('.reih-explore-map')).toHaveAttribute('aria-busy', 'false');
}
