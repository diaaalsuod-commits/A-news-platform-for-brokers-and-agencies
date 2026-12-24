import {
  type AssistantModelOutput,
  assistantModelOutputJsonSchema,
  assistantModelOutputSchema,
} from '@reih/contracts';
import { promptInput, systemPrompt } from '../policies/assistant/system-prompt.policy.js';
import { SeedRefused } from '../database/seeders/seed-helpers.js';
import { LlmError, type LlmProvider } from '../support/llm/index.js';
import { TRY_PROPERTY_TYPES, type TryQuestion } from './assistant-try-questions.js';

/** C4 of docs/plans/ai-assistant.md, section 12. */
export const TRY_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'] as const;
/** Passed: every answer is valid and at least this many of the 20 are right. */
export const TRY_PASS = 16;
/** Between two starts, so that a free limit of 15 calls a minute is not passed. Each model has its own. */
const PACE_MS = 4_100;

/** The key, or a refusal. The trial never runs in CI and never without a key. */
export function assertTryAllowed(env: Record<string, string | undefined>): string {
  if (env.CI) throw new SeedRefused('assistant:try never runs in CI: it calls the real provider.');
  const key = env.ASSISTANT_API_KEY?.trim();
  if (!key) throw new SeedRefused('assistant:try needs ASSISTANT_API_KEY in .env.');
  return key;
}

/** Spelling that carries no meaning: ة/ه, أ إ آ/ا, ى/ي, marks, spaces, case and the article. */
function plainName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[\u064B-\u0652\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[\s-]+/g, '')
    .replace(/^ال/, '');
}

/** The fields that differ from the expected answer; empty when it is right. */
export function differences(
  actual: AssistantModelOutput,
  expected: AssistantModelOutput,
): string[] {
  const show = (value: unknown) => JSON.stringify(value) ?? 'nothing';
  const found: string[] = [];
  const compare = (field: string, got: unknown, want: unknown) => {
    if (show(got) !== show(want)) found.push(`${field}: ${show(got)}, expected ${show(want)}`);
  };
  compare('intent', actual.intent, expected.intent);
  // Section 5: every other field of an OUT_OF_SCOPE answer is ignored.
  if (expected.intent === 'OUT_OF_SCOPE') return found;

  compare('mode', actual.mode, expected.mode);
  const names = new Set([...Object.keys(actual.set), ...Object.keys(expected.set)]);
  for (const name of [...names].sort() as (keyof AssistantModelOutput['set'])[]) {
    const got = actual.set[name] ?? undefined;
    const want = expected.set[name] ?? undefined;
    const sameName =
      name.endsWith('_text') &&
      typeof got === 'string' &&
      typeof want === 'string' &&
      plainName(got) === plainName(want);
    if (!sameName) compare(name, got, want);
  }
  compare('clear', [...new Set(actual.clear)].sort(), [...expected.clear].sort());
  compare('topic', actual.topic, expected.topic);
  compare('price_unit', actual.price_unit, expected.price_unit);
  compare('price_currency', actual.price_currency, expected.price_currency);
  return found;
}

export interface TryResult {
  question: TryQuestion;
  /** The model's text, or null when the call failed. */
  text: string | null;
  valid: boolean;
  /** Empty when the answer is right; otherwise why not. */
  wrong: string[];
  milliseconds: number;
  outputTokens: number;
}

export interface TryReport {
  model: string;
  calls: number;
  results: TryResult[];
  /** Why the run ended before the last question, or null. */
  stopped: string | null;
}

/** Errors that the next question would meet too: C6 says stop, and work around nothing. */
const FINAL_ERRORS = new Set(['refused', 'bad_request', 'quota']);

function describe(error: LlmError): string {
  const facts = [error.kind, error.status, error.code].filter((fact) => fact !== null).join(', ');
  const said = error.providerMessage();
  return said ? `${facts}: ${said}` : facts;
}

function judge(text: string, expected: AssistantModelOutput) {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { valid: false, wrong: ['not JSON'] };
  }
  const codes = TRY_PROPERTY_TYPES.map((type) => type.code) as [string, ...string[]];
  const parsed = assistantModelOutputSchema(codes).safeParse(json);
  if (!parsed.success) {
    const issues = parsed.error.issues.map(({ path, code }) => `${path.join('.')} ${code}`);
    return { valid: false, wrong: [`outside the schema: ${issues.join('; ')}`] };
  }
  return { valid: true, wrong: differences(parsed.data, expected) };
}

/** Asks one model every question, one after the other. One call for each question: no retry. */
export async function runTrial(
  provider: LlmProvider,
  questions: readonly TryQuestion[],
  paceMs = PACE_MS,
): Promise<TryReport> {
  const instructions = systemPrompt(TRY_PROPERTY_TYPES);
  const codes = TRY_PROPERTY_TYPES.map((type) => type.code) as [string, ...string[]];
  const schema = assistantModelOutputJsonSchema(codes);
  const report: TryReport = { model: provider.model, calls: 0, results: [], stopped: null };

  for (const question of questions) {
    const started = performance.now();
    report.calls += 1;
    try {
      const { text, tokens } = await provider.complete({
        instructions,
        input: promptInput(question.message, question.state ?? null),
        schema,
      });
      report.results.push({
        question,
        text,
        ...judge(text, question.expected),
        milliseconds: Math.round(performance.now() - started),
        outputTokens: tokens.output + tokens.thought,
      });
    } catch (error) {
      if (!(error instanceof LlmError)) throw error;
      const why = describe(error);
      report.results.push({
        question,
        text: null,
        valid: false,
        wrong: [why],
        milliseconds: Math.round(performance.now() - started),
        outputTokens: 0,
      });
      if (FINAL_ERRORS.has(error.kind)) {
        report.stopped = why;
        break;
      }
    }
    const rest = paceMs - (performance.now() - started);
    if (report.calls < questions.length && rest > 0) {
      await new Promise((resolve) => setTimeout(resolve, rest));
    }
  }
  return report;
}

export const hasPassed = ({ results, stopped }: TryReport, questions: number): boolean =>
  stopped === null &&
  results.length === questions &&
  results.every(({ valid }) => valid) &&
  results.filter(({ wrong }) => wrong.length === 0).length >= TRY_PASS;

export function formatReport(report: TryReport, questions: number): string {
  const { model, calls, results, stopped } = report;
  const lines = [`== ${model}`];
  results.forEach(({ question, text, valid, wrong, milliseconds }, index) => {
    lines.push(
      `${String(index + 1).padStart(2, '0')} [${question.kind}] ${question.message}`,
      ...(question.state ? [`   state: ${JSON.stringify(question.state)}`] : []),
      `   json:  ${text === null ? '-' : text.replace(/\s+/g, ' ')}`,
      `   ${valid ? 'valid' : 'NOT VALID'}, ${wrong.length === 0 ? 'right' : 'WRONG'}, ${milliseconds} ms`,
      ...wrong.map((difference) => `   - ${difference}`),
    );
  });
  const times = results.map(({ milliseconds }) => milliseconds).sort((a, b) => a - b);
  const right = results.filter(({ wrong }) => wrong.length === 0).length;
  lines.push(
    `-- ${model}: ${right} of ${questions} right, ${results.filter(({ valid }) => valid).length} valid, ` +
      `${calls} calls; time median ${times[Math.floor(times.length / 2)] ?? 0} ms, ` +
      `longest ${times.at(-1) ?? 0} ms; at most ${Math.max(0, ...results.map((r) => r.outputTokens))} output tokens; ` +
      (hasPassed(report, questions) ? 'PASSED' : 'NOT PASSED'),
    ...(stopped ? [`-- stopped by the provider: ${stopped}`] : []),
  );
  return `${lines.join('\n')}\n`;
}
