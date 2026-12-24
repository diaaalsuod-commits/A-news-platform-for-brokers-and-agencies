import { describe, expect, it } from 'vitest';
import {
  askModels,
  LlmError,
  type LlmErrorKind,
  type LlmProvider,
  type LlmRequest,
} from '../../../../src/support/llm/index.js';

const REQUEST = { instructions: '', input: '', schema: {} };
type Scripted = string | { fails: LlmErrorKind };
/** One answer after some milliseconds: a text, or a failure. It hears when the call is given up. */
function provider(model: string, answer?: Scripted, after = 0) {
  const requests: LlmRequest[] = [];
  const seen = { requests, aborted: false };
  const asked: LlmProvider = {
    model,
    complete: async (request) => {
      requests.push(request);
      if (answer === undefined || requests.length > 1) throw new Error(`${model} was asked`);
      await new Promise<void>((resolve, reject) => {
        const giveUp = () => {
          seen.aborted = true;
          clearTimeout(timer);
          reject(new LlmError('aborted'));
        };
        const timer = setTimeout(() => {
          request.signal?.removeEventListener('abort', giveUp);
          resolve();
        }, after);
        request.signal?.addEventListener('abort', giveUp);
      });
      if (typeof answer !== 'string') throw new LlmError(answer.fails, 503);
      return { text: answer, tokens: { input: 1, output: 2, thought: 1 } };
    },
  };
  return Object.assign(asked, { seen });
}
/** Only an answer that begins with "ok" is valid. */
const read = (text: string) => (text.startsWith('ok') ? text : null);
const outcomes = ({ attempts }: { attempts: { model: string; outcome: string }[] }) =>
  attempts.map(({ model, outcome }) => `${model} ${outcome}`);
const HEAD_START = 40;
const LATE = 200;
const NEVER = 5_000;
const ask = (a: LlmProvider, b: LlmProvider) => askModels([a, b], REQUEST, read, HEAD_START);

describe('FR-AIA-07 askModels: the first model, and the fallback beside it when it is slow or fails', () => {
  it('uses the first valid answer and asks nobody else', async () => {
    const answer = await ask(provider('a', 'ok 1'), provider('b'));
    expect(answer.value).toBe('ok 1');
    expect(outcomes(answer)).toEqual(['a valid']);
    expect(answer.attempts[0]).toMatchObject({ text: 'ok 1', outputTokens: 3 });
  });

  it.each([
    'unavailable',
    'rate_limited',
    'timeout',
    'incomplete',
    'quota',
    'bad_request',
    'not_called',
  ] as const)('asks the fallback at once after "%s"', async (fails) => {
    const started = performance.now();
    const answer = await askModels(
      [provider('a', { fails }), provider('b', 'ok 2')],
      REQUEST,
      read,
      NEVER,
    );
    expect(performance.now() - started).toBeLessThan(1_000);
    expect(answer.value).toBe('ok 2');
    expect(outcomes(answer)).toEqual([`a ${fails}`, 'b valid']);
  });

  it('an answer that is not valid is never used: the fallback is asked', async () => {
    const answer = await ask(provider('a', 'bad'), provider('b', 'ok 3'));
    expect(answer.value).toBe('ok 3');
    expect(outcomes(answer)).toEqual(['a invalid', 'b valid']);
  });

  it('a slow first model is overtaken, and its call is aborted', async () => {
    const [a, b] = [provider('a', 'ok a', NEVER), provider('b', 'ok b')];
    const answer = await ask(a, b);
    expect(answer.value).toBe('ok b');
    expect(outcomes(answer)).toEqual(['a aborted', 'b valid']);
    expect(answer.attempts[0]?.milliseconds).toBeGreaterThanOrEqual(HEAD_START - 5);
    expect([a.seen.aborted, b.seen.aborted]).toEqual([true, false]);
  });

  it('a slow first model still wins when it answers before the fallback', async () => {
    const [a, b] = [provider('a', 'ok a', LATE), provider('b', 'ok b', NEVER)];
    const answer = await ask(a, b);
    expect(answer.value).toBe('ok a');
    expect(outcomes(answer)).toEqual(['a valid', 'b aborted']);
    expect(b.seen.aborted).toBe(true);
  });

  it('the first VALID answer wins, not the first answer', async () => {
    const fallbackFails = await ask(provider('a', 'ok a', LATE), provider('b', 'bad'));
    expect(fallbackFails.value).toBe('ok a');
    expect(outcomes(fallbackFails)).toEqual(['a valid', 'b invalid']);
    const firstFails = await ask(
      provider('a', { fails: 'unavailable' }, HEAD_START * 2),
      provider('b', 'ok b', LATE),
    );
    expect(firstFails.value).toBe('ok b');
    expect(outcomes(firstFails)).toEqual(['a unavailable', 'b valid']);
  });

  it('a refused key ends it, because the fallback has the same key', async () => {
    const answer = await ask(provider('a', { fails: 'refused' }), provider('b'));
    expect(answer.value).toBeNull();
    expect(outcomes(answer)).toEqual(['a refused']);
  });

  it('gives no answer after two failed calls, never a third', async () => {
    const down = { fails: 'unavailable' } as const;
    const answer = await ask(provider('a', down), provider('b', down));
    expect(answer.value).toBeNull();
    expect(outcomes(answer)).toEqual(['a unavailable', 'b unavailable']);
  });

  it('both calls share 9 seconds: the fallback has what is left', async () => {
    const [a, b] = [provider('a', { fails: 'timeout' }, HEAD_START * 2), provider('b', 'ok')];
    await ask(a, b);
    expect(a.seen.requests[0]?.timeoutMs).toBe(9_000);
    expect(b.seen.requests[0]?.timeoutMs).toBeLessThanOrEqual(9_000 - HEAD_START + 5);
    expect(b.seen.requests[0]?.timeoutMs).toBeGreaterThan(8_000);
  });

  it('an error that is no LlmError is a fault of ours and is not hidden', async () => {
    const broken: LlmProvider = { model: 'a', complete: () => Promise.reject(new TypeError('x')) };
    await expect(ask(broken, provider('b'))).rejects.toThrow(TypeError);
    await expect(ask(provider('a', 'ok', NEVER), broken)).rejects.toThrow(TypeError);
  });
});
