import type { AssistantModelOutput } from '@reih/contracts';

const search: AssistantModelOutput = {
  intent: 'SEARCH_UNITS',
  mode: 'NEW',
  set: {},
  clear: [],
  topic: null,
  price_unit: 'UNSPECIFIED',
  price_currency: 'NOT_SAID',
};

/** Answers of the real model in AI-T, for ASSISTANT_PROVIDER=fake. The key is the broker's message. */
const RECORDED: Readonly<Record<string, AssistantModelOutput>> = {
  'في شقة بالمزة بأقل من 30 مليون؟': {
    ...search,
    set: { place_text: 'المزة', property_type: 'apartment', price_max: 30_000_000 },
  },
  'وبثلاث غرف؟': { ...search, mode: 'REFINE', set: { bedrooms_min: 3 } },
  'طيب وبالمالكي؟': { ...search, mode: 'REFINE', set: { place_text: 'المالكي' } },
  'إيمتى تسليم مشروع الياسمين؟': {
    ...search,
    intent: 'PROJECT_INFO',
    set: { project_text: 'الياسمين' },
    topic: 'HANDOVER',
  },
  'اكتب لي قصيدة عن الشام': { ...search, intent: 'OUT_OF_SCOPE' },
};

/** The recorded answer for an input of the model (promptInput), or null for any other message. */
export function recordedAnswer(input: string): string | null {
  const { message } = JSON.parse(input) as { message: string };
  const answer = Object.hasOwn(RECORDED, message) ? RECORDED[message] : undefined;
  return answer ? JSON.stringify(answer) : null;
}
