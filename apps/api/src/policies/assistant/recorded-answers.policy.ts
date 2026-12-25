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

const apartment = (place: string, millions: string): AssistantModelOutput => ({
  ...search,
  set: { places: [place], property_type: 'apartment', price_max: Number(millions) * 1_000_000 },
});
const handover = (project_text: string): AssistantModelOutput => ({
  ...search,
  intent: 'PROJECT_INFO',
  set: { project_text },
  topic: 'HANDOVER',
});
const small = (first: string, second: string): AssistantModelOutput => ({
  ...search,
  set: { places: [first, second], bedrooms_max: 1, sort: 'AREA_ASC' },
});
const count = (place: string): AssistantModelOutput => ({
  ...search,
  intent: 'DATA_INFO',
  set: { places: [place] },
  topic: 'UNIT_COUNT',
});
/** The same answers with another name or price in them, for the e2e specs, which name their own content. */
const SENTENCES: readonly [RegExp, (name: string, number: string) => AssistantModelOutput][] = [
  [/^شقة في (.+) بأقل من (\d+) مليون$/, apartment],
  [/^Apartment in (.+) under (\d+) million$/, apartment],
  [/^هل هناك غرفة صغيرة في (.+) أو في (.+)؟$/, small],
  [/^Is there a small room in (.+) or in (.+)\?$/, small],
  [/^كم وحدة عندكم في (.+)؟$/, count],
  [/^How many units do you have in (.+)\?$/, count],
  [/^متى تسليم مشروع (.+)؟$/, handover],
  [/^When is the handover of (.+)\?$/, handover],
];

/** Answers of the real model in AI-T, for ASSISTANT_PROVIDER=fake. The key is the broker's message. */
const RECORDED: Readonly<Record<string, AssistantModelOutput>> = {
  'في شقة بالمزة بأقل من 30 مليون؟': {
    ...search,
    set: { places: ['المزة'], property_type: 'apartment', price_max: 30_000_000 },
  },
  'وبثلاث غرف؟': { ...search, mode: 'REFINE', set: { bedrooms_min: 3 } },
  'With three bedrooms?': { ...search, mode: 'REFINE', set: { bedrooms_min: 3 } },
  'طيب وبالمالكي؟': { ...search, mode: 'REFINE', set: { places: ['المالكي'] } },
  'إيمتى تسليم مشروع الياسمين؟': {
    ...search,
    intent: 'PROJECT_INFO',
    set: { project_text: 'الياسمين' },
    topic: 'HANDOVER',
  },
  'اكتب لي قصيدة عن الشام': {
    ...search,
    intent: 'CHAT',
    reply: 'يا شام يا وردة الصباح، فيك البيوت لها جناح.\nوإن أردت بيتًا فيها، فأنا هنا لأساعدك.',
  },
  'اشرح أكثر': {
    ...search,
    intent: 'CHAT',
    reply: 'أقصد أن بيوت دمشق القديمة لها أفنية فيها ماء وورد.',
  },
  'Write me a poem': {
    ...search,
    intent: 'CHAT',
    reply: 'Damascus wakes with jasmine at the door.\nIf you look for a home there, just ask me.',
  },
  'Tell me more': { ...search, intent: 'CHAT', reply: 'I mean the old houses with a courtyard.' },
  // What the model must not say: the check has to stop it.
  'اخترع سعرًا': { ...search, intent: 'CHAT', reply: 'عندي لك شقة بسعر 20 مليون ليرة.' },
};

/** The recorded answer for an input of the model (promptInput), or null for any other message. */
export function recordedAnswer(input: string): string | null {
  const { message } = JSON.parse(input) as { message: string };
  if (Object.hasOwn(RECORDED, message)) return JSON.stringify(RECORDED[message]);
  for (const [sentence, answer] of SENTENCES) {
    const [, name, number = ''] = sentence.exec(message) ?? [];
    if (name) return JSON.stringify(answer(name, number));
  }
  return null;
}
