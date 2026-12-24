import { LlmError, type LlmErrorKind, type LlmProvider, type LlmRequest } from './llm-provider.js';

/**
 * FR-AIA-07: the broker has an answer, or the message that there is none, within 10 seconds. All calls of
 * one question share this time; one more second is left for the database.
 */
const TOTAL_MS = 9_000;
/** One call of the first model. */
const CALL_MS = 4_000;
/** Kept for the fallback model, whatever the first one took. */
const FALLBACK_MS = 2_400;
const WAIT_MS = 300;

/** One call, with what came of it. */
export interface LlmAttempt {
  model: string;
  milliseconds: number;
  outcome: 'valid' | 'invalid' | LlmErrorKind;
  text: string | null;
  error: LlmError | null;
  outputTokens: number;
}

export interface LlmAnswer<T> {
  /** Null when no model gave a valid answer. */
  value: T | null;
  attempts: LlmAttempt[];
}

/** The same model may do better a moment later. */
const WORTH_A_RETRY = new Set<LlmAttempt['outcome']>([
  'invalid',
  'incomplete',
  'rate_limited',
  'timeout',
  'unavailable',
]);

/**
 * Asks the first model, once more after a short wait when that can help, then the fallback model. An
 * answer that `read` refuses is never used. A refused key ends it: the fallback has the same key.
 */
export async function askModels<T>(
  [primary, fallback]: readonly [LlmProvider, LlmProvider],
  request: LlmRequest,
  read: (text: string) => T | null,
  waitMs = WAIT_MS,
): Promise<LlmAnswer<T>> {
  const started = performance.now();
  const left = () => Math.round(TOTAL_MS - (performance.now() - started));
  const attempts: LlmAttempt[] = [];

  const ask = async (provider: LlmProvider, timeoutMs: number): Promise<T | null> => {
    const begun = performance.now();
    const note = (attempt: Pick<LlmAttempt, 'outcome'> & Partial<LlmAttempt>) =>
      attempts.push({
        model: provider.model,
        milliseconds: Math.round(performance.now() - begun),
        text: null,
        error: null,
        outputTokens: 0,
        ...attempt,
      });
    try {
      const { text, tokens } = await provider.complete({ ...request, timeoutMs });
      const value = read(text);
      const outputTokens = tokens.output + tokens.thought;
      note({ outcome: value === null ? 'invalid' : 'valid', text, outputTokens });
      return value;
    } catch (error) {
      if (!(error instanceof LlmError)) throw error;
      note({ outcome: error.kind, error });
      return null;
    }
  };
  const last = () => (attempts.at(-1) as LlmAttempt).outcome;
  const forPrimary = () => Math.min(CALL_MS, left() - FALLBACK_MS);

  let value = await ask(primary, forPrimary());
  if (value === null && WORTH_A_RETRY.has(last())) {
    await new Promise((resolve) => setTimeout(resolve, waitMs));
    value = await ask(primary, forPrimary());
  }
  if (value === null && last() !== 'refused') value = await ask(fallback, left());
  return { value, attempts };
}
