import { LlmError, type LlmErrorKind, type LlmProvider, type LlmRequest } from './llm-provider.js';

/**
 * FR-AIA-07: the broker has an answer, or the message that there is none, within 10 seconds. Both calls
 * of one question end within this time; one more second is left for the database.
 */
const TOTAL_MS = 9_000;
/** How long the first model is waited for before the fallback is asked beside it. */
const HEAD_START_MS = 2_500;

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
  /** In the order they began: one or two, and at most one of them is "valid". */
  attempts: LlmAttempt[];
}

/**
 * Asks the first model, and the fallback too when the first has failed or has not answered after 2.5
 * seconds. The first valid answer wins and the other call is aborted. An answer that `read` refuses is
 * never used. A refused key ends it: the fallback has the same key.
 */
export async function askModels<T>(
  [primary, fallback]: readonly [LlmProvider, LlmProvider],
  request: LlmRequest,
  read: (text: string) => T | null,
  headStartMs = HEAD_START_MS,
): Promise<LlmAnswer<T>> {
  const started = performance.now();
  const answered = new AbortController();
  const attempts: LlmAttempt[] = [];

  const ask = async (provider: LlmProvider): Promise<T | null> => {
    const begun = performance.now();
    const attempt: LlmAttempt = {
      model: provider.model,
      milliseconds: 0,
      outcome: 'aborted',
      text: null,
      error: null,
      outputTokens: 0,
    };
    attempts.push(attempt);
    let open = true;
    const end = (result: Partial<LlmAttempt>) => {
      if (!open) return;
      open = false;
      Object.assign(attempt, result, { milliseconds: Math.round(performance.now() - begun) });
    };
    answered.signal.addEventListener('abort', () => end({ outcome: 'aborted' }));
    try {
      const { text, tokens } = await provider.complete({
        ...request,
        timeoutMs: Math.round(TOTAL_MS - (begun - started)),
        signal: answered.signal,
      });
      const value = read(text);
      const outputTokens = tokens.output + tokens.thought;
      end({ outcome: value === null ? 'invalid' : 'valid', text, outputTokens });
      if (value !== null) answered.abort();
      return value;
    } catch (error) {
      if (!(error instanceof LlmError)) {
        answered.abort();
        throw error;
      }
      end({ outcome: error.kind, error });
      return null;
    }
  };

  const first = ask(primary);
  const early = await within(first, headStartMs);
  if (early && (early.value !== null || attempts[0]?.outcome === 'refused')) {
    return { value: early.value, attempts };
  }
  return { value: await firstValid([first, ask(fallback)]), attempts };
}

/** What the call gave, or null when it has not ended in this time. */
async function within<T>(call: Promise<T>, ms: number): Promise<{ value: T } | null> {
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), ms);
  });
  try {
    return await Promise.race([call.then((value) => ({ value })), late]);
  } finally {
    clearTimeout(timer);
  }
}

/** The first answer that is not null, or null when every call has ended without one. */
function firstValid<T>(calls: readonly Promise<T | null>[]): Promise<T | null> {
  return new Promise((resolve, reject) => {
    let open = calls.length;
    for (const call of calls) {
      call.then((value) => {
        open -= 1;
        if (value !== null || open === 0) resolve(value);
      }, reject);
    }
  });
}
