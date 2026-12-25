import { type AssistantModelOutput, assistantModelOutputSchema } from '@reih/contracts';
import { describe, expect, it } from 'vitest';
import { basicReading } from '../../../src/policies/assistant/basic-reader.policy.js';
import { languageOf, smallTalk } from '../../../src/policies/assistant/small-talk.policy.js';

const names = {
  places: [
    ...['دمشق', 'Damascus', 'ريف دمشق', 'Rural Damascus', 'درعا', 'Daraa', 'حلب', 'Aleppo'],
    ...['المزة', 'Mezzeh', 'كفر سوسة', 'Kafr Sousa', 'المالكي', 'Al-Malki', 'التل', 'Al-Tall'],
    ...['ركن الدين', 'Rukn al-Din', 'أبو رمانة', 'Abu Rummaneh', 'باب توما', 'Bab Touma'],
  ],
  types: ['apartment', 'garden_apartment', 'roof_apartment', 'villa', 'attached_villa'],
};
const read = (message: string, hasSearch = false) => basicReading(message, names, hasSearch);
type Set = AssistantModelOutput['set'];

describe('FR-AIA-07 the basic reader', () => {
  it.each<[string, Set]>([
    ['هل هناك شقه في دمشق', { property_type: 'apartment', places: ['دمشق'] }],
    ['هل هناك شقة في المزة؟', { property_type: 'apartment', places: ['المزة'] }],
    ['بدي شقه بالمزه', { property_type: 'apartment', places: ['المزة'] }],
    ['مرحبا، في شقة بالمزة؟', { property_type: 'apartment', places: ['المزة'] }],
    ['في فيلا بريف دمشق؟', { property_type: 'villa', places: ['ريف دمشق'] }],
    ['شقة بالشام', { property_type: 'apartment', places: ['دمشق'] }],
    ['فيلا في ريف الشام', { property_type: 'villa', places: ['ريف دمشق'] }],
    ['شقق كفرسوسة', { property_type: 'apartment', places: ['كفر سوسة'] }],
    ['شقة روف بأبو رمانة', { property_type: 'roof_apartment', places: ['أبو رمانة'] }],
    ['شقة أرضية مع حديقة في التل', { property_type: 'garden_apartment', places: ['التل'] }],
    ['استوديو بباب توما', { bedrooms_min: 0, bedrooms_max: 0, places: ['باب توما'] }],
    [
      'شقة بالمزة غرفتين وصالون',
      { property_type: 'apartment', places: ['المزة'], bedrooms_min: 2 },
    ],
    ['شقة بثلاث غرف نوم في حلب', { property_type: 'apartment', bedrooms_min: 3, places: ['حلب'] }],
    ['بيت 4 غرف في درعا', { bedrooms_min: 4, places: ['درعا'] }],
    [
      'شقة بالمزة بأقل من 30 مليون',
      { property_type: 'apartment', places: ['المزة'], price_max: 30_000_000 },
    ],
    [
      'شقة في المالكي تحت ٣٠ مليون ليرة سورية',
      { property_type: 'apartment', places: ['المالكي'], price_max: 30_000_000 },
    ],
    ['فيلا أكثر من 50 مليون', { property_type: 'villa', price_min: 50_000_000 }],
    ['شقة لحد 1.5 مليون ل.س', { property_type: 'apartment', price_max: 1_500_000 }],
    ['شقة لحد عشرين مليون', { property_type: 'apartment', price_max: 20_000_000 }],
    ['شقة 25 مليون كحد أقصى', { property_type: 'apartment', price_max: 25_000_000 }],
    ['شقة بأقل من 30,000,000 ليرة', { property_type: 'apartment', price_max: 30_000_000 }],
    [
      'شقة أكثر من 10 مليون تحت 20 مليون',
      { property_type: 'apartment', price_min: 10_000_000, price_max: 20_000_000 },
    ],
    ['Is there an apartment in Damascus?', { property_type: 'apartment', places: ['Damascus'] }],
    ['Hello, any villas in Al-Malki?', { property_type: 'villa', places: ['Al-Malki'] }],
    [
      '3 bedroom apartment in Kafr Sousa under 30 million',
      {
        bedrooms_min: 3,
        property_type: 'apartment',
        places: ['Kafr Sousa'],
        price_max: 30_000_000,
      },
    ],
    [
      'two bedroom flat in rukn al-din up to 40m',
      {
        bedrooms_min: 2,
        property_type: 'apartment',
        places: ['Rukn al-Din'],
        price_max: 40_000_000,
      },
    ],
    ['بالمزة', { places: ['المزة'] }],
  ])('reads: %s', (message, set) => {
    const output = read(message);
    expect(output?.set).toEqual(set);
    expect(output).toMatchObject({
      intent: 'SEARCH_UNITS',
      mode: 'NEW',
      price_unit: 'UNSPECIFIED',
    });
    // The same type as the model's answer.
    expect(assistantModelOutputSchema(names.types as [string]).safeParse(output).success).toBe(
      true,
    );
  });

  it('BR-03 says SYP only when the message names the pound', () => {
    expect(read('شقة لحد 20 مليون ليرة')?.price_currency).toBe('SYP');
    expect(read('شقة لحد 20 مليون')?.price_currency).toBe('NOT_SAID');
  });

  it.each([
    ['another currency', 'شقة بالمزة بأقل من 100 ألف يورو'],
    ['another currency in English', 'Apartment in Mezzeh under 100 thousand euros'],
    ['old pounds', 'شقة بالمزة بأقل من 3 مليار ليرة قديمة'],
    ['a vague size', 'شقة صغيرة بالمزة'],
    ['a vague price', 'شقة رخيصة في دمشق'],
    ['a room without a number', 'في غرفة بدمشق؟'],
    ['several places', 'شقة في دمشق أو درعا'],
    ['several places without a word between', 'شقة دمشق درعا'],
    ['a place it does not know', 'شقة بالبرامكة'],
    ['a project question', 'متى تسليم مشروع أبراج الزيتون؟'],
    ['a general question', 'كم شقة عندكم في دمشق؟'],
    ['an open question', 'شو في عندكم؟'],
    ['a superlative', 'أرخص شقة في دمشق'],
    ['a wish', 'شقة مفروشة بالمزة'],
    ['a negation', 'شقة مو بالمزة'],
    ['a price without a bound', 'شقة بالمزة 30 مليون'],
    ['a small number', 'شقة تحت 80'],
    ['a size', 'شقة بالمزة فوق 100 متر'],
    ['a handover', 'شقة بالمزة تسليم 2027'],
    ['a number of two words', 'شقة لحد خمسة وعشرين مليون'],
    ['two bounds that make no range', 'شقة فوق 50 مليون تحت 20 مليون'],
    ['two kinds of home', 'شقة فيلا بالمزة'],
    ['a follow-up', 'وبثلاث غرف؟'],
    ['general chat', 'اكتب لي قصيدة'],
    ['nothing', '؟'],
  ])('declines %s: %s', (_what, message) => {
    expect(read(message)).toBeNull();
  });

  it('declines what may refine a search that is there, and reads what names a home again', () => {
    expect(read('بالمالكي', true)).toBeNull();
    expect(read('بأقل من 20 مليون', true)).toBeNull();
    expect(read('شقة بالمالكي', true)?.set.places).toEqual(['المالكي']);
  });

  it('declines a type that is not offered', () => {
    expect(basicReading('فيلا بالمزة', { ...names, types: ['apartment'] }, false)).toBeNull();
  });
});

describe('FR-AIA-07 small talk without a language model', () => {
  it.each([
    ['مرحبا', 'greeting'],
    ['السلام عليكم!', 'greeting'],
    ['مرحبا كيف حالك', 'howAreYou'],
    ['أهلين، شو اسمك؟', 'name'],
    ['شكراً كتير', 'thanks'],
    ['يعطيك العافيه', 'thanks'],
    ['مع السلامة', 'goodbye'],
    ['ماذا تستطيع أن تفعل؟', 'help'],
    ['Hi there!', 'greeting'],
    ['hello, how are you today?', 'howAreYou'],
    ["What's your name?", 'name'],
    ['Thank you very much', 'thanks'],
  ] as const)('%s is %s', (message, kind) => {
    expect(smallTalk(message)).toBe(kind);
  });

  it.each(['مرحبا، في شقة بالمزة؟', 'كيف الطقس اليوم؟', 'شكرا، وبدرعا؟', '', '👍', 'constructor'])(
    'is more than small talk, or nothing: %s',
    (message) => {
      expect(smallTalk(message)).toBeNull();
    },
  );

  it('answers in the language of the message', () => {
    expect(languageOf('مرحبا')).toBe('ar');
    expect(languageOf('Hello')).toBe('en');
  });
});
