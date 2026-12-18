import { describe, expect, it } from 'vitest';
import { ApiError } from '../api/errors';
import {
  displaySearch,
  formatAmount,
  formatMoneyAmount,
  formatPercent,
  formatRate,
  handoverText,
  LINK_MAX_AGE_MS,
  linksAreOld,
  openProjectSchema,
  parseUnitsList,
  plansTotal,
  rangeEnds,
  serializeUnitsList,
  groupSearch,
  initials,
  languageNames,
  refusalOf,
  whatsappLink,
  UNITS_LIST_START,
  type UnitsListState,
  unitsListSearch,
} from './project-model';

const money = (syp: string) => ({ syp, converted: null });

describe('amounts on the project card (FR-LOC-01, BR-03)', () => {
  it.each(['en', 'ar'])('BR-03 groups thousands with Latin digits and drops only .00 (%s)', (l) => {
    expect(formatAmount('1450000.00', l)).toBe('1,450,000');
    expect(formatAmount('394826.41', l)).toBe('394,826.41');
    expect(formatAmount('18.50', l)).toBe('18.50');
    expect(formatAmount('1076', l)).toBe('1,076');
    expect(formatAmount('0.00', l)).toBe('0');
  });

  it.each(['en', 'ar'])(
    'BR-03 SYP is shown in whole pounds, rounded half up; others keep decimals (%s)',
    (l) => {
      expect(formatMoneyAmount('1450000.00', 'SYP', l)).toBe('1,450,000');
      expect(formatMoneyAmount('1450000.50', 'SYP', l)).toBe('1,450,001');
      expect(formatMoneyAmount('1450000.49', 'SYP', l)).toBe('1,450,000');
      expect(formatMoneyAmount('999999999999.99', 'SYP', l)).toBe('1,000,000,000,000');
      expect(formatMoneyAmount('394826.41', 'EUR', l)).toBe('394,826.41');
      expect(formatMoneyAmount('394826.00', 'EUR', l)).toBe('394,826');
    },
  );

  it('BR-03 the largest stored amount keeps every digit (no float)', () => {
    expect(formatAmount('999999999999.99', 'en')).toBe('999,999,999,999.99');
    expect(formatAmount('100000000000.01', 'ar')).toBe('100,000,000,000.01');
  });

  it('a text that is not an amount is shown as it is', () => {
    expect(formatAmount('', 'en')).toBe('');
    expect(formatAmount('n/a', 'ar')).toBe('n/a');
  });

  it('FR-LOC-01 a rate shows no trailing zeros', () => {
    expect(formatRate('3.67250000')).toBe('3.6725');
    expect(formatRate('4.00000000')).toBe('4');
    expect(formatRate('10')).toBe('10');
  });

  it('BR-02 FR-PRJ-05 a plan adds up to exactly 100%, with no float error', () => {
    const plan = ['33.33', '33.33', '33.34'].map((percentage) => ({ percentage }));
    expect(formatPercent(plansTotal(plan))).toBe('100%');
    expect(formatPercent('33.33')).toBe('33.33%');
    expect(formatPercent('12.50')).toBe('12.5%');
    expect(formatPercent('10.00')).toBe('10%');
  });

  it('FR-PRJ-02 a range whose ends are equal is one price', () => {
    expect(rangeEnds({ min: money('900000.00'), max: money('900000.00') })).toEqual(
      money('900000.00'),
    );
    const range = { min: money('1.00'), max: money('2.00') };
    expect(rangeEnds(range)).toBe(range);
  });
});

describe('the card query and its links', () => {
  it('FR-LOC-01 FR-LOC-02 asks for the display currency and the area unit', () => {
    expect(displaySearch({ currency: 'USD', areaUnit: 'sqft' })).toBe('currency=USD&areaUnit=sqft');
  });

  it('FR-PRJ-02 a handover is its quarter and year', () => {
    expect(handoverText({ quarter: 4, year: 2027 })).toBe('Q4 2027');
  });

  it('FR-PRJ-06 links are old four minutes after the card arrived, or when the clock went back', () => {
    const at = 1_000_000;
    expect(linksAreOld(at, at)).toBe(false);
    expect(linksAreOld(at, at + LINK_MAX_AGE_MS - 1)).toBe(false);
    expect(linksAreOld(at, at + LINK_MAX_AGE_MS)).toBe(true);
    expect(linksAreOld(at, at - 1)).toBe(true);
  });
});

describe('the open card kept for the tab', () => {
  it('FR-CNT-01 keeps the project, its tab and nothing else', () => {
    const open = {
      id: '00000000-0000-4000-8000-000000000001',
      tab: 'seller',
      unitId: null,
      full: false,
    };
    expect(openProjectSchema.parse({ ...open, phone: '+971500000000' })).toEqual(open);
    expect(openProjectSchema.safeParse({ ...open, tab: 'history' }).success).toBe(false);
    // Saved before the unit card existed.
    expect(openProjectSchema.parse({ id: open.id, tab: 'units', full: true }).unitId).toBeNull();
  });
});

describe('the seller (FR-PRJ-07, FR-CNT-01, FR-CNT-03)', () => {
  it('BR-10 a suspended agency and an unavailable contact are refusals; other failures are not', () => {
    expect(refusalOf(new ApiError('AGENCY_SUSPENDED', 403))).toBe('agency');
    expect(refusalOf(new ApiError('CONTACT_NOT_AVAILABLE', 403))).toBe('contact');
    expect(refusalOf(new ApiError('TOO_MANY_REQUESTS', 429, {}, 600))).toBeNull();
    expect(refusalOf(new ApiError('SERVICE_UNAVAILABLE', 503))).toBeNull();
    expect(refusalOf(new ApiError('NETWORK_ERROR', 0))).toBeNull();
    expect(refusalOf(new Error('x'))).toBeNull();
  });

  it('FR-CNT-03 WhatsApp opens the number without its plus sign', () => {
    expect(whatsappLink('+971501234567')).toBe('https://wa.me/971501234567');
  });

  it('FR-PRJ-07 languages by name in the language of the screen', () => {
    expect(languageNames(['ar', 'en'], 'en')).toEqual(['Arabic', 'English']);
    expect(languageNames(['ar', 'en'], 'ar')).toEqual(['العربية', 'الإنجليزية']);
    expect(languageNames(['not a code'], 'en')).toEqual(['not a code']);
  });

  it('FR-PRJ-07 a developer with no logo shows its initials', () => {
    expect(initials('Sahil Developments')).toBe('SD');
    expect(initials('  emaar ')).toBe('E');
    expect(initials('ساحل للتطوير العقاري')).toBe('سل');
  });
});

describe('the units lists', () => {
  const PROJECT = '00000000-0000-4000-8000-000000000001';
  const UNIT = '00000000-0000-4000-8000-000000000002';
  const left: UnitsListState = {
    status: 'all',
    sort: 'price',
    order: 'desc',
    page: 3,
    unitId: UNIT,
  };

  it('FR-UNT-03 the full list opens on the available units by floor, 20 a page', () => {
    expect(unitsListSearch(UNITS_LIST_START)).toBe(
      'sort=floor&order=asc&page=1&pageSize=20&status=available',
    );
    expect(unitsListSearch(left)).toBe('sort=price&order=desc&page=3&pageSize=20');
  });

  it('FR-UNT-01 a group lists the first 20 available units of its layout', () => {
    expect(groupSearch(UNIT)).toBe(`status=available&layoutId=${UNIT}&sort=floor&pageSize=20`);
  });

  it('SRS 3.1 the list comes back for the same project only', () => {
    const saved = serializeUnitsList(PROJECT, left);
    expect(parseUnitsList(saved, PROJECT)).toEqual(left);
    expect(parseUnitsList(saved, UNIT)).toEqual(UNITS_LIST_START);
    expect(parseUnitsList(null, PROJECT)).toEqual(UNITS_LIST_START);
    expect(parseUnitsList('{not json', PROJECT)).toEqual(UNITS_LIST_START);
    const bad = serializeUnitsList(PROJECT, { ...left, page: 0 });
    expect(parseUnitsList(bad, PROJECT)).toEqual(UNITS_LIST_START);
  });
});
