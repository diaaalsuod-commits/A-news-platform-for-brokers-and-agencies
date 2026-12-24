import { type AssistantItem, assistantTopicValues } from '@reih/contracts';
import { type Locale, messages } from '@reih/i18n';
import { describe, expect, it } from 'vitest';
import {
  alternativesText,
  currencyText,
  fixedText,
  noResultsText,
  type ProjectFacts,
  projectText,
  requestText,
  resultsText,
  unknownText,
  whichText,
} from '../../../src/policies/assistant/answer-text.policy.js';
import { EMPTY_SEARCH, type Search } from '../../../src/policies/assistant/conversation.policy.js';
import { fill, spoken } from '../../../src/policies/assistant/text-format.policy.js';

const ID = '6a1f3c1e-0000-4000-8000-000000000001';
const item = (over: Partial<AssistantItem> = {}): AssistantItem => ({
  unitId: ID,
  unitNumber: '101',
  project: { id: ID, name: 'واحة قاسيون', stage: 'ready', preliminary: false },
  district: { id: ID, name: 'المزة' },
  propertyType: { id: ID, name: 'شقة روف' },
  layout: { id: ID, name: '3 غرف نوم وصالون' },
  size: '95.00',
  price: { syp: '27500000.00', converted: null },
  lastVerifiedOn: '2026-12-15',
  stale: false,
  ...over,
});
const list = (items: AssistantItem[], total = items.length) => ({ items, total, rate: null });
/** Without the marks that are only for the direction of the text. */
const seen = (text: { displayText: string }) => spoken(text.displayText);
const NO_NAMES = { place: null, project: null, developer: null, propertyType: null };
const request = (search: Partial<Search>, names = {}, price = {}, language: Locale = 'ar') =>
  spoken(
    requestText(
      { ...EMPTY_SEARCH, ...search },
      { ...NO_NAMES, ...names },
      { min: null, max: null, ...price },
      language,
    ),
  );

describe('FR-AIA-01 the request as it was understood', () => {
  it('names every filter', () => {
    const search: Partial<Search> = {
      bedroomsMin: 3,
      price: { min: null, max: 30_000_000, unit: 'UNSPECIFIED', currency: 'SYP' },
      areaMin: 90,
      areaMax: 120,
      stage: 'READY',
      handoverTo: { year: 2027, quarter: 2 },
      sort: 'PRICE_ASC',
    };
    const names = { place: 'المزة', propertyType: 'شقة' };
    expect(request(search, names, { max: '30000000' })).toBe(
      'المزة، شقة، غرف النوم: 3 أو أكثر، السعر: حتى 30,000,000 ل.س، المساحة: من 90 م² إلى 120 م²، ' +
        'جاهز، التسليم: حتى الربع 2 من 2027، الأرخص أولًا',
    );
    expect(request(search, { place: 'Mezzeh' }, { max: '30000000' }, 'en')).toBe(
      'Mezzeh, bedrooms: 3 or more, price: up to SYP 30,000,000, size: 90 m² to 120 m², ' +
        'Ready, handover: up to Q2 2027, cheapest first',
    );
  });

  it('BR-03 an amount in euros or in old pounds has its SYP amount beside it', () => {
    const euros = { min: null, max: 200_000, unit: 'UNSPECIFIED', currency: 'EUR' } as const;
    expect(request({ price: euros }, {}, { max: '28000000' })).toBe(
      'السعر: حتى EUR 200,000 (28,000,000 ل.س)',
    );
    const old = { min: null, max: 2_000_000_000, unit: 'OLD_POUND', currency: 'SYP' } as const;
    expect(request({ price: old }, {}, { max: '20000000' })).toBe(
      'السعر: حتى 2,000,000,000 ليرة قديمة (20,000,000 ل.س)',
    );
  });

  it('a studio, one year, and nothing at all', () => {
    expect(request({ bedroomsMin: 0, bedroomsMax: 0 })).toBe('استوديو');
    const year = { year: 2027, quarter: null };
    expect(request({ handoverFrom: year, handoverTo: year })).toBe('التسليم: 2027');
    expect(request({})).toBe('كل الوحدات المتاحة');
  });
});

describe('FR-AIA-01 the units that match', () => {
  it('shows price, size, type, layout, district and verification of each', () => {
    expect(seen(resultsText(list([item()], 1), 'المزة', 'ar'))).toBe(
      'نعم، توجد وحدة واحدة ضمن طلبك (المزة).\n' +
        '• واحة قاسيون (المزة): شقة روف، 3 غرف نوم وصالون، 95 م²، 27,500,000 ل.س. ' +
        'آخر تحقق 15 كانون الأول 2026.',
    );
  });

  it('says how many there are when it shows only the first', () => {
    const text = seen(resultsText(list([item(), item()], 12), 'المزة', 'ar'));
    expect(text).toContain('توجد 12 وحدة ضمن');
    expect(text).toContain('هذه أول 2:');
  });

  it.each([
    [1, 'وحدة واحدة', 'وحدة واحدة'],
    [2, 'وحدتان', 'وحدتان'],
    [3, '3 وحدات', 'ثلاث وحدات'],
    [8, '8 وحدات', 'ثماني وحدات'],
    [10, '10 وحدات', 'عشر وحدات'],
    [11, '11 وحدة', 'إحدى عشرة وحدة'],
    [40, '40 وحدة', 'أربعون وحدة'],
  ])(
    'counts %i in Arabic with a feminine verb, in the text and in the speech',
    (total, text, speech) => {
      const units = list([item()], total);
      const found = resultsText(units, 'المزة', 'ar');
      expect(seen(found)).toContain(`نعم، توجد ${text} ضمن طلبك (المزة).`);
      expect(found.speechText).toContain(`نعم، توجد ${speech} ضمن طلبك.`);
      for (const rule of [{ rule: 'price', maxSyp: '1' }, { rule: 'nearby' }] as const) {
        const other = alternativesText(units, 'المزة', rule, 'ar');
        expect(seen(other)).toContain(`لكن توجد ${text} خارج طلبك`);
        expect(other.speechText).toContain(`لكن توجد ${speech} خارج طلبك`);
      }
    },
  );

  it('BR-07 BR-06 a stale and an upcoming project say so, in the text and stale in the speech', () => {
    const old = item({
      stale: true,
      project: { id: ID, name: 'X', stage: 'upcoming', preliminary: true },
    });
    const { displayText, speechText } = resultsText(list([old]), 'x', 'ar');
    expect(displayText).toContain('بيانات قديمة. مبدئي.');
    expect(speechText).toContain('البيانات قديمة');
  });

  it('BR-03 a converted price stands beside the SYP price, with the rate and its date', () => {
    const converted = item({
      price: { syp: '27500000.00', converted: { currency: 'EUR', amount: '196428.50' } },
    });
    const rate = { currency: 'EUR', sypPerUnit: '140', effectiveDate: '2026-12-01' };
    const text = seen(resultsText({ items: [converted], total: 1, rate }, 'x', 'ar'));
    expect(text).toContain('27,500,000 ل.س (EUR 196,428.50)');
    expect(text).toContain('سعر الصرف: 140 ل.س لكل EUR بتاريخ 1 كانون الأول 2026.');
  });

  it('FR-AIA-06 the speech is short, in words, with no marks and no list', () => {
    expect(resultsText(list([item(), item()], 4), 'المزة', 'ar').speechText).toBe(
      'نعم، توجد أربع وحدات ضمن طلبك. أولها شقة روف في مشروع واحة قاسيون، السعر سبعة وعشرون ' +
        'مليونًا وخمسمئة ألف ليرة سورية، وآخر تحقق 15 كانون الأول 2026.',
    );
    expect(resultsText(list([item()], 1), 'x', 'en').speechText).toContain(
      'price 27,500,000 Syrian pounds',
    );
  });

  it('numbers inside Arabic are isolated left to right', () => {
    expect(resultsText(list([item()]), 'x', 'ar').displayText).toContain(
      '\u206627,500,000\u2069 ل.س',
    );
  });
});

describe('FR-AIA-03 when nothing matches', () => {
  it('begins with «لا يوجد», never with yes, and says that the units are outside the request', () => {
    const price = alternativesText(
      list([item()]),
      'المزة',
      { rule: 'price', maxSyp: '36000000' },
      'ar',
    );
    expect(seen(price)).toMatch(
      /^لا يوجد ضمن طلبك \(المزة\)، لكن توجد وحدة واحدة خارج طلبك .*36,000,000 ل\.س/,
    );
    const nearby = alternativesText(list([item()]), 'المزة', { rule: 'nearby' }, 'ar');
    expect(seen(nearby)).toMatch(/^لا يوجد ضمن طلبك \(المزة\)، لكن .* أقرب الأحياء/);
    for (const { displayText, speechText } of [price, nearby]) {
      expect(displayText).not.toContain('نعم');
      expect(speechText).toMatch(/^لا يوجد/);
    }
  });

  it('names what was tried in vain', () => {
    const text = (price: boolean, nearbyDistricts: number | null) =>
      seen(noResultsText('يعفور', { price, nearbyDistricts }, 'ar'));
    expect(text(true, 3)).toBe(
      'لا يوجد ضمن طلبك (يعفور)، ولا بسعر أعلى بنسبة 20%، ولا في أقرب الأحياء ضمن 5 كم. ' +
        'جرّب سعرًا أو مكانًا آخر.',
    );
    expect(text(false, 0)).toContain('ولا يوجد حي آخر ضمن 5 كم');
    expect(text(false, null)).toBe('لا يوجد ضمن طلبك (يعفور). جرّب سعرًا أو مكانًا آخر.');
  });
});

describe('FR-AIA-04 questions about a project', () => {
  const facts: ProjectFacts = {
    name: 'الياسمين',
    stage: 'under_construction',
    expectedLaunch: null,
    expectedHandover: { quarter: 4, year: 2027 },
    actualHandover: null,
    developer: 'شركة الشام',
    ownership: 'green_title_deed',
    serviceCharge: { syp: '1500.00', converted: null },
    amenities: ['مسبح', 'Gym'],
    plan: {
      name: 'خطة 20/80',
      milestones: [
        {
          label: 'دفعة أولى',
          percentage: '20.00',
          timing: 'on_booking',
          dueDate: null,
          constructionPct: null,
          monthsAfterHandover: null,
        },
        {
          label: 'الباقي',
          percentage: '80.00',
          timing: 'on_date',
          dueDate: '2027-06-01',
          constructionPct: null,
          monthsAfterHandover: null,
        },
      ],
    },
    prices: {
      min: { syp: '20000000', converted: null },
      max: { syp: '50000000', converted: null },
      available: 7,
    },
    verifiedOn: '2026-12-15',
    stale: false,
  };
  const ask = (topic: Parameters<typeof projectText>[0], over: Partial<ProjectFacts> = {}) =>
    seen(projectText(topic, { ...facts, ...over }, 'ar'));

  it.each([
    ['HANDOVER', 'التسليم المتوقع لمشروع الياسمين: الربع 4 من 2027.'],
    ['STAGE', 'مرحلة مشروع الياسمين: قيد الإنشاء.'],
    [
      'PAYMENT_PLAN',
      'خطة الدفع الافتراضية لمشروع الياسمين هي خطة 20/80: 20% دفعة أولى (عند الحجز)، 80% الباقي (في 1 حزيران 2027).',
    ],
    ['DEVELOPER', 'مطوّر مشروع الياسمين: شركة الشام.'],
    ['OWNERSHIP', 'نوع التملك في مشروع الياسمين: طابو أخضر.'],
    ['SERVICE_CHARGE', 'رسوم الخدمة في مشروع الياسمين: 1,500 ل.س لكل م².'],
    ['AMENITIES', 'مرافق مشروع الياسمين: مسبح، Gym.'],
    [
      'PRICES',
      'أسعار الوحدات المتاحة في مشروع الياسمين: من 20,000,000 ل.س إلى 50,000,000 ل.س. المتاح: 7 وحدات.',
    ],
  ] as const)('%s, with the day of the verification', (topic, answer) => {
    expect(ask(topic)).toBe(`${answer} آخر تحقق من بيانات المشروع: 15 كانون الأول 2026.`);
  });

  it('any other topic is not available, whatever is stored', () => {
    expect(ask('OTHER')).toBe('هذه المعلومة غير متوفرة في REIH.');
    expect(ask(null)).toBe('هذه المعلومة غير متوفرة في REIH.');
  });

  it('says when nothing is recorded, instead of inventing', () => {
    const nothing = {
      expectedHandover: null,
      plan: null,
      serviceCharge: null,
      amenities: [],
      prices: null,
    };
    expect(ask('HANDOVER', nothing)).toContain('لا يوجد موعد تسليم مسجّل');
    expect(ask('PAYMENT_PLAN', nothing)).toContain('لا توجد خطة دفع مسجّلة');
    expect(ask('SERVICE_CHARGE', nothing)).toContain('غير مسجّلة');
    expect(ask('AMENITIES', nothing)).toContain('لا توجد مرافق مسجّلة');
    expect(ask('PRICES', nothing)).toContain('لا توجد وحدات متاحة');
  });

  it('BR-05 the actual handover never replaces the expected one', () => {
    const text = ask('HANDOVER', { actualHandover: '2027-10-09' });
    expect(text).toContain('الربع 4 من 2027');
    expect(text).toContain('9 تشرين الأول 2027');
  });

  it('BR-07 BR-06 marks stale and preliminary data', () => {
    expect(ask('STAGE', { stale: true, stage: 'upcoming', expectedLaunch: '2027-02-01' })).toBe(
      'مرحلة مشروع الياسمين: قادم. الإطلاق المتوقع: 1 شباط 2027. ' +
        'آخر تحقق من بيانات المشروع: 15 كانون الأول 2026. بيانات قديمة. مبدئي.',
    );
  });

  it('answers every topic in both languages, with no value forgotten', () => {
    for (const language of ['ar', 'en'] as const) {
      for (const topic of assistantTopicValues) {
        expect(projectText(topic, facts, language).displayText).not.toMatch(/[{}<>]/);
      }
    }
  });
});

describe('the fixed texts', () => {
  it('exist in both languages', () => {
    for (const language of ['ar', 'en'] as const) {
      const texts = [
        ...(
          ['whichProject', 'askOldPounds', 'choiceExpired', 'outOfScope', 'unavailable'] as const
        ).map((key) => fixedText(key, language)),
        ...(['place', 'project', 'developer'] as const).flatMap((field) => [
          whichText(field, language),
          unknownText(field, language),
        ]),
        currencyText(['SYP', 'EUR'], language),
      ];
      for (const { displayText, speechText } of texts) {
        expect(displayText).not.toMatch(/[{}<>]/);
        expect(speechText).toBe(spoken(displayText));
      }
    }
  });

  it('a value of the database is never read as a placeholder or a tag', () => {
    expect(fill('{name}', { name: '<ltr>{count}</ltr>' })).toBe('<ltr>{count}</ltr>');
    expect(() => fill('{name}')).toThrow('{name}');
  });

  it('the units have every plural form that Arabic asks for', () => {
    expect(Object.keys(messages.ar.assistant.units)).toEqual([
      'one',
      'two',
      'few',
      'many',
      'other',
    ]);
  });
});
