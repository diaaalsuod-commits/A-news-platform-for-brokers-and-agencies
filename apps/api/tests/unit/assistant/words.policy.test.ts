import type { AssistantModelOutput } from '@reih/contracts';
import { describe, expect, it } from 'vitest';
import {
  namesPound,
  withSaidCurrency,
} from '../../../src/policies/assistant/currency-words.policy.js';
import { placeName } from '../../../src/policies/assistant/place-synonyms.policy.js';

describe('BR-03 the currency of a message', () => {
  it.each([
    'لحد 30 مليون ليرة',
    'بخمس ملايين ليره سورية',
    'السعر بالليرة',
    'ثلاثة آلاف ليرات',
    'ليرتين',
    'أقل من 30000000 ل.س',
    '30000000 ل.س.',
    '٣٠ مليون ل س',
    'لِيرة',
    'under 30 million SYP',
    '30000000syp',
    'up to 5 million Syrian pounds',
    '20 million liras',
    'S.P. 20,000,000',
    '£20,000,000',
  ])('names the pound: %s', (message) => {
    expect(namesPound(message)).toBe(true);
  });

  it.each([
    'خليها لحد 120 ألف',
    'شقة باليرموك بأقل من 30 مليون',
    '100 ألف يورو',
    '300 مليون قديمة',
    'a unit in a compound under 200000',
    'up to 90000 euros',
    'شقة لسا ما خلصت',
  ])('does not: %s', (message) => {
    expect(namesPound(message)).toBe(false);
  });

  const said = (price_currency: AssistantModelOutput['price_currency']) =>
    ({ price_currency }) as AssistantModelOutput;

  it('SYP needs the word; any other currency of the model stays', () => {
    expect(withSaidCurrency(said('SYP'), 'لحد 120 ألف').price_currency).toBe('NOT_SAID');
    expect(withSaidCurrency(said('SYP'), 'لحد 120 ألف ليرة').price_currency).toBe('SYP');
    for (const other of ['EUR', 'TRY', 'OTHER', 'NOT_SAID'] as const) {
      expect(withSaidCurrency(said(other), 'لحد 120 ألف').price_currency).toBe(other);
    }
  });
});

describe('FR-AIA-05 places with another name', () => {
  it('«الشام» is دمشق and «ريف الشام» is ريف دمشق, and no other name changes', () => {
    expect(placeName('الشام')).toBe('دمشق');
    expect(placeName(' ريف  الشام ')).toBe('ريف دمشق');
    for (const name of ['المزة', 'شام سنتر', 'constructor', 'دمشق']) {
      expect(placeName(name)).toBe(name);
    }
  });
});
