import type { Redis } from 'ioredis';
import { describe, expect, it } from 'vitest';
import { parseEnv } from '../../../../src/config/index.js';
import { recordedAnswer } from '../../../../src/policies/assistant/recorded-answers.policy.js';
import { promptInput } from '../../../../src/policies/assistant/system-prompt.policy.js';
import { llmModels } from '../../../../src/providers/llm.module.js';
import {
  DailyCalls,
  FakeProvider,
  GuardedProvider,
  LlmError,
  type LlmProvider,
} from '../../../../src/support/llm/index.js';

const REQUEST = { instructions: '', input: '', schema: {} };
/** The two commands DailyCalls uses, on a Map. */
function memoryRedis() {
  const counts = new Map<string, number>();
  const redis = {
    multi: () => {
      let key = '';
      const chain = {
        incr: (name: string) => ((key = name), chain),
        expire: () => chain,
        exec: async () => {
          counts.set(key, (counts.get(key) ?? 0) + 1);
          return [
            [null, counts.get(key)],
            [null, 1],
          ];
        },
      };
      return chain;
    },
  };
  return { counts, redis: redis as unknown as Redis };
}
const always = (kind: 'unavailable' | null) => {
  let calls = 0;
  const provider: LlmProvider = {
    model: 'm',
    complete: async () => {
      calls += 1;
      if (kind) throw new LlmError(kind);
      return { text: 'ok', tokens: { input: 0, output: 0, thought: 0 } };
    },
  };
  return { provider, calls: () => calls };
};
const plenty = () => new DailyCalls(memoryRedis().redis, 1_000, () => 'd');

describe('the calls to the provider are limited (FR-AIA-07)', () => {
  it('stops at the limit of the day, for both models together, and starts anew the next day', async () => {
    let day = '2026-12-24';
    const { redis, counts } = memoryRedis();
    const calls = new DailyCalls(redis, 2, () => day);
    const { provider, calls: made } = always(null);
    const [a, b] = [new GuardedProvider(provider, calls), new GuardedProvider(provider, calls)];
    await a.complete(REQUEST);
    await b.complete(REQUEST);
    await expect(a.complete(REQUEST)).rejects.toMatchObject({
      kind: 'not_called',
      code: 'daily_limit',
    });
    expect(made()).toBe(2);
    day = '2026-12-25';
    await a.complete(REQUEST);
    expect([...counts.keys()]).toEqual([
      'assistant:calls:2026-12-24',
      'assistant:calls:2026-12-25',
    ]);
  });

  it('makes no call when the counter cannot be read', async () => {
    const broken = { multi: () => ({}) } as unknown as Redis;
    const { provider, calls } = always(null);
    const guarded = new GuardedProvider(provider, new DailyCalls(broken, 5, () => 'd'));
    await expect(guarded.complete(REQUEST)).rejects.toMatchObject({ code: 'counter_unavailable' });
    expect(calls()).toBe(0);
  });

  it('leaves a model alone for a minute after three failures in a row', async () => {
    let now = 0;
    const { provider, calls } = always('unavailable');
    const guarded = new GuardedProvider(provider, plenty(), () => now);
    for (let index = 0; index < 3; index += 1) {
      await expect(guarded.complete(REQUEST)).rejects.toMatchObject({ kind: 'unavailable' });
    }
    now = 59_999;
    await expect(guarded.complete(REQUEST)).rejects.toMatchObject({ code: 'paused' });
    expect(calls()).toBe(3);
    now = 60_000;
    await expect(guarded.complete(REQUEST)).rejects.toMatchObject({ kind: 'unavailable' });
    expect(calls()).toBe(4);
  });

  it('a call that was given up because the other model was faster is counted, and is no failure', async () => {
    const { redis, counts } = memoryRedis();
    let calls = 0;
    const provider: LlmProvider = {
      model: 'm',
      complete: () => Promise.reject(new LlmError((calls += 1) < 5 ? 'aborted' : 'timeout')),
    };
    const guarded = new GuardedProvider(provider, new DailyCalls(redis, 1_000, () => 'd'));
    for (let index = 0; index < 5; index += 1) {
      await expect(guarded.complete(REQUEST)).rejects.toBeInstanceOf(LlmError);
    }
    await expect(guarded.complete(REQUEST)).rejects.toMatchObject({ kind: 'timeout' });
    expect(counts.get('assistant:calls:d')).toBe(6);
  });

  it('a success in between starts the count of failures again', async () => {
    const outcomes = [false, false, true, false, false, true];
    const provider = new FakeProvider('m', () => (outcomes.shift() ? 'ok' : null));
    const guarded = new GuardedProvider(provider, plenty());
    const seen = [];
    for (let index = 0; index < 6; index += 1) {
      seen.push(
        await guarded.complete(REQUEST).then(
          () => 'ok',
          (error: LlmError) => error.kind,
        ),
      );
    }
    expect(seen).toEqual(['unavailable', 'unavailable', 'ok', 'unavailable', 'unavailable', 'ok']);
  });
});

describe('which provider answers', () => {
  const env = (over: Record<string, string> = {}) =>
    parseEnv({
      NODE_ENV: 'test',
      API_PORT: '4000',
      LOG_LEVEL: 'silent',
      DATABASE_URL: 'postgres://localhost/reih',
      REDIS_URL: 'redis://localhost',
      SMTP_HOST: 'localhost',
      SMTP_PORT: '1025',
      SMTP_FROM: 'x',
      FILES_DIR: './files',
      URL_SIGNING_SECRET: 'a-test-secret-of-at-least-32-characters',
      APP_URL: 'https://app.localhost',
      OPS_URL: 'https://ops.localhost',
      ...over,
    });
  const { redis } = memoryRedis();

  it('Gemini by default, with the models of AI-T, and none without a key', () => {
    expect(llmModels(env(), redis)).toBeNull();
    expect(llmModels(env({ ASSISTANT_API_KEY: '' }), redis)).toBeNull();
    const models = llmModels(env({ ASSISTANT_API_KEY: 'k' }), redis);
    expect(models?.map(({ model }) => model)).toEqual([
      'gemini-3.5-flash-lite',
      'gemini-3.1-flash-lite',
    ]);
  });

  it('the fake one knows the recorded messages only', async () => {
    const [model] = llmModels(env({ ASSISTANT_PROVIDER: 'fake' }), redis) ?? [];
    const input = promptInput('اكتب لي قصيدة عن الشام', null);
    expect((await model?.complete({ ...REQUEST, input }))?.text).toBe(recordedAnswer(input));
    await expect(
      model?.complete({ ...REQUEST, input: promptInput('constructor', null) }),
    ).rejects.toMatchObject({ kind: 'unavailable' });
  });

  it('the fake one leaves the calls of the day alone', async () => {
    const { redis: counter, counts } = memoryRedis();
    const [model] = llmModels(env({ ASSISTANT_PROVIDER: 'fake' }), counter) ?? [];
    await model?.complete({ ...REQUEST, input: promptInput('Write me a poem', null) });
    expect(counts.size).toBe(0);
  });

  it('the fake one reads a name and a price of the sentences the e2e specs use', () => {
    const answer = (message: string) =>
      JSON.parse(recordedAnswer(promptInput(message, null)) ?? 'null') as unknown;
    expect(answer('شقة في حي الاختبار 17 بأقل من 30 مليون')).toMatchObject({
      set: { place_text: 'حي الاختبار 17', price_max: 30_000_000 },
    });
    expect(answer('When is the handover of E2E Tower 1?')).toMatchObject({
      intent: 'PROJECT_INFO',
      set: { project_text: 'E2E Tower 1' },
    });
    expect(answer('Apartment in Mezzeh')).toBeNull();
  });

  it('the fake one is refused in production', () => {
    const production = { NODE_ENV: 'production', ASSISTANT_PROVIDER: 'fake' };
    expect(() => env(production)).toThrow('ASSISTANT_PROVIDER');
    expect(env({ ASSISTANT_PROVIDER: 'fake' }).ASSISTANT_DAILY_CALLS).toBe(150);
  });
});
