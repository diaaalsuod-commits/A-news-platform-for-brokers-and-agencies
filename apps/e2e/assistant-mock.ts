import type { Page } from '@playwright/test';
import { messages } from '@reih/i18n';

/**
 * The map explorer with the assistant, on answers written here: no log-in, no server and no database, so
 * nothing is written and nothing is asked of a language model. For the pictures of the panel and for axe.
 * The projects are those of the demo seed (D-02), with the units of a day that never was.
 */
export type Lang = 'ar' | 'en';
export type AnswerKind = 'results' | 'alternatives' | 'clarify' | 'project' | 'unavailable';

const id = (number: number) => `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`;
const both = (ar: string, en: string) => ({ ar, en });

const DISTRICTS = {
  mezzeh: { id: id(11), name: both('المزة', 'Mezzeh'), lng: 36.2457, lat: 33.5022 },
  mazraa: { id: id(12), name: both('المزرعة', 'Al-Mazraa'), lng: 36.299, lat: 33.526 },
  malki: { id: id(13), name: both('المالكي', 'Al-Malki'), lng: 36.276, lat: 33.521 },
};
export const PROJECTS = {
  amber: {
    id: id(21),
    name: both('مساكن العنبر', 'Amber Residences'),
    at: [36.2262, 33.5061],
    fromSyp: '17920000.00',
  },
  garnet: {
    id: id(22),
    name: both('أبراج العقيق', 'Garnet Towers'),
    at: [36.2579, 33.4928],
    fromSyp: '24080000.00',
  },
  /** Upcoming: drawn without a price. */
  mulberry: {
    id: id(23),
    name: both('حدائق التوت', 'Mulberry Gardens'),
    at: [36.2771, 33.5222],
    fromSyp: null,
  },
};
const TYPES = {
  flat: both('شقة', 'Apartment'),
  roof: both('شقة روف', 'Roof apartment'),
};
const LAYOUTS = {
  two: both('غرفتا نوم وصالون', '2 bedrooms and salon'),
  three: both('3 غرف نوم وصالون', '3 bedrooms and salon'),
};

type Unit = [
  project: keyof typeof PROJECTS,
  district: keyof typeof DISTRICTS,
  type: keyof typeof TYPES,
  layout: keyof typeof LAYOUTS,
  size: string,
  syp: number,
  more?: { stale?: boolean; upcoming?: boolean },
];
const RESULTS: Unit[] = [
  ['amber', 'mezzeh', 'flat', 'two', '128.00', 17_920_000],
  ['amber', 'mezzeh', 'roof', 'two', '141.00', 19_740_000],
  ['garnet', 'mezzeh', 'flat', 'three', '172.00', 24_080_000, { stale: true }],
  ['amber', 'mezzeh', 'flat', 'three', '189.00', 26_460_000],
  ['garnet', 'mezzeh', 'roof', 'three', '204.00', 28_560_000, { stale: true }],
];
const ALTERNATIVES: Unit[] = [
  ['mulberry', 'malki', 'flat', 'two', '131.00', 31_440_000, { upcoming: true }],
  ['mulberry', 'malki', 'flat', 'two', '146.00', 35_040_000, { upcoming: true }],
];

/** Fills a message of the API as the API does: the tags become Unicode isolates. */
const text = (message: string, values: Record<string, string> = {}) =>
  message
    .replace(/<ltr>/g, '\u2066')
    .replace(/<auto>/g, '\u2068')
    .replace(/<\/(?:ltr|auto)>/g, '\u2069')
    .replace(/\{(\w+)\}/g, (_all, name: string) => values[name] ?? `{${name}}`);

function answerOf(kind: AnswerKind, lang: Lang) {
  const copy = messages[lang].assistant;
  const million = (amount: string) =>
    lang === 'ar' ? `\u2066${amount}\u2069 ل.س` : `SYP ${amount}`;
  const place = (key: keyof typeof DISTRICTS) => `\u2068${DISTRICTS[key].name[lang]}\u2069`;
  const wish = (district: keyof typeof DISTRICTS, amount: string) =>
    [
      place(district),
      TYPES.flat[lang],
      text(copy.request.price, { range: text(copy.range.max, { max: million(amount) }) }),
    ].join(copy.separator);
  const unit = ([project, district, type, layout, size, syp, more]: Unit, index: number) => ({
    unitId: id(100 + index),
    unitNumber: `A-${index + 2}-01`,
    project: {
      id: PROJECTS[project].id,
      name: PROJECTS[project].name[lang],
      stage: more?.upcoming ? 'upcoming' : 'under_construction',
      preliminary: more?.upcoming ?? false,
    },
    district: { id: DISTRICTS[district].id, name: DISTRICTS[district].name[lang] },
    propertyType: { id: id(31), name: TYPES[type][lang] },
    layout: { id: id(41), name: LAYOUTS[layout][lang] },
    size,
    price: {
      syp: `${syp}.00`,
      converted: { currency: 'EUR', amount: (syp / 127).toFixed(2) },
    },
    lastVerifiedOn: more?.stale ? '2026-12-03' : '2026-12-21',
    stale: more?.stale ?? false,
  });
  const nothing = {
    conversationId: id(1),
    speechText: `summary: ${kind}`,
    items: [],
    total: 0,
    options: [],
    project: null,
    general: false,
    notes: [] as string[],
    data: null as object | null,
    map: null,
    rate: null,
  };
  const units = (list: Unit[], total: number, priceMax: string) => ({
    ...nothing,
    items: list.map(unit),
    total,
    rate: { currency: 'EUR', sypPerUnit: '127.00000000', effectiveDate: '2026-12-20' },
    map: {
      locations: [],
      view: null,
      developerId: null,
      currency: 'EUR',
      priceMin: null,
      priceMax,
      handoverFrom: null,
      handoverTo: null,
      stages: [],
      propertyTypeIds: [],
      layoutIds: [],
      sizeMin: null,
      sizeMax: null,
    },
  });

  switch (kind) {
    case 'results':
      return {
        ...units(RESULTS, 12, '236220.48'),
        kind: 'RESULTS',
        displayText: text(copy.found, {
          count: text(copy.counts.units.other, { count: '12' }),
          request: wish('mezzeh', '30,000,000'),
        }),
      };
    case 'alternatives':
      return {
        ...units(ALTERNATIVES, 2, '283464.57'),
        kind: 'ALTERNATIVES',
        displayText: `${text(copy.notFound, { request: wish('malki', '30,000,000') })}${copy.separator}${text(
          copy.butPrice,
          { count: text(copy.counts.units.two, { count: '2' }), price: million('36,000,000') },
        )}`,
      };
    case 'clarify':
      return {
        ...nothing,
        kind: 'CLARIFY',
        displayText: copy.which.place,
        options: [DISTRICTS.mazraa, DISTRICTS.mezzeh].map((item) => ({
          id: item.id,
          name: item.name[lang],
        })),
      };
    case 'project': {
      const project = PROJECTS.garnet.name[lang];
      const quarter = text(messages[lang].dates.quarter, { quarter: '4', year: '2027' });
      const day = lang === 'ar' ? '3 كانون الأول 2026' : '3 Dec 2026';
      return {
        ...nothing,
        kind: 'PROJECT_INFO',
        project: { id: PROJECTS.garnet.id, name: project },
        displayText: [
          text(copy.info.expectedHandover, { project: `\u2068${project}\u2069`, quarter }),
          text(copy.info.verified, { date: day }),
          copy.stale,
        ].join(' '),
      };
    }
    case 'unavailable':
      return { ...nothing, kind: 'UNAVAILABLE', displayText: copy.unavailable };
  }
}

/** What the broker asks to get each answer. */
export const QUESTIONS: Record<AnswerKind, Record<Lang, string>> = {
  results: both('في شقة بالمزة بأقل من 30 مليون؟', 'Apartment in Mezzeh under 30 million?'),
  alternatives: both('شقة بالمالكي لحد 30 مليون', 'Apartment in Al-Malki up to 30 million'),
  clarify: both('شو في شقق بالمزعة؟', 'Any apartments in Mazzaa?'),
  project: both('إيمتى تسليم أبراج العقيق؟', 'When is the handover of Garnet Towers?'),
  unavailable: both('في فيلا بيعفور؟', 'Is there a villa in Yaafour?'),
};

/**
 * Opens the map with its panel closed. The next question gets `next.kind`, once `next.hold` has ended.
 * `pins` are the projects on the map: axe gets the one that is drawn without a text, because it cannot
 * measure a price that the panel covers.
 */
export async function openMockedMap(page: Page, lang: Lang, pins = Object.values(PROJECTS)) {
  const next: { kind: AnswerKind; hold: Promise<void> } = {
    kind: 'results',
    hold: Promise.resolve(),
  };
  const bodies: Record<string, unknown> = {
    '/me': {
      user: {
        id: id(2),
        email: 'broker@example.test',
        fullName: lang === 'ar' ? 'وسيط تجريبي' : 'Sample Broker',
        mobile: null,
        whatsapp: null,
        jobTitle: null,
        brokerLicenseNo: null,
        photoUrl: null,
      },
      role: 'broker',
      agency: { id: id(3), nameAr: 'وكالة تجريبية', nameEn: 'Sample Agency' },
      preferences: { language: lang, currency: 'EUR' },
    },
    '/auth/csrf': { token: 'x' },
    '/map/filter-options': { governorates: [], developers: [], propertyTypes: [], layouts: [] },
    '/map/projects': {
      type: 'FeatureCollection',
      total: pins.length,
      priceFilter: null,
      features: pins.map((project) => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: project.at },
        properties: {
          id: project.id,
          name: project.name[lang],
          stage: project.fromSyp ? 'under_construction' : 'upcoming',
          minPriceSyp: project.fromSyp,
        },
      })),
    },
  };
  await page.route('**/api/v1/**', async (route) => {
    const path = new URL(route.request().url()).pathname.replace('/api/v1', '');
    if (path === '/assistant/messages') {
      const { kind, hold } = next;
      await hold;
      return route.fulfill({ json: answerOf(kind, lang) });
    }
    const json = bodies[path];
    return json ? route.fulfill({ json }) : route.fulfill({ status: 404, json: {} });
  });
  await page.goto(`https://app.localhost/${lang}/map`);
  return next;
}
