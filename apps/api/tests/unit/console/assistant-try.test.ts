import { type AssistantModelOutput, assistantModelOutputSchema } from '@reih/contracts';
import { describe, expect, it } from 'vitest';
import {
  TRY_PROPERTY_TYPES,
  TRY_QUESTIONS,
  type TryQuestion,
} from '../../../src/console/assistant-try-questions.js';
import {
  assertTryAllowed,
  differences,
  formatReport,
  hasPassed,
  runTrial,
} from '../../../src/console/assistant-try-run.js';
import { SeedRefused } from '../../../src/database/seeders/seed-helpers.js';
import {
  PROMPT_EXAMPLES,
  promptInput,
  systemPrompt,
} from '../../../src/policies/assistant/system-prompt.policy.js';
import { LlmError, type LlmProvider, type LlmRequest } from '../../../src/support/llm/index.js';

const codes = TRY_PROPERTY_TYPES.map((type) => type.code) as [string, ...string[]];
const schema = assistantModelOutputSchema(codes);
const [first] = TRY_QUESTIONS as readonly [TryQuestion];

/** Answers from a function instead of a service. */
function fake(answer: (request: LlmRequest, call: number) => string): LlmProvider & {
  requests: LlmRequest[];
} {
  const requests: LlmRequest[] = [];
  return {
    model: 'fake',
    requests,
    complete: async (request) => {
      requests.push(request);
      const text = answer(request, requests.length);
      return { text, tokens: { input: 1, output: 2, thought: 0 } };
    },
  };
}
const rightAnswers = () =>
  fake((_request, call) => JSON.stringify(TRY_QUESTIONS[call - 1]?.expected));

describe('assistant:try', () => {
  it('refuses to start without a key, and in CI even with one', () => {
    expect(() => assertTryAllowed({})).toThrow(SeedRefused);
    expect(() => assertTryAllowed({ ASSISTANT_API_KEY: ' ' })).toThrow('ASSISTANT_API_KEY');
    expect(() => assertTryAllowed({ CI: 'true', ASSISTANT_API_KEY: 'k' })).toThrow(
      'never runs in CI',
    );
    expect(assertTryAllowed({ ASSISTANT_API_KEY: ' k ' })).toBe('k');
  });

  it('has 20 different questions whose expected answers follow the schema', () => {
    expect(TRY_QUESTIONS).toHaveLength(20);
    expect(new Set(TRY_QUESTIONS.map(({ message }) => message)).size).toBe(20);
    for (const { message, expected } of TRY_QUESTIONS) {
      expect(schema.safeParse(expected).success, message).toBe(true);
    }
  });

  it('a follow-up has a state, and every other question is new', () => {
    for (const { kind, state, expected, message } of TRY_QUESTIONS) {
      expect(expected.mode, message).toBe(kind === 'follow-up' ? 'REFINE' : 'NEW');
      expect(state !== undefined, message).toBe(kind === 'follow-up');
    }
  });

  it('no question of the trial is an example of the prompt', () => {
    const prompt = systemPrompt(TRY_PROPERTY_TYPES);
    for (const { message } of TRY_QUESTIONS) expect(prompt).not.toContain(message);
  });

  it('every example of the prompt follows the schema it teaches', () => {
    for (const { answer, message } of PROMPT_EXAMPLES) {
      expect(schema.safeParse(answer).success, message).toBe(true);
    }
  });

  it('the prompt offers the property types it is given', () => {
    const prompt = systemPrompt([{ code: 'tower', nameAr: 'برج', nameEn: 'Tower' }]);
    expect(prompt).toContain('- tower: برج / Tower');
    expect(prompt).not.toContain('roof_apartment');
  });

  it('counts right answers, one call for each question', async () => {
    const provider = rightAnswers();
    const report = await runTrial(provider, TRY_QUESTIONS, 0);
    expect(report.calls).toBe(20);
    expect(hasPassed(report, 20)).toBe(true);
    expect(formatReport(report, 20)).toContain('20 of 20 right, 20 valid, 20 calls');
    expect(provider.requests[15]?.input).toBe(
      promptInput(TRY_QUESTIONS[15]?.message ?? '', TRY_QUESTIONS[15]?.state ?? null),
    );
  });

  it('does not pass with one answer that is not valid, nor with 15 right ones', async () => {
    const oneBroken = fake((_request, call) =>
      call === 3 ? 'no JSON' : JSON.stringify(TRY_QUESTIONS[call - 1]?.expected),
    );
    const broken = await runTrial(oneBroken, TRY_QUESTIONS, 0);
    expect(broken.results[2]).toMatchObject({ valid: false, wrong: ['not JSON'] });
    expect(hasPassed(broken, 20)).toBe(false);

    const outside = fake((_request, call) =>
      JSON.stringify(call > 15 ? first.expected : TRY_QUESTIONS[call - 1]?.expected),
    );
    const report = await runTrial(outside, TRY_QUESTIONS, 0);
    expect(report.results.every(({ valid }) => valid)).toBe(true);
    expect(report.results.filter(({ wrong }) => wrong.length === 0)).toHaveLength(15);
    expect(hasPassed(report, 20)).toBe(false);
  });

  it.each(['refused', 'bad_request', 'quota'] as const)(
    'stops at the first "%s" and shows what the provider said',
    async (kind) => {
      const provider = fake(() => {
        throw new LlmError(kind, 403, 'permission_denied', 'Not from this region.');
      });
      const report = await runTrial(provider, TRY_QUESTIONS, 0);
      expect(report.calls).toBe(1);
      expect(hasPassed(report, 20)).toBe(false);
      expect(formatReport(report, 20)).toContain(
        `stopped by the provider: ${kind}, 403, permission_denied: Not from this region.`,
      );
    },
  );

  it('goes on after a timeout, which counts as an answer that is not valid', async () => {
    const provider = fake((_request, call) => {
      if (call === 1) throw new LlmError('timeout');
      return JSON.stringify(TRY_QUESTIONS[call - 1]?.expected);
    });
    const report = await runTrial(provider, TRY_QUESTIONS, 0);
    expect(report.calls).toBe(20);
    expect(report.results.filter(({ valid }) => !valid)).toHaveLength(1);
    expect(hasPassed(report, 20)).toBe(false);
  });

  describe('right or wrong', () => {
    const expected = first.expected;
    const withSet = (set: AssistantModelOutput['set']) => ({ ...expected, set });

    it('a null filter is the same as a missing one', () => {
      expect(differences(withSet({ ...expected.set, stage: null }), expected)).toEqual([]);
    });

    it('a name is right with another spelling of the same letters or without its article', () => {
      for (const place_text of ['المزه', 'مزة', ' المزّة']) {
        expect(differences(withSet({ ...expected.set, place_text }), expected)).toEqual([]);
      }
      expect(differences(withSet({ ...expected.set, place_text: 'المزرعة' }), expected)).toEqual([
        'place_text: "المزرعة", expected "المزة"',
      ]);
    });

    it('a filter that is missing, added or different is wrong', () => {
      const { price_max: _price, ...withoutPrice } = expected.set;
      expect(differences(withSet(withoutPrice), expected)).toEqual([
        'price_max: nothing, expected 30000000',
      ]);
      expect(differences(withSet({ ...expected.set, bedrooms_min: 1 }), expected)).toEqual([
        'bedrooms_min: 1, expected nothing',
      ]);
    });

    it('the order of the cleared filters does not matter; the currency does', () => {
      const wanted: AssistantModelOutput = { ...expected, clear: ['price', 'area'] };
      expect(differences({ ...wanted, clear: ['area', 'price'] }, wanted)).toEqual([]);
      expect(differences({ ...expected, price_currency: 'SYP' }, expected)).toHaveLength(1);
    });

    it('out of scope: only the intent counts', () => {
      const wanted: AssistantModelOutput = { ...expected, intent: 'OUT_OF_SCOPE', set: {} };
      expect(differences({ ...wanted, mode: 'REFINE', topic: 'OTHER' }, wanted)).toEqual([]);
      expect(differences(expected, wanted)).toHaveLength(1);
    });
  });
});
