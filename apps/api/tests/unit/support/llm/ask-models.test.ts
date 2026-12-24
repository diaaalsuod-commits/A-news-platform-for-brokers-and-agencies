import { describe, expect, it } from 'vitest';
import {
  askModels,
  LlmError,
  type LlmErrorKind,
  type LlmProvider,
  type LlmRequest,
} from '../../../../src/support/llm/index.js';

const REQUEST = { instructions: '', input: '', schema: {} };
/** Answers in this order: a text, or the kind of a failure. */
function provider(model: string, ...answers: (string | { fails: LlmErrorKind; after?: number })[]) {
  const requests: LlmRequest[] = [];
  const asked: LlmProvider = {
    model,
    complete: async (request) => {
      requests.push(request);
      const answer = answers[requests.length - 1];
      if (answer === undefined) throw new Error(`${model} was asked too often`);
      if (typeof answer === 'string') {
        return { text: answer, tokens: { input: 1, output: 2, thought: 1 } };
      }
      await new Promise((resolve) => setTimeout(resolve, answer.after ?? 0));
      throw new LlmError(answer.fails, 503);
    },
  };
  return Object.assign(asked, { requests });
}
/** Only an answer that begins with "ok" is valid. */
const read = (text: string) => (text.startsWith('ok') ? text : null);
const outcomes = ({ attempts }: { attempts: { model: string; outcome: string }[] }) =>
  attempts.map(({ model, outcome }) => `${model} ${outcome}`);

describe('askModels: one retry, then the fallback model', () => {
  it('uses the first valid answer and asks nobody else', async () => {
    const answer = await askModels([provider('a', 'ok 1'), provider('b')], REQUEST, read, 0);
    expect(answer.value).toBe('ok 1');
    expect(outcomes(answer)).toEqual(['a valid']);
    expect(answer.attempts[0]).toMatchObject({ text: 'ok 1', outputTokens: 3 });
  });

  it.each(['unavailable', 'rate_limited', 'timeout', 'incomplete'] as const)(
    'asks the same model once more after "%s"',
    async (fails) => {
      const answer = await askModels(
        [provider('a', { fails }, 'ok 2'), provider('b')],
        REQUEST,
        read,
        0,
      );
      expect(answer.value).toBe('ok 2');
      expect(outcomes(answer)).toEqual([`a ${fails}`, 'a valid']);
    },
  );

  it('an answer that is not valid is never used: a retry, then the fallback', async () => {
    const answer = await askModels(
      [provider('a', 'bad', 'worse'), provider('b', 'ok 3')],
      REQUEST,
      read,
      0,
    );
    expect(answer.value).toBe('ok 3');
    expect(outcomes(answer)).toEqual(['a invalid', 'a invalid', 'b valid']);
  });

  it.each(['quota', 'bad_request', 'not_called'] as const)(
    '"%s" goes to the fallback without a retry',
    async (fails) => {
      const models = [provider('a', { fails }), provider('b', 'ok 4')] as const;
      const answer = await askModels(models, REQUEST, read, 0);
      expect(outcomes(answer)).toEqual([`a ${fails}`, 'b valid']);
    },
  );

  it('a refused key ends it, because the fallback has the same key', async () => {
    const answer = await askModels(
      [provider('a', { fails: 'refused' }), provider('b')],
      REQUEST,
      read,
      0,
    );
    expect(answer.value).toBeNull();
    expect(outcomes(answer)).toEqual(['a refused']);
  });

  it('gives no answer after three failed calls, never a fourth', async () => {
    const down = { fails: 'unavailable' } as const;
    const answer = await askModels(
      [provider('a', down, down), provider('b', down)],
      REQUEST,
      read,
      0,
    );
    expect(answer.value).toBeNull();
    expect(answer.attempts).toHaveLength(3);
  });

  it('FR-AIA-07 all calls share 9 seconds, and the fallback keeps its part', async () => {
    const slow = { fails: 'timeout', after: 60 } as const;
    const a = provider('a', slow, slow);
    const b = provider('b', slow);
    await askModels([a, b], REQUEST, read, 0);
    const limits = [...a.requests, ...b.requests].map(({ timeoutMs }) => timeoutMs ?? 0);
    expect(limits.slice(0, 2)).toEqual([4_000, 4_000]);
    // Even when the first two take all of their time, 2.4 seconds are left; here they were quick.
    expect(limits[2]).toBeGreaterThan(8_000);
    expect(limits[2]).toBeLessThanOrEqual(8_880);
  });

  it('an error that is no LlmError is a fault of ours and is not hidden', async () => {
    const broken: LlmProvider = { model: 'a', complete: () => Promise.reject(new TypeError('x')) };
    await expect(askModels([broken, provider('b')], REQUEST, read, 0)).rejects.toThrow(TypeError);
  });
});
