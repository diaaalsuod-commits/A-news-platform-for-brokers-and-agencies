import type { AssistantModelOutput } from '@reih/contracts';
import type { PromptState } from '../policies/assistant/system-prompt.policy.js';

/** The answer of the second round: a currency that is not named has a word of its own, and "from" exists. */
interface ExpectedAnswer extends Omit<AssistantModelOutput, 'set' | 'price_currency'> {
  set: AssistantModelOutput['set'] & {
    handover_from_year?: number;
    handover_from_quarter?: number;
  };
  price_currency: NonNullable<AssistantModelOutput['price_currency']> | 'NOT_SAID';
}

const search: ExpectedAnswer = {
  intent: 'SEARCH_UNITS',
  mode: 'NEW',
  set: {},
  clear: [],
  topic: null,
  price_unit: 'UNSPECIFIED',
  price_currency: 'NOT_SAID',
};

/**
 * AI-T, second round: 10 new questions, written with their expected answers before the prompt was changed
 * on 2026-12-24. An expected answer is never changed after a run.
 */
export const TRY_QUESTIONS_2: readonly {
  kind: string;
  message: string;
  state?: PromptState;
  expected: ExpectedAnswer;
}[] = [
  {
    kind: 'no currency',
    message: 'بدي شقة بالمزرعة لحد 22 مليون',
    expected: {
      ...search,
      set: { place_text: 'المزرعة', property_type: 'apartment', price_max: 22_000_000 },
    },
  },
  {
    kind: 'no currency',
    message: 'Villas in Qudsaya over 60 million',
    expected: {
      ...search,
      set: { place_text: 'Qudsaya', property_type: 'villa', price_min: 60_000_000 },
    },
  },
  {
    kind: 'no currency',
    message: 'أبحث عن شقة في صحنايا لا يتجاوز سعرها 35 مليونًا',
    expected: {
      ...search,
      set: { place_text: 'صحنايا', property_type: 'apartment', price_max: 35_000_000 },
    },
  },
  {
    kind: 'studio',
    message: 'في استوديو بالبرامكة؟',
    expected: { ...search, set: { place_text: 'البرامكة', bedrooms_min: 0, bedrooms_max: 0 } },
  },
  {
    kind: 'studio',
    message: 'Looking for a studio in Jaramana that is ready now',
    expected: {
      ...search,
      set: { place_text: 'Jaramana', bedrooms_min: 0, bedrooms_max: 0, stage: 'READY' },
    },
  },
  {
    kind: 'budget',
    message: 'معي 27 مليون ليرة، شو بيطلعلي بالقدم؟',
    expected: {
      ...search,
      set: { place_text: 'القدم', price_max: 27_000_000 },
      price_currency: 'SYP',
    },
  },
  {
    kind: 'rooms',
    message: 'شقة أربع غرف نوم بالمهاجرين',
    expected: {
      ...search,
      set: { place_text: 'المهاجرين', property_type: 'apartment', bedrooms_min: 4 },
    },
  },
  {
    kind: 'handover in a year',
    message: 'شقق بكفرسوسة تسليمها بالـ2027',
    expected: {
      ...search,
      set: {
        place_text: 'كفرسوسة',
        property_type: 'apartment',
        handover_from_year: 2027,
        handover_to_year: 2027,
      },
    },
  },
  {
    kind: 'follow-up in euros',
    state: { place: 'المالكي', price_max: 150_000, price_currency: 'EUR' },
    message: 'خليها 120 ألف',
    expected: { ...search, mode: 'REFINE', set: { price_max: 120_000 } },
  },
  {
    kind: 'price without a place',
    message: 'شو في عندكن شقق بين 12 و16 مليون؟',
    expected: {
      ...search,
      set: { property_type: 'apartment', price_min: 12_000_000, price_max: 16_000_000 },
    },
  },
];
