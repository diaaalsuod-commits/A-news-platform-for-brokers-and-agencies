import { type AssistantModelOutput, assistantModelOutputSchema } from '@reih/contracts';
import { describe, expect, it } from 'vitest';
import {
  TRY_PROPERTY_TYPES,
  TRY_QUESTIONS,
  type TryQuestion,
} from '../../../src/console/assistant-try-questions.js';
import {
  assertTryAllowed,
  callsOf,
  differences,
  formatReport,
  hasPassed,
  runTrial,
} from '../../../src/console/assistant-try-run.js';
import { checkedReply } from '../../../src/policies/assistant/chat-reply.policy.js';
import { TRY_QUESTIONS_2 } from '../../../src/console/assistant-try-questions-2.js';
import { SeedRefused } from '../../../src/database/seeders/seed-helpers.js';
import {
  PROMPT_EXAMPLES,
  promptInput,
  promptToday,
  systemPrompt,
} from '../../../src/policies/assistant/system-prompt.policy.js';
import { LlmError, type LlmProvider, type LlmRequest } from '../../../src/support/llm/index.js';

const codes = TRY_PROPERTY_TYPES.map((type) => type.code) as [string, ...string[]];
const schema = assistantModelOutputSchema(codes);
const [first] = TRY_QUESTIONS as readonly [TryQuestion];

const QUESTIONS = [...TRY_QUESTIONS, ...TRY_QUESTIONS_2];
const TODAY = { year: 2026, quarter: 4 };
/** A valid answer that is right for none of the questions. */
const OTHER = JSON.stringify({ ...first.expected, set: { place_text: 'x' } });
const indexOf = (input: string) =>
  QUESTIONS.findIndex(({ message, state }) => promptInput(message, state ?? null) === input);

/** Answers from a function instead of a service. */
function fake(
  model: string,
  answer: (input: string) => string,
): LlmProvider & { requests: LlmRequest[] } {
  const requests: LlmRequest[] = [];
  return {
    model,
    requests,
    complete: async (request) => {
      requests.push(request);
      return { text: answer(request.input), tokens: { input: 1, output: 2, thought: 0 } };
    },
  };
}
const rightAnswers = (model: string) =>
  fake(model, (input) => JSON.stringify({ ...QUESTIONS[indexOf(input)]?.expected, reply: 'x' }));
const nobody = (): never => {
  throw new Error('not to be asked');
};
const run = (models: readonly [LlmProvider, LlmProvider]) =>
  runTrial(models, QUESTIONS, TODAY, { paceMs: 0 });

describe('assistant:try', () => {
  it('refuses to start without a key, and in CI even with one', () => {
    expect(() => assertTryAllowed({})).toThrow(SeedRefused);
    expect(() => assertTryAllowed({ ASSISTANT_API_KEY: ' ' })).toThrow('ASSISTANT_API_KEY');
    expect(() => assertTryAllowed({ CI: 'true', ASSISTANT_API_KEY: 'k' })).toThrow(
      'never runs in CI',
    );
    expect(assertTryAllowed({ ASSISTANT_API_KEY: ' k ' })).toBe('k');
  });

  it('has 20 and 10 different questions whose expected answers follow the schema', () => {
    expect(TRY_QUESTIONS).toHaveLength(20);
    expect(TRY_QUESTIONS_2).toHaveLength(10);
    expect(new Set(QUESTIONS.map(({ message }) => message)).size).toBe(30);
    for (const { message, expected } of QUESTIONS) {
      expect(schema.safeParse(expected).success, message).toBe(true);
    }
  });

  it('a follow-up has a state, and every other question is new', () => {
    for (const { kind, state, expected, message } of QUESTIONS) {
      expect(expected.mode, message).toBe(kind.startsWith('follow-up') ? 'REFINE' : 'NEW');
      expect(state !== undefined, message).toBe(kind.startsWith('follow-up'));
    }
  });

  it('no question of the trial is an example of the prompt', () => {
    const prompt = systemPrompt(TRY_PROPERTY_TYPES, TODAY);
    for (const { message } of QUESTIONS) expect(prompt).not.toContain(message);
  });

  it('every example of the prompt follows the schema it teaches', () => {
    for (const { answer, message } of PROMPT_EXAMPLES) {
      expect(schema.safeParse(answer).success, message).toBe(true);
    }
  });

  it('BR-17 the examples of general chat pass the check of a reply, and no other example has one', () => {
    for (const { answer, message } of PROMPT_EXAMPLES) {
      if (answer.intent === 'CHAT')
        expect(checkedReply(answer.reply ?? ''), message).toBe(answer.reply);
      else expect(answer.reply, message).toBeUndefined();
    }
  });

  it('the prompt offers the property types it is given', () => {
    const prompt = systemPrompt([{ code: 'tower', nameAr: 'برج', nameEn: 'Tower' }], TODAY);
    expect(prompt).toContain('- tower: برج / Tower');
    expect(prompt).not.toContain('roof_apartment');
  });

  it('the prompt knows the current quarter of Syria', () => {
    expect(systemPrompt(TRY_PROPERTY_TYPES, promptToday('2027-04-01'))).toContain(
      'It is now quarter 2 of 2027',
    );
    expect(promptToday('2026-12-31')).toEqual({ year: 2026, quarter: 4 });
  });

  it('counts right answers, one call for each question', async () => {
    const primary = rightAnswers('a');
    const report = await run([primary, fake('b', nobody)]);
    expect(callsOf(report)).toBe(30);
    expect(hasPassed(report)).toBe(true);
    expect(formatReport(report)).toContain('round 1: first try 20, final 20 of 20 right');
    expect(formatReport(report)).toContain('round 2: first try 10, final 10 of 10 right');
    expect(primary.requests[15]?.input).toBe(
      promptInput(QUESTIONS[15]?.message ?? '', QUESTIONS[15]?.state ?? null),
    );
  });

  it('reports the first try alone beside the final answer', async () => {
    const primary = fake('a', () => {
      throw new LlmError('unavailable', 503, 'service_unavailable', 'High demand.');
    });
    const report = await run([primary, rightAnswers('b')]);
    expect(callsOf(report)).toBe(60);
    expect(report.results.every(({ first, valid }) => first.length > 0 && valid)).toBe(true);
    expect(hasPassed(report)).toBe(true);
    const text = formatReport(report);
    expect(text).toContain('first try WRONG; final valid, right; 2 calls');
    expect(text).toContain('a: unavailable, 503, service_unavailable: High demand.');
  });

  it.each([
    ['an answer that is not valid', (index: number) => (index === 3 ? 'no JSON' : null)],
    ['15 right ones of the first round', (index: number) => (index < 5 ? OTHER : null)],
    ['7 right ones of the second round', (index: number) => (index >= 27 ? OTHER : null)],
  ])('does not pass with %s', async (_name, instead) => {
    const answer = (input: string) => {
      const index = indexOf(input);
      return instead(index) ?? JSON.stringify({ ...QUESTIONS[index]?.expected, reply: 'x' });
    };
    const report = await run([fake('a', answer), fake('b', answer)]);
    expect(report.results).toHaveLength(30);
    expect(hasPassed(report)).toBe(false);
  });

  it.each(['refused', 'bad_request', 'quota'] as const)(
    'stops at the first "%s" and shows what the provider said',
    async (kind) => {
      const primary = fake('a', () => {
        throw new LlmError(kind, 403, 'some_code', 'Not from this region.');
      });
      const report = await run([primary, rightAnswers('b')]);
      expect(report.results).toHaveLength(1);
      expect(hasPassed(report)).toBe(false);
      expect(formatReport(report)).toContain(
        `stopped: a: ${kind}, 403, some_code: Not from this region.`,
      );
    },
  );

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

    it('general chat: only the intent counts', () => {
      const wanted: AssistantModelOutput = { ...expected, intent: 'CHAT', set: {} };
      expect(differences({ ...wanted, mode: 'REFINE', topic: 'OTHER' }, wanted)).toEqual([]);
      expect(differences(expected, wanted)).toHaveLength(1);
    });
  });
});
