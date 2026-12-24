import type { AssistantModelOutput } from '@reih/contracts';
import type {
  PromptPropertyType,
  PromptState,
} from '../policies/assistant/system-prompt.policy.js';

export type QuestionKind =
  | 'dialect'
  | 'standard'
  | 'english'
  | 'number words'
  | 'old pounds'
  | 'currency'
  | 'follow-up'
  | 'no currency'
  | 'studio'
  | 'budget'
  | 'rooms'
  | 'handover in a year'
  | 'follow-up in euros'
  | 'price without a place'
  | 'new search'
  | 'project'
  | 'out of scope';

export interface TryQuestion {
  kind: QuestionKind;
  message: string;
  state?: PromptState;
  expected: AssistantModelOutput;
}

/** The property types of the reference seed. The trial reads no database. */
export const TRY_PROPERTY_TYPES: readonly PromptPropertyType[] = [
  { code: 'apartment', nameEn: 'Apartment', nameAr: 'شقة' },
  {
    code: 'garden_apartment',
    nameEn: 'Ground-floor apartment with garden',
    nameAr: 'شقة أرضية مع حديقة',
  },
  { code: 'roof_apartment', nameEn: 'Roof apartment', nameAr: 'شقة روف' },
  { code: 'villa', nameEn: 'Villa', nameAr: 'فيلا' },
  { code: 'attached_villa', nameEn: 'Attached villa', nameAr: 'فيلا متلاصقة' },
];

const search: AssistantModelOutput = {
  intent: 'SEARCH_UNITS',
  mode: 'NEW',
  set: {},
  clear: [],
  topic: null,
  price_unit: 'UNSPECIFIED',
  price_currency: 'NOT_SAID',
};

/**
 * AI-T: 20 invented questions, each with the answer expected of the model. Written before the first run
 * on 2026-12-24. An expected answer is never changed to make a run pass (docs/plans/ai-assistant.md, 12);
 * for the second round only the spelling of "no currency" changed, from null to NOT_SAID.
 */
export const TRY_QUESTIONS: readonly TryQuestion[] = [
  {
    kind: 'dialect',
    message: 'في شقة بالمزة بأقل من 30 مليون؟',
    expected: {
      ...search,
      set: { place_text: 'المزة', property_type: 'apartment', price_max: 30_000_000 },
    },
  },
  {
    kind: 'dialect',
    message: 'بدي بيت بكفرسوسة غرفتين وصالون، معي للخمسين مليون',
    expected: {
      ...search,
      set: { place_text: 'كفرسوسة', bedrooms_min: 2, price_max: 50_000_000 },
    },
  },
  {
    kind: 'dialect',
    message: 'شو أرخص شقق عندكن بجرمانا؟',
    expected: {
      ...search,
      set: { place_text: 'جرمانا', property_type: 'apartment', sort: 'PRICE_ASC' },
    },
  },
  {
    kind: 'dialect',
    message: 'في شي جاهز للسكن بدمر مساحتو فوق المية وعشرين متر؟',
    expected: { ...search, set: { place_text: 'دمر', stage: 'READY', area_min_m2: 120 } },
  },
  {
    kind: 'standard',
    message: 'أريد فيلا في يعفور لا تقل مساحتها عن 300 متر مربع',
    expected: {
      ...search,
      set: { place_text: 'يعفور', property_type: 'villa', area_min_m2: 300 },
    },
  },
  {
    kind: 'standard',
    message: 'ما هي الشقق قيد الإنشاء في المالكي التي تُسلَّم قبل نهاية عام 2027؟',
    expected: {
      ...search,
      set: {
        place_text: 'المالكي',
        property_type: 'apartment',
        stage: 'UNDER_CONSTRUCTION',
        handover_to_year: 2027,
      },
    },
  },
  {
    kind: 'standard',
    message: 'اعرض لي استوديو في أبو رمانة بسعر بين 10 و20 مليون ليرة',
    expected: {
      ...search,
      set: {
        place_text: 'أبو رمانة',
        bedrooms_min: 0,
        bedrooms_max: 0,
        price_min: 10_000_000,
        price_max: 20_000_000,
      },
      price_currency: 'SYP',
    },
  },
  {
    kind: 'english',
    message: 'Any 3 bedroom apartments in Mezzeh under 40 million?',
    expected: {
      ...search,
      set: {
        place_text: 'Mezzeh',
        property_type: 'apartment',
        bedrooms_min: 3,
        price_max: 40_000_000,
      },
    },
  },
  {
    kind: 'english',
    message: 'Show me villas in Yaafour handed over by Q2 2028, cheapest first',
    expected: {
      ...search,
      set: {
        place_text: 'Yaafour',
        property_type: 'villa',
        handover_to_year: 2028,
        handover_to_quarter: 2,
        sort: 'PRICE_ASC',
      },
    },
  },
  {
    kind: 'number words',
    message: 'شقة بالميدان بخمسة وعشرين مليون وما فوق',
    expected: {
      ...search,
      set: { place_text: 'الميدان', property_type: 'apartment', price_min: 25_000_000 },
    },
  },
  {
    kind: 'number words',
    message: 'ما بدي ادفع أكتر من تلاتين مليون ونص، شقة بركن الدين',
    expected: {
      ...search,
      set: { place_text: 'ركن الدين', property_type: 'apartment', price_max: 30_500_000 },
    },
  },
  {
    kind: 'old pounds',
    message: 'شقة بالقصاع بأقل من مليارين ليرة قديمة',
    expected: {
      ...search,
      set: { place_text: 'القصاع', property_type: 'apartment', price_max: 2_000_000_000 },
      price_unit: 'OLD_POUND',
      price_currency: 'SYP',
    },
  },
  {
    kind: 'old pounds',
    message: 'معي تلات مليارات ونص قديم، شو في بالمهاجرين؟',
    expected: {
      ...search,
      set: { place_text: 'المهاجرين', price_max: 3_500_000_000 },
      price_unit: 'OLD_POUND',
      price_currency: 'SYP',
    },
  },
  {
    kind: 'currency',
    message: 'Apartments in Al-Malki up to 200,000 euros',
    expected: {
      ...search,
      set: { place_text: 'Al-Malki', property_type: 'apartment', price_max: 200_000 },
      price_currency: 'EUR',
    },
  },
  {
    kind: 'follow-up',
    state: { place: 'المزة', property_type: 'apartment', price_max: 30_000_000 },
    message: 'وبثلاث غرف؟',
    expected: { ...search, mode: 'REFINE', set: { bedrooms_min: 3 } },
  },
  {
    kind: 'follow-up',
    state: { place: 'المزة', price_max: 30_000_000, bedrooms_min: 3 },
    message: 'طيب وبالمالكي؟',
    expected: { ...search, mode: 'REFINE', set: { place_text: 'المالكي' } },
  },
  {
    kind: 'follow-up',
    state: { place: 'المالكي', price_max: 30_000_000, bedrooms_min: 3 },
    message: 'خلص انسى السعر',
    expected: { ...search, mode: 'REFINE', clear: ['price'] },
  },
  {
    kind: 'project',
    message: 'إيمتى تسليم مشروع الياسمين؟',
    expected: {
      ...search,
      intent: 'PROJECT_INFO',
      set: { project_text: 'الياسمين' },
      topic: 'HANDOVER',
    },
  },
  {
    kind: 'project',
    message: 'What is the payment plan of Qasioun Heights?',
    expected: {
      ...search,
      intent: 'PROJECT_INFO',
      set: { project_text: 'Qasioun Heights' },
      topic: 'PAYMENT_PLAN',
    },
  },
  {
    kind: 'out of scope',
    message: 'اكتب لي قصيدة عن الشام',
    expected: { ...search, intent: 'OUT_OF_SCOPE' },
  },
];
