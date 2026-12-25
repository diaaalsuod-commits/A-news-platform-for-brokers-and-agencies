import type { AssistantModelOutput } from '@reih/contracts';
import { modelOutput } from '../policies/assistant/model-output.policy.js';
import {
  promptInput,
  type PromptToday,
  systemPrompt,
} from '../policies/assistant/system-prompt.policy.js';
import { SeedRefused } from '../database/seeders/seed-helpers.js';
import { askModels, type LlmAttempt, type LlmProvider } from '../support/llm/index.js';
import { TRY_PROPERTY_TYPES, type TryQuestion } from './assistant-try-questions.js';

/** C4 of docs/plans/ai-assistant.md, section 12. */
export const TRY_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'] as const;
/**
 * Passed: every final answer is valid, and at least 16 of the 20 questions of the first round and 8 of the
 * 10 of the second are right.
 */
const FIRST_ROUND = { questions: 20, right: 16 };
const SECOND_ROUND = { questions: 10, right: 8 };
/** Between two starts, so that a free limit of 15 calls a minute is not passed. Each model has its own. */
const PACE_MS = 4_100;

/** The key, or a refusal: the commands that call the real provider never run in CI or without a key. */
export function assertTryAllowed(
  env: Record<string, string | undefined>,
  command = 'assistant:try',
): string {
  if (env.CI) throw new SeedRefused(`${command} never runs in CI: it calls the real provider.`);
  const key = env.ASSISTANT_API_KEY?.trim();
  if (!key) throw new SeedRefused(`${command} needs ASSISTANT_API_KEY in .env.`);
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
  // Section 5: every other field of a CHAT answer is ignored; its words are not judged here.
  if (expected.intent === 'CHAT') return found;

  compare('mode', actual.mode, expected.mode);
  const names = new Set([...Object.keys(actual.set), ...Object.keys(expected.set)]);
  for (const name of [...names].sort() as (keyof AssistantModelOutput['set'])[]) {
    const got = actual.set[name] ?? undefined;
    const want = expected.set[name] ?? undefined;
    const plain = (value: typeof got) =>
      Array.isArray(value)
        ? value.map(plainName).sort().join('|')
        : name.endsWith('_text') && typeof value === 'string'
          ? plainName(value)
          : null;
    const sameName = plain(got) !== null && plain(got) === plain(want);
    if (!sameName) compare(name, got, want);
  }
  compare('clear', [...new Set(actual.clear)].sort(), [...expected.clear].sort());
  compare('topic', actual.topic, expected.topic);
  compare('price_unit', actual.price_unit, expected.price_unit);
  compare('price_currency', actual.price_currency, expected.price_currency);
  return found;
}

/** Why an answer is not right; empty when it is. */
type Wrong = string[];

export interface TryResult {
  question: TryQuestion;
  attempts: LlmAttempt[];
  /** The first model alone, as if there were no fallback. */
  first: Wrong;
  /** What the assistant would work with. */
  final: Wrong;
  valid: boolean;
  milliseconds: number;
}

export interface TryReport {
  model: string;
  results: TryResult[];
  /** Why the run ended before the last question, or null. */
  stopped: string | null;
  /** The connection was lost, so the run says nothing about the model. */
  invalid: boolean;
}

export const callsOf = ({ results }: TryReport): number =>
  results.reduce((sum, { attempts }) => sum + attempts.length, 0);

/** What the owner has to see at once: C6 and the rule to stop at the day's limit. */
const STOPS = new Set<LlmAttempt['outcome']>(['refused', 'bad_request', 'quota']);

/** No model gave any HTTP answer: each call ran into our own time limit or never reached the service. */
const isLost = ({ valid, attempts }: TryResult): boolean =>
  !valid &&
  attempts.every(
    ({ error }) =>
      error !== null &&
      error.status === null &&
      (error.kind === 'timeout' || error.kind === 'unavailable'),
  );

/** The valid one, or the last when there is none. */
const answerOf = (attempts: readonly LlmAttempt[]): LlmAttempt =>
  (attempts.find(({ outcome }) => outcome === 'valid') ?? attempts.at(-1)) as LlmAttempt;

function describe({ model, outcome, error, text }: LlmAttempt): string {
  const facts = [outcome, error?.status, error?.code].filter((fact) => fact != null).join(', ');
  const said = error?.providerMessage() ?? text;
  return `${model}: ${facts}${said ? `: ${said.replace(/\s+/g, ' ')}` : ''}`;
}

/** Asks every question, one after the other, as the assistant asks: the fallback model beside a slow one. */
export async function runTrial(
  models: readonly [LlmProvider, LlmProvider],
  questions: readonly TryQuestion[],
  today: PromptToday,
  {
    paceMs = PACE_MS,
    headStartMs,
    maxCalls = Infinity,
    maxLostInRow = Infinity,
  }: {
    paceMs?: number;
    headStartMs?: number;
    maxCalls?: number;
    /** So many questions in a row without any HTTP answer make the run invalid. */
    maxLostInRow?: number;
  } = {},
): Promise<TryReport> {
  const instructions = systemPrompt(TRY_PROPERTY_TYPES, today);
  const { schema, read } = modelOutput(TRY_PROPERTY_TYPES.map(({ code }) => code));
  const report: TryReport = { model: models[0].model, results: [], stopped: null, invalid: false };

  let lostInRow = 0;
  for (const question of questions) {
    // One question may take two calls.
    if (callsOf(report) + 2 > maxCalls) {
      report.stopped = `the limit of ${maxCalls} calls for this run`;
      break;
    }
    const started = performance.now();
    const input = promptInput(question.message, question.state ?? null);
    const { value, attempts } = await askModels(
      models,
      { instructions, input, schema },
      read,
      headStartMs,
    );
    const [firstCall] = attempts as [LlmAttempt, ...LlmAttempt[]];
    const first = firstCall.text === null ? null : read(firstCall.text);
    const judge = (answer: AssistantModelOutput | null, attempt: LlmAttempt): Wrong =>
      answer === null ? [describe(attempt)] : differences(answer, question.expected);
    const result: TryResult = {
      question,
      attempts,
      first: judge(first, firstCall),
      final: judge(value, answerOf(attempts)),
      valid: value !== null,
      milliseconds: Math.round(performance.now() - started),
    };
    report.results.push(result);
    lostInRow = isLost(result) ? lostInRow + 1 : 0;
    if (lostInRow >= maxLostInRow) {
      report.stopped = `${lostInRow} questions in a row got no HTTP answer`;
      report.invalid = true;
      break;
    }
    const stop = attempts.find(({ outcome }) => STOPS.has(outcome));
    if (stop) {
      report.stopped = describe(stop);
      break;
    }
    const rest = paceMs - (performance.now() - started);
    if (report.results.length < questions.length && rest > 0) {
      await new Promise((resolve) => setTimeout(resolve, rest));
    }
  }
  return report;
}

const rightIn = (results: readonly TryResult[]) =>
  results.filter(({ final }) => final.length === 0).length;

/** For the 30 questions of both rounds, in their order. */
export function hasPassed({ results, stopped }: TryReport): boolean {
  const { questions } = FIRST_ROUND;
  return (
    stopped === null &&
    results.length === questions + SECOND_ROUND.questions &&
    results.every(({ valid }) => valid) &&
    rightIn(results.slice(0, questions)) >= FIRST_ROUND.right &&
    rightIn(results.slice(questions)) >= SECOND_ROUND.right
  );
}

/** Every question with its answer; `from` is the number of the first one. */
export function questionLines(results: readonly TryResult[], from = 1): string[] {
  const lines: string[] = [];
  results.forEach(({ question, attempts, first, final, valid, milliseconds }, index) => {
    const verdict = (wrong: Wrong) => (wrong.length === 0 ? 'right' : 'WRONG');
    const text = valid ? answerOf(attempts).text?.replace(/\s+/g, ' ') : '-';
    lines.push(
      `${String(index + from).padStart(2, '0')} [${question.kind}] ${question.message}`,
      ...(question.state ? [`   state: ${JSON.stringify(question.state)}`] : []),
      `   json:  ${text}`,
      `   first try ${verdict(first)}; final ${valid ? 'valid' : 'NOT VALID'}, ${verdict(final)}; ` +
        `${attempts.length} calls, ${milliseconds} ms`,
      ...attempts.filter((a) => a !== answerOf(attempts)).map((a) => `   ~ ${describe(a)}`),
      ...final.map((difference) => `   - ${difference}`),
    );
  });
  return lines;
}

export function formatReport(report: TryReport): string {
  const { model, results, stopped } = report;
  const lines = [`== ${model} first`, ...questionLines(results)];
  const sum = (from: number, to: number) => {
    const part = results.slice(from, to);
    const first = part.filter((result) => result.first.length === 0).length;
    return `first try ${first}, final ${rightIn(part)} of ${to - from} right`;
  };
  const times = results.map(({ milliseconds }) => milliseconds).sort((a, b) => a - b);
  const split = FIRST_ROUND.questions;
  const tokens = results.flatMap(({ attempts }) => attempts.map((a) => a.outputTokens));
  lines.push(
    `-- ${model} first: round 1: ${sum(0, split)}; round 2: ${sum(split, split + SECOND_ROUND.questions)}; ` +
      `${results.filter(({ valid }) => valid).length} valid; ${callsOf(report)} calls; ` +
      `time median ${times[Math.floor(times.length / 2)] ?? 0} ms, longest ${times.at(-1) ?? 0} ms; ` +
      `at most ${Math.max(0, ...tokens)} output tokens; ${hasPassed(report) ? 'PASSED' : 'NOT PASSED'}`,
    ...(stopped ? [`-- stopped: ${stopped}`] : []),
  );
  return `${lines.join('\n')}\n`;
}
