import { Readable } from 'node:stream';
import { crc32, deflateSync } from 'node:zlib';
import { eq, inArray } from 'drizzle-orm';
import {
  createSeedRandom,
  fictionalPhone,
  inBatches,
  type SeedDb,
  seedId,
  type SeedRandom,
} from './seed-helpers.js';
import type { FileStorage } from '../../support/files/index.js';
import { parseFloor } from '../../policies/content/floor.policy.js';
import { areas } from '../../models/content/area.model.js';
import { developers } from '../../models/content/developer.model.js';
import { mediaFiles } from '../../models/content/media-file.model.js';
import { paymentPlanMilestones } from '../../models/content/payment-plan-milestone.model.js';
import { paymentPlans } from '../../models/content/payment-plan.model.js';
import { projectAmenities } from '../../models/content/project-amenity.model.js';
import { projectSalesContacts } from '../../models/content/project-sales-contact.model.js';
import { projectVerifications } from '../../models/content/project-verification.model.js';
import { projects } from '../../models/content/project.model.js';
import { salesContacts } from '../../models/content/sales-contact.model.js';
import { unitTagLinks } from '../../models/content/unit-tag-link.model.js';
import { units } from '../../models/content/unit.model.js';

export interface ContentSeedReferences {
  propertyTypes: { id: string; code: string | null }[];
  layouts: { id: string; bedrooms: number }[];
  /** In sort order, so the first is the common simplex. */
  unitLevelIds: string[];
  furnishingTypeIds: string[];
  unitTagIds: string[];
  amenityIds: string[];
}

interface ContentSeedContext {
  operatorId: string;
  references: ContentSeedReferences;
  storage: FileStorage;
}

interface GovernorateSeed {
  key: string;
  nameEn: string;
  nameAr: string;
  lng: number;
  lat: number;
  districts: readonly (readonly [
    key: string,
    nameEn: string,
    nameAr: string,
    lng: number,
    lat: number,
  ])[];
}

// Approximate center points (docs/plans/phase-s-syria.md). Only Damascus and Rural Damascus have
// districts, because the demonstration data covers them (D-04); Data Operators add the others
// (FR-DAT-03). The district centers were compared with OpenFreeMap's place labels on 2026-12-18.
const GOVERNORATES: readonly GovernorateSeed[] = [
  {
    key: 'damascus',
    nameEn: 'Damascus',
    nameAr: 'دمشق',
    lng: 36.2919,
    lat: 33.5132,
    districts: [
      ['mezzeh', 'Mezzeh', 'المزة', 36.2457, 33.5022],
      ['kafr-sousa', 'Kafr Sousa', 'كفر سوسة', 36.27, 33.496],
      ['al-malki', 'Al-Malki', 'المالكي', 36.276, 33.521],
      ['abu-rummaneh', 'Abu Rummaneh', 'أبو رمانة', 36.283, 33.522],
      ['al-muhajirin', 'Al-Muhajirin', 'المهاجرين', 36.276, 33.529],
      ['al-midan', 'Al-Midan', 'الميدان', 36.2969, 33.4933],
      ['al-mazraa', 'Al-Mazraa', 'المزرعة', 36.299, 33.526],
      ['al-qassaa', 'Al-Qassaa', 'القصاع', 36.319, 33.519],
      ['rukn-al-din', 'Rukn al-Din', 'ركن الدين', 36.2988, 33.54],
      ['dummar', 'Dummar', 'دمر', 36.2371, 33.5388],
    ],
  },
  {
    key: 'rural-damascus',
    nameEn: 'Rural Damascus',
    nameAr: 'ريف دمشق',
    lng: 36.4,
    lat: 33.57,
    districts: [
      ['jaramana', 'Jaramana', 'جرمانا', 36.3483, 33.4864],
      ['sahnaya', 'Sahnaya', 'صحنايا', 36.226, 33.4226],
      ['qudsaya', 'Qudsaya', 'قدسيا', 36.2157, 33.5475],
      ['yaafour', 'Yaafour', 'يعفور', 36.0688, 33.5285],
      ['al-tall', 'Al-Tall', 'التل', 36.312, 33.6086],
    ],
  },
  {
    key: 'aleppo',
    nameEn: 'Aleppo',
    nameAr: 'حلب',
    lng: 37.1343,
    lat: 36.2021,
    districts: [],
  },
  {
    key: 'homs',
    nameEn: 'Homs',
    nameAr: 'حمص',
    lng: 36.7234,
    lat: 34.7308,
    districts: [],
  },
  {
    key: 'hama',
    nameEn: 'Hama',
    nameAr: 'حماة',
    lng: 36.7578,
    lat: 35.1318,
    districts: [],
  },
  {
    key: 'latakia',
    nameEn: 'Latakia',
    nameAr: 'اللاذقية',
    lng: 35.7804,
    lat: 35.5317,
    districts: [],
  },
  {
    key: 'tartus',
    nameEn: 'Tartus',
    nameAr: 'طرطوس',
    lng: 35.8866,
    lat: 34.889,
    districts: [],
  },
  {
    key: 'idlib',
    nameEn: 'Idlib',
    nameAr: 'إدلب',
    lng: 36.6339,
    lat: 35.9306,
    districts: [],
  },
  {
    key: 'daraa',
    nameEn: 'Daraa',
    nameAr: 'درعا',
    lng: 36.1063,
    lat: 32.6189,
    districts: [],
  },
  {
    key: 'as-suwayda',
    nameEn: 'As-Suwayda',
    nameAr: 'السويداء',
    lng: 36.5662,
    lat: 32.709,
    districts: [],
  },
  {
    key: 'quneitra',
    nameEn: 'Quneitra',
    nameAr: 'القنيطرة',
    lng: 35.8247,
    lat: 33.1259,
    districts: [],
  },
  {
    key: 'deir-ez-zor',
    nameEn: 'Deir ez-Zor',
    nameAr: 'دير الزور',
    lng: 40.1408,
    lat: 35.3359,
    districts: [],
  },
  {
    key: 'raqqa',
    nameEn: 'Raqqa',
    nameAr: 'الرقة',
    lng: 39.013,
    lat: 35.9528,
    districts: [],
  },
  {
    key: 'al-hasakah',
    nameEn: 'Al-Hasakah',
    nameAr: 'الحسكة',
    lng: 40.748,
    lat: 36.5024,
    districts: [],
  },
];

const point = (lng: number, lat: number) => `SRID=4326;POINT(${lng} ${lat})`;
const areaId = (key: string) => seedId('area', key);

/**
 * Illustrative prices of one m² in new Syrian pounds (D-02), not market prices: a unit costs from a
 * few million to some tens of millions, less in the countryside than in the city.
 */
const PRICE_PER_SQM = { damascus: [90_000, 260_000], countryside: [35_000, 110_000] } as const;

const DISTRICTS = GOVERNORATES.flatMap((governorate) =>
  governorate.districts.map(([key, , , lng, lat]) => ({
    id: areaId(key),
    lng,
    lat,
    pricePerSqm: PRICE_PER_SQM[governorate.key === 'damascus' ? 'damascus' : 'countryside'],
  })),
);

/** FR-DAT-03, FR-LOC-04: the 14 governorates of Syria, and the districts of Damascus and its countryside. */
export async function seedAreas(db: SeedDb): Promise<void> {
  await db.transaction(async (tx) => {
    await tx
      .insert(areas)
      .values(
        GOVERNORATES.map(({ key, nameEn, nameAr, lng, lat }) => ({
          id: areaId(key),
          level: 'governorate' as const,
          nameEn,
          nameAr,
          center: point(lng, lat),
        })),
      )
      .onConflictDoNothing();
    await tx
      .insert(areas)
      .values(
        GOVERNORATES.flatMap((governorate) =>
          governorate.districts.map(([key, nameEn, nameAr, lng, lat]) => ({
            id: areaId(key),
            parentId: areaId(governorate.key),
            level: 'district' as const,
            nameEn,
            nameAr,
            center: point(lng, lat),
          })),
        ),
      )
      .onConflictDoNothing();
  });
}

// ---------- Building blocks shared by the demo and load seeds ----------

const LICENSE_NOTE = 'self-produced';
const INSERT_BATCH = 1_000;
const DAY_MS = 24 * 60 * 60 * 1000;
const STALE_DAYS = 20; // FR-PRJ-03: older than the default threshold of 14 days.

const daysFromNow = (days: number) => new Date(Date.now() + days * DAY_MS);
const isoDate = (date: Date) => date.toISOString().slice(0, 10);

/** FR-DAT-05: everything about a project's stage and dates that publishing asks for. */
function buildLifecycle(random: SeedRandom, index: number) {
  const thisYear = new Date().getUTCFullYear();
  const stage = (['under_construction', 'upcoming', 'ready'] as const)[index % 3] as
    'under_construction' | 'upcoming' | 'ready';
  if (stage === 'ready') {
    return { stage, actualHandoverDate: isoDate(daysFromNow(-random.int(30, 700))) };
  }
  return {
    stage,
    handoverQuarter: random.int(1, 4),
    handoverYear: thisYear + (stage === 'upcoming' ? random.int(2, 4) : random.int(1, 3)),
    ...(stage === 'upcoming'
      ? { expectedLaunchDate: isoDate(daysFromNow(random.int(30, 300))) }
      : {}),
  };
}

/** Most projects have a green title deed; one in five has one of the other ownership types. */
function buildOwnership(random: SeedRandom) {
  const draw = random.next();
  if (draw < 0.1) return { ownershipType: 'court_ruling' as const };
  if (draw < 0.15) return { ownershipType: 'regulatory_shares' as const };
  if (draw < 0.2) return { ownershipType: 'temporary_register' as const };
  return { ownershipType: 'green_title_deed' as const };
}

const scatter = (random: SeedRandom, center: { lng: number; lat: number }, spread: number) =>
  point(
    Number((center.lng + random.float(-spread, spread)).toFixed(6)),
    Number((center.lat + random.float(-spread, spread)).toFixed(6)),
  );

type MilestoneTemplate = readonly [
  labelEn: string,
  labelAr: string,
  percentage: string,
  timing: 'on_booking' | 'on_date' | 'construction_stage' | 'on_handover' | 'after_handover',
  extra?: { constructionPct?: number; monthsAfterHandover?: number; dueInDays?: number },
];

// BR-02: each of these totals exactly 100%, which the database checks at commit. The name is a field of
// one language, and the interface opens in Arabic (owner decision of 2026-12-24).
const PLAN_TEMPLATES: readonly { name: string; milestones: readonly MilestoneTemplate[] }[] = [
  {
    name: 'خطة 60/40',
    milestones: [
      ['On booking', 'عند الحجز', '10.00', 'on_booking'],
      [
        'During construction',
        'أثناء البناء',
        '50.00',
        'construction_stage',
        { constructionPct: 50 },
      ],
      ['On handover', 'عند التسليم', '40.00', 'on_handover'],
    ],
  },
  {
    name: 'خطة ما بعد التسليم',
    milestones: [
      ['On booking', 'عند الحجز', '10.00', 'on_booking'],
      [
        'During construction',
        'أثناء البناء',
        '40.00',
        'construction_stage',
        { constructionPct: 60 },
      ],
      ['On handover', 'عند التسليم', '20.00', 'on_handover'],
      ['After handover', 'بعد التسليم', '30.00', 'after_handover', { monthsAfterHandover: 24 }],
    ],
  },
  {
    name: 'خطة بمواعيد محددة',
    milestones: [
      ['On booking', 'عند الحجز', '20.00', 'on_booking'],
      ['Second payment', 'الدفعة الثانية', '30.00', 'on_date', { dueInDays: 180 }],
      ['On handover', 'عند التسليم', '50.00', 'on_handover'],
    ],
  },
];

function buildPlan(scope: string, projectId: string, templateIndex: number, isDefault: boolean) {
  const template = PLAN_TEMPLATES[
    templateIndex % PLAN_TEMPLATES.length
  ] as (typeof PLAN_TEMPLATES)[number];
  const id = seedId('payment-plan', scope, projectId, templateIndex);
  return {
    plan: { id, projectId, name: template.name, isDefault },
    milestones: template.milestones.map(([labelEn, labelAr, percentage, timing, extra], index) => ({
      id: seedId('payment-plan-milestone', id, index),
      planId: id,
      seq: index + 1,
      labelEn,
      labelAr,
      percentage,
      timing,
      constructionPct: extra?.constructionPct,
      monthsAfterHandover: extra?.monthsAfterHandover,
      dueDate: extra?.dueInDays === undefined ? undefined : isoDate(daysFromNow(extra.dueInDays)),
    })),
  };
}

/** The label and its sort key come from the one floor rule the API uses (FR-DAT-08, FR-UNT-03). */
function floorOf(label: string) {
  const floor = parseFloor(label);
  if (!floor) throw new Error(`Seed floor label ${label} is not accepted`);
  return { floorLabel: floor.label, floorSortKey: floor.sortKey };
}

function buildFloor(random: SeedRandom, { floors }: Fit) {
  if (floors === 'ground') return floorOf('G');
  if (floors === 'top') return floorOf(String(random.int(5, 14)));
  const roll = random.next();
  if (roll < 0.03) return floorOf('B');
  if (roll < 0.08) return floorOf('G');
  if (roll < 0.11) return floorOf('M');
  return floorOf(String(random.int(1, 14)));
}

/** "A-3-02": building A, floor 3, the second unit there. Unique in a project. */
function unitNumberer() {
  const onFloor = new Map<string, number>();
  return (floorLabel: string) => {
    const serial = (onFloor.get(floorLabel) ?? 0) + 1;
    onFloor.set(floorLabel, serial);
    return `A-${floorLabel}-${String(serial).padStart(2, '0')}`;
  };
}

function buildStatus(random: SeedRandom) {
  const roll = random.next();
  if (roll < 0.65) return 'available' as const;
  if (roll < 0.8) return 'reserved' as const;
  if (roll < 0.95) return 'sold' as const;
  return 'on_request' as const;
}

/** In Arabic, like the names of the payment plans. */
const VIEWS = [
  'إطلالة على قاسيون',
  'إطلالة على المدينة',
  'إطلالة على الحديقة',
  'إطلالة على الباحة',
  'إطلالة على الشارع',
];

/**
 * What a property type may be: its fewest bedrooms, its floors, and its area for a number of bedrooms. Its
 * share says how often it is built: most units are apartments.
 */
interface Fit {
  share: number;
  bedroomsMin: number;
  floors: 'any' | 'ground' | 'top';
  area: (bedrooms: number) => readonly [min: number, max: number];
}
const flatArea: Fit['area'] = (bedrooms) => [35 + bedrooms * 45, 60 + bedrooms * 60];
const FITS: Readonly<Record<string, Fit>> = {
  apartment: { share: 6, bedroomsMin: 0, floors: 'any', area: flatArea },
  garden_apartment: { share: 1, bedroomsMin: 1, floors: 'ground', area: flatArea },
  roof_apartment: { share: 1, bedroomsMin: 1, floors: 'top', area: flatArea },
  // From 200 m² with 3 bedrooms.
  villa: {
    share: 1,
    bedroomsMin: 3,
    floors: 'ground',
    area: (bedrooms) => [65 + bedrooms * 45, 120 + bedrooms * 55],
  },
  // From 160 m² with 3 bedrooms.
  attached_villa: {
    share: 1,
    bedroomsMin: 3,
    floors: 'ground',
    area: (bedrooms) => [25 + bedrooms * 45, 60 + bedrooms * 60],
  },
};
/** A type an admin added: only an apartment is a studio. */
const OTHER_FIT: Fit = { share: 1, bedroomsMin: 1, floors: 'any', area: flatArea };

function buildUnits(
  scope: string,
  projectId: string,
  count: number,
  references: ContentSeedReferences,
  priceRange: readonly [min: number, max: number],
) {
  const random = createSeedRandom(`units:${scope}:${projectId}`);
  const pricePerSqm = random.int(...priceRange);
  const unitNumberOn = unitNumberer();
  const fitOf = (code: string | null) => FITS[code ?? ''] ?? OTHER_FIT;
  const types = references.propertyTypes.flatMap((type) =>
    Array.from({ length: fitOf(type.code).share }, () => type),
  );

  return Array.from({ length: count }, (_, index) => {
    const type = random.pick(types);
    const fit = fitOf(type.code);
    const layout = random.pick(
      references.layouts.filter(({ bedrooms }) => bedrooms >= fit.bedroomsMin),
    );
    const internalArea = random.int(...fit.area(layout.bedrooms));
    const status = buildStatus(random);
    // Whole tens of thousands of SYP from whole numbers, so no float reaches a price.
    const price = Math.round((internalArea * pricePerSqm) / 10_000) * 10_000;
    const floor = buildFloor(random, fit);
    return {
      id: seedId('unit', scope, projectId, index),
      projectId,
      unitNumber: unitNumberOn(floor.floorLabel),
      propertyTypeId: type.id,
      layoutId: layout.id,
      unitLevelId: (random.next() < 0.85
        ? references.unitLevelIds[0]
        : random.pick(references.unitLevelIds)) as string,
      furnishingTypeId: random.pick(references.furnishingTypeIds),
      bathrooms: layout.bedrooms + 1,
      internalAreaSqm: `${internalArea}.00`,
      totalAreaSqm: `${internalArea + random.int(0, 25)}.00`,
      ...floor,
      view: random.pick(VIEWS),
      priceSyp: status === 'on_request' ? null : `${price}.00`,
      status,
    };
  });
}

/** A self-made image: a diagonal two-color gradient, written as a PNG without any library. */
function renderPlaceholderPng(seed: string, width = 640, height = 360): Buffer {
  const random = createSeedRandom(`placeholder:${seed}`);
  const color = () => [random.int(30, 225), random.int(30, 225), random.int(30, 225)] as const;
  const [from, to] = [color(), color()];

  const stride = width * 3 + 1;
  const pixels = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y += 1) {
    const row = y * stride; // The first byte of each row stays 0: no PNG filter.
    for (let x = 0; x < width; x += 1) {
      const mix = (x / width + y / height) / 2;
      for (let channel = 0; channel < 3; channel += 1) {
        pixels[row + 1 + x * 3 + channel] = Math.round(
          (from[channel] as number) * (1 - mix) + (to[channel] as number) * mix,
        );
      }
    }
  }

  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const checksum = Buffer.alloc(4);
    checksum.writeUInt32BE(crc32(body));
    return Buffer.concat([length, body, checksum]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8); // 8-bit RGB, no interlacing.

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(pixels)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const storePlaceholder = (storage: FileStorage, seed: string, directory: string) =>
  storage.save(Readable.from([renderPlaceholderPng(seed)]), {
    directory,
    maxBytes: 10 * 1024 * 1024, // FR-DAT-06: images up to 10 MB.
    allowed: ['png'],
  });

type Rows<T extends { $inferInsert: unknown }> = T['$inferInsert'][];

/** Everything of one or more projects that belongs in the same transaction. */
async function insertProjectGraph(
  db: SeedDb,
  graph: {
    projects: Rows<typeof projects>;
    verifications: Rows<typeof projectVerifications>;
    plans: Rows<typeof paymentPlans>;
    milestones: Rows<typeof paymentPlanMilestones>;
    amenities: Rows<typeof projectAmenities>;
    contacts: Rows<typeof projectSalesContacts>;
    units: Rows<typeof units>;
    unitTags?: Rows<typeof unitTagLinks>;
  },
): Promise<void> {
  const insertAll = async <T extends object>(
    rows: readonly T[],
    insert: (batch: T[]) => Promise<unknown>,
  ) => {
    for (const batch of inBatches(rows, INSERT_BATCH)) {
      await insert(batch);
    }
  };

  await db.transaction(async (tx) => {
    await insertAll(graph.projects, (rows) =>
      tx.insert(projects).values(rows).onConflictDoNothing(),
    );
    await insertAll(graph.verifications, (rows) =>
      tx.insert(projectVerifications).values(rows).onConflictDoNothing(),
    );
    await insertAll(graph.plans, (rows) =>
      tx.insert(paymentPlans).values(rows).onConflictDoNothing(),
    );
    await insertAll(graph.milestones, (rows) =>
      tx.insert(paymentPlanMilestones).values(rows).onConflictDoNothing(),
    );
    await insertAll(graph.amenities, (rows) =>
      tx.insert(projectAmenities).values(rows).onConflictDoNothing(),
    );
    await insertAll(graph.contacts, (rows) =>
      tx.insert(projectSalesContacts).values(rows).onConflictDoNothing(),
    );
    await insertAll(graph.units, (rows) => tx.insert(units).values(rows).onConflictDoNothing());
    await insertAll(graph.unitTags ?? [], (rows) =>
      tx.insert(unitTagLinks).values(rows).onConflictDoNothing(),
    );
  });
}

// ---------- Demo seed (D-02) ----------

export const DEMO_PROJECT_COUNT = 30;

// Invented names. The first names and the second names make 30 different pairs.
const DEMO_DEVELOPERS = [
  ['lumera', 'Lumera Estates', 'لوميرا العقارية'],
  ['qamar-hills', 'Qamar Hills Developments', 'تلال القمر للتطوير'],
  ['zafran-stone', 'Zafran Stone Properties', 'حجر الزعفران العقارية'],
  ['rumman', 'Rumman Living', 'رمّان للسكن'],
  ['areej-courtyard', 'Areej Courtyard Developments', 'أريج الدار للتطوير'],
  ['noor-vantage', 'Noor Vantage Homes', 'بيوت أفق النور'],
] as const;

const DEMO_FIRST_NAMES = [
  ['Amber', 'العنبر'],
  ['Cedar', 'الأرز'],
  ['Mulberry', 'التوت'],
  ['Olive', 'الزيتون'],
  ['Apricot', 'المشمش'],
  ['Garnet', 'العقيق'],
  ['Walnut', 'الجوز'],
  ['Indigo', 'النيلي'],
  ['Jasmine', 'الياسمين'],
  ['Damask Rose', 'الوردة الشامية'],
] as const;

const DEMO_SECOND_NAMES = [
  ['Residences', 'مساكن'],
  ['Heights', 'مرتفعات'],
  ['Gardens', 'حدائق'],
  ['Towers', 'أبراج'],
  ['Court', 'باحة'],
  ['Terraces', 'شرفات'],
] as const;

const DEMO_SOURCE = 'Fictional sample data created by the REIH team (D-02)';

/** D-02: fictional developers and 30 published projects, each complete under FR-DAT-05. */
export async function seedDemoContent(db: SeedDb, context: ContentSeedContext): Promise<void> {
  const { operatorId, references, storage } = context;

  const developerRows = DEMO_DEVELOPERS.map(([key, nameEn, nameAr]) => ({
    id: seedId('developer', 'demo', key),
    nameEn,
    nameAr,
    descriptionEn: `${nameEn} is a fictional developer used for the REIH demonstration.`,
    descriptionAr: `${nameAr} شركة تطوير خيالية مخصصة لعرض منصة REIH.`,
  }));
  const contactRows = DEMO_DEVELOPERS.flatMap(([key], developerIndex) =>
    [0, 1].map((contactIndex) => ({
      id: seedId('sales-contact', 'demo', key, contactIndex),
      developerId: seedId('developer', 'demo', key),
      fullName: `Demo Sales Manager ${developerIndex * 2 + contactIndex + 1}`,
      title: 'Sales manager',
      phone: fictionalPhone(developerIndex * 2 + contactIndex + 1),
      whatsapp: fictionalPhone(developerIndex * 2 + contactIndex + 1),
      email: `sales.${key}.${contactIndex + 1}@example.test`,
      languages: ['ar', 'en'],
      verifiedAt: isoDate(new Date()),
      verificationSource: DEMO_SOURCE,
    })),
  );

  const graph: Parameters<typeof insertProjectGraph>[1] = {
    projects: [],
    verifications: [],
    plans: [],
    milestones: [],
    amenities: [],
    contacts: [],
    units: [],
    unitTags: [],
  };

  for (let index = 0; index < DEMO_PROJECT_COUNT; index += 1) {
    const random = createSeedRandom(`demo-project:${index}`);
    const id = seedId('project', 'demo', index);
    const [firstEn, firstAr] = DEMO_FIRST_NAMES[index % DEMO_FIRST_NAMES.length] as readonly [
      string,
      string,
    ];
    const [secondEn, secondAr] = DEMO_SECOND_NAMES[index % DEMO_SECOND_NAMES.length] as readonly [
      string,
      string,
    ];
    const developer = DEMO_DEVELOPERS[
      index % DEMO_DEVELOPERS.length
    ] as (typeof DEMO_DEVELOPERS)[number];
    const district = DISTRICTS[index % DISTRICTS.length] as (typeof DISTRICTS)[number];
    // Every sixth project is past the stale threshold, so the badge can be shown (FR-PRJ-03).
    const verifiedAt = daysFromNow(index % 6 === 5 ? -STALE_DAYS : -random.int(0, 10));

    graph.projects.push({
      id,
      developerId: seedId('developer', 'demo', developer[0]),
      districtId: district.id,
      nameEn: `${firstEn} ${secondEn}`,
      nameAr: `${secondAr} ${firstAr}`,
      descriptionEn: `${firstEn} ${secondEn} is a fictional project created for the REIH demonstration.`,
      descriptionAr: `${secondAr} ${firstAr} مشروع خيالي أُنشئ لعرض منصة REIH.`,
      location: scatter(random, district, 0.005),
      ...buildLifecycle(random, index),
      ...buildOwnership(random),
      serviceChargeSypSqm: `${random.int(30, 130) * 10}.00`,
      status: 'published',
      publishedAt: verifiedAt,
      lastVerifiedAt: verifiedAt,
      lastVerificationSource: DEMO_SOURCE,
      createdBy: operatorId,
      updatedBy: operatorId,
    });
    graph.verifications.push({
      id: seedId('project-verification', 'demo', index),
      projectId: id,
      verifiedAt,
      source: DEMO_SOURCE,
      verifiedBy: operatorId,
    });

    for (const [templateOffset, isDefault] of [
      [0, true],
      [1, false],
    ] as const) {
      const { plan, milestones } = buildPlan('demo', id, index + templateOffset, isDefault);
      graph.plans.push(plan);
      graph.milestones.push(...milestones);
    }

    for (const amenityId of random.sample(references.amenityIds, random.int(5, 8))) {
      graph.amenities.push({ projectId: id, amenityId });
    }
    for (const contactIndex of [0, 1]) {
      graph.contacts.push({
        projectId: id,
        salesContactId: seedId('sales-contact', 'demo', developer[0], contactIndex),
      });
    }

    const projectUnits = buildUnits(
      'demo',
      id,
      random.int(12, 40),
      references,
      district.pricePerSqm,
    );
    graph.units.push(...projectUnits);
    for (const unit of projectUnits) {
      if (random.next() < 0.3) {
        for (const unitTagId of random.sample(references.unitTagIds, random.int(1, 2))) {
          graph.unitTags?.push({ unitId: unit.id, unitTagId });
        }
      }
    }
  }

  await db.transaction(async (tx) => {
    await tx.insert(developers).values(developerRows).onConflictDoNothing();
    await tx.insert(salesContacts).values(contactRows).onConflictDoNothing();
    await insertProjectGraph(tx, graph);
  });

  await seedDemoImages(db, storage, operatorId);
}

/** BR-14: two self-made images per project. Only a missing row writes a file. */
async function seedDemoImages(db: SeedDb, storage: FileStorage, operatorId: string): Promise<void> {
  const images = Array.from({ length: DEMO_PROJECT_COUNT }, (_, index) =>
    (['Exterior view', 'Building view'] as const).map((title, displayOrder) => ({
      id: seedId('media-file', 'demo', index, displayOrder),
      projectId: seedId('project', 'demo', index),
      title,
      displayOrder,
    })),
  ).flat();

  const existing = new Set(
    (
      await db
        .select({ id: mediaFiles.id })
        .from(mediaFiles)
        .where(
          inArray(
            mediaFiles.id,
            images.map(({ id }) => id),
          ),
        )
    ).map(({ id }) => id),
  );

  for (const image of images.filter(({ id }) => !existing.has(id))) {
    const stored = await storePlaceholder(storage, image.id, 'seed/demo');
    await db
      .insert(mediaFiles)
      .values({
        ...image,
        type: 'image',
        filePath: stored.key,
        mimeType: stored.mimeType,
        sizeBytes: stored.sizeBytes,
        sourceNote: DEMO_SOURCE,
        licenseNote: LICENSE_NOTE,
        uploadedBy: operatorId,
      })
      .onConflictDoNothing();
  }
}

// ---------- Load seed (NFR-01 to NFR-05) ----------

export interface LoadSeedSize {
  projects: number;
  units: number;
  /** NFR-03: projects with exactly 500 units. */
  largeProjects: number;
  developers: number;
}

/** NFR-05 and NFR-03. */
export const FULL_LOAD_SIZE: LoadSeedSize = {
  projects: 5_000,
  units: 250_000,
  largeProjects: 50,
  developers: 200,
};

const LARGE_PROJECT_UNITS = 500;
const PROJECTS_PER_TRANSACTION = 100;
const LOAD_SOURCE = 'Synthetic data for load tests (NFR-05)';

/** Units per project: varied, but adding up to exactly size.units. */
export function planUnitCounts(size: LoadSeedSize): number[] {
  const { projects: projectCount, units: unitCount, largeProjects } = size;
  const smallProjects = projectCount - largeProjects;
  const smallUnits = unitCount - largeProjects * LARGE_PROJECT_UNITS;
  if (smallProjects <= 0 || smallUnits < smallProjects) {
    throw new RangeError('The load size leaves too few units for the other projects');
  }

  const base = Math.floor(smallUnits / smallProjects);
  const counts = Array.from({ length: smallProjects }, (_, index) =>
    index < smallUnits % smallProjects ? base + 1 : base,
  );
  // Move units between pairs, so the total stays the same while the sizes differ.
  const random = createSeedRandom('load-unit-counts');
  for (let index = 0; index + 1 < counts.length; index += 2) {
    const moved = random.int(0, Math.min(base - 1, 30));
    counts[index] = (counts[index] as number) + moved;
    counts[index + 1] = (counts[index + 1] as number) - moved;
  }

  // The large projects are spread evenly through the list.
  const step = Math.floor(projectCount / Math.max(largeProjects, 1));
  const result: number[] = [];
  let small = 0;
  let large = 0;
  for (let index = 0; index < projectCount; index += 1) {
    if (large < largeProjects && index % step === 0) {
      result.push(LARGE_PROJECT_UNITS);
      large += 1;
    } else {
      result.push(counts[small] as number);
      small += 1;
    }
  }
  return result;
}

/**
 * NFR-05: every project is published and complete under FR-DAT-05. Each transaction holds a whole
 * group of projects, so a stopped run resumes by skipping the groups already there.
 */
export async function seedLoadContent(
  db: SeedDb,
  context: ContentSeedContext & {
    size?: LoadSeedSize;
    onProgress?: (doneProjects: number, totalProjects: number) => void;
  },
): Promise<void> {
  const { operatorId, references, storage, size = FULL_LOAD_SIZE, onProgress } = context;
  const unitCounts = planUnitCounts(size);

  const developerIds = Array.from({ length: size.developers }, (_, index) =>
    seedId('developer', 'load', index),
  );
  const contactIds = developerIds.map((_, index) => seedId('sales-contact', 'load', index));

  for (const batch of inBatches(
    developerIds.map((id, index) => {
      const number = String(index + 1).padStart(3, '0');
      return { id, nameEn: `Load Developer ${number}`, nameAr: `مطور اختبار ${number}` };
    }),
    INSERT_BATCH,
  )) {
    await db.insert(developers).values(batch).onConflictDoNothing();
  }
  for (const batch of inBatches(
    contactIds.map((id, index) => {
      const number = String(index + 1).padStart(4, '0');
      return {
        id,
        developerId: developerIds[index] as string,
        fullName: `Load Contact ${number}`,
        phone: fictionalPhone(101 + index),
        email: `load.${number}@example.test`,
        languages: ['ar', 'en'],
      };
    }),
    INSERT_BATCH,
  )) {
    await db.insert(salesContacts).values(batch).onConflictDoNothing();
  }

  const placeholder = await loadPlaceholder(db, storage);
  const indexes = Array.from({ length: size.projects }, (_, index) => index);
  let done = 0;

  for (const group of inBatches(indexes, PROJECTS_PER_TRANSACTION)) {
    done += group.length;
    const lastId = seedId('project', 'load', group[group.length - 1] as number);
    const [alreadyThere] = await db
      .select({ id: projects.id })
      .from(projects)
      .where(eq(projects.id, lastId));
    if (alreadyThere) {
      onProgress?.(done, size.projects);
      continue;
    }

    const graph: Parameters<typeof insertProjectGraph>[1] = {
      projects: [],
      verifications: [],
      plans: [],
      milestones: [],
      amenities: [],
      contacts: [],
      units: [],
    };
    const media: Rows<typeof mediaFiles> = [];

    for (const index of group) {
      const random = createSeedRandom(`load-project:${index}`);
      const id = seedId('project', 'load', index);
      const number = String(index + 1).padStart(5, '0');
      const developerIndex = index % size.developers;
      const verifiedAt = daysFromNow(random.next() < 0.05 ? -STALE_DAYS : -random.int(0, 10));
      const district = random.pick(DISTRICTS);

      graph.projects.push({
        id,
        developerId: developerIds[developerIndex] as string,
        districtId: district.id,
        nameEn: `Load Project ${number}`,
        nameAr: `مشروع اختبار ${number}`,
        location: scatter(random, district, 0.02),
        ...buildLifecycle(random, index),
        ...buildOwnership(random),
        status: 'published',
        publishedAt: verifiedAt,
        lastVerifiedAt: verifiedAt,
        lastVerificationSource: LOAD_SOURCE,
        createdBy: operatorId,
        updatedBy: operatorId,
      });
      graph.verifications.push({
        id: seedId('project-verification', 'load', index),
        projectId: id,
        verifiedAt,
        source: LOAD_SOURCE,
        verifiedBy: operatorId,
      });
      media.push({
        id: seedId('media-file', 'load', index),
        projectId: id,
        type: 'image',
        title: 'Placeholder image',
        filePath: placeholder.key,
        mimeType: placeholder.mimeType,
        sizeBytes: placeholder.sizeBytes,
        sourceNote: LOAD_SOURCE,
        licenseNote: LICENSE_NOTE,
        uploadedBy: operatorId,
      });

      const { plan, milestones } = buildPlan('load', id, index, true);
      graph.plans.push(plan);
      graph.milestones.push(...milestones);

      for (const amenityId of random.sample(references.amenityIds, 5)) {
        graph.amenities.push({ projectId: id, amenityId });
      }
      graph.contacts.push({ projectId: id, salesContactId: contactIds[developerIndex] as string });
      graph.units.push(
        ...buildUnits('load', id, unitCounts[index] as number, references, district.pricePerSqm),
      );
    }

    await db.transaction(async (tx) => {
      await insertProjectGraph(tx, graph);
      await tx.insert(mediaFiles).values(media).onConflictDoNothing();
    });
    onProgress?.(done, size.projects);
  }
}

/** All load projects share one image file, so the disk holds it once. */
async function loadPlaceholder(db: SeedDb, storage: FileStorage) {
  const [existing] = await db
    .select({
      key: mediaFiles.filePath,
      mimeType: mediaFiles.mimeType,
      sizeBytes: mediaFiles.sizeBytes,
    })
    .from(mediaFiles)
    .where(eq(mediaFiles.id, seedId('media-file', 'load', 0)));
  return existing ?? storePlaceholder(storage, 'load', 'seed/load');
}
