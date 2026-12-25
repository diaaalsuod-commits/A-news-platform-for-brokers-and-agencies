import { assistantModelOutputSchema } from '@reih/contracts';
import { describe, expect, it } from 'vitest';
import { EVAL_QUESTIONS } from '../../../src/console/assistant-eval-questions.js';
import {
  formatEval,
  hasPassedEval,
  invalidText,
  LOST_IN_ROW,
  parseEvalArgs,
  scoreOf,
} from '../../../src/console/assistant-eval-run.js';
import { TRY_PROPERTY_TYPES, TRY_QUESTIONS } from '../../../src/console/assistant-try-questions.js';
import { TRY_QUESTIONS_2 } from '../../../src/console/assistant-try-questions-2.js';
import { assertTryAllowed, runTrial } from '../../../src/console/assistant-try-run.js';
import { maskContacts } from '../../../src/policies/assistant/masking.policy.js';
import { promptInput, systemPrompt } from '../../../src/policies/assistant/system-prompt.policy.js';
import { FakeProvider, LlmError, type LlmProvider } from '../../../src/support/llm/index.js';

const TODAY = { year: 2026, quarter: 4 };
const codes = TRY_PROPERTY_TYPES.map(({ code }) => code) as [string, ...string[]];
const expectedOf = (input: string) =>
  EVAL_QUESTIONS.find(({ message, state }) => promptInput(message, state ?? null) === input)
    ?.expected;
/** A chat has words of its own, which the evaluation does not judge. */
const right = new FakeProvider('a', ({ input }) =>
  JSON.stringify({ ...expectedOf(input), reply: 'x' }),
);
const run = (provider: FakeProvider, maxCalls?: number) =>
  runTrial([provider, provider], EVAL_QUESTIONS, TODAY, {
    paceMs: 0,
    ...(maxCalls === undefined ? {} : { maxCalls }),
  });

describe('NFR-19 assistant:eval', () => {
  it('has 60 different questions whose expected answers follow the schema', () => {
    expect(EVAL_QUESTIONS).toHaveLength(60);
    expect(new Set(EVAL_QUESTIONS.map(({ message }) => message)).size).toBe(60);
    const schema = assistantModelOutputSchema(codes);
    for (const { message, expected } of EVAL_QUESTIONS) {
      expect(schema.safeParse(expected).success, message).toBe(true);
    }
  });

  it('none is in the prompt or among the 30 of the trial', () => {
    const prompt = systemPrompt(TRY_PROPERTY_TYPES, TODAY);
    const trial = new Set([...TRY_QUESTIONS, ...TRY_QUESTIONS_2].map(({ message }) => message));
    for (const { message } of EVAL_QUESTIONS) {
      expect(prompt).not.toContain(message);
      expect(trial.has(message), message).toBe(false);
    }
  });

  it('covers every kind of question that NFR-19 names', () => {
    const kinds = new Set(EVAL_QUESTIONS.map(({ kind }) => kind));
    for (const kind of [
      'dialect',
      'standard',
      'english',
      'number words',
      'old pounds',
      'follow-up',
      'project',
      'chat',
    ] as const) {
      expect(kinds.has(kind), kind).toBe(true);
    }
  });

  it('NFR-18 no question loses an amount to the masking', () => {
    for (const { message } of EVAL_QUESTIONS) expect(maskContacts(message)).toBe(message);
  });

  it('refuses CI and a missing key by its own name, and arguments it does not know', () => {
    expect(() => assertTryAllowed({ CI: '1' }, 'assistant:eval')).toThrow('assistant:eval never');
    expect(() => assertTryAllowed({}, 'assistant:eval')).toThrow('assistant:eval needs');
    expect(parseEvalArgs([], 60)).toEqual({ from: 1, maxCalls: 200 });
    expect(parseEvalArgs(['--from', '41', '--max-calls', '70'], 60)).toEqual({
      from: 41,
      maxCalls: 70,
    });
    for (const args of [
      ['--from', '61'],
      ['--from', '0'],
      ['--max-calls', '1'],
      ['--max-calls', '201'],
      ['--max-calls', 'x'],
      ['--all'],
    ]) {
      expect(() => parseEvalArgs(args, 60), args.join(' ')).toThrow('Usage');
    }
  });

  it('passes with 90% right intent and 85% exactly the right filters, and not below', () => {
    const score = (rightIntent: number, exact: number) => ({ asked: 60, rightIntent, exact });
    expect(hasPassedEval(score(54, 51), 60)).toBe(true);
    expect(hasPassedEval(score(53, 51), 60)).toBe(false);
    expect(hasPassedEval(score(54, 50), 60)).toBe(false);
    expect(hasPassedEval({ asked: 59, rightIntent: 59, exact: 59 }, 60)).toBe(false);
  });

  it('counts a wrong intent, a wrong filter and no answer', async () => {
    const wrong = new FakeProvider('a', ({ input }) => {
      const index = EVAL_QUESTIONS.findIndex(
        ({ message, state }) => promptInput(message, state ?? null) === input,
      );
      if (index === 0) return null;
      const expected = expectedOf(input);
      if (index === 1) return JSON.stringify({ ...expected, intent: 'CHAT', reply: 'x' });
      if (index === 2) return JSON.stringify({ ...expected, set: { places: ['x'] } });
      return JSON.stringify({ ...expected, reply: 'x' });
    });
    const { results } = await run(wrong);
    expect(scoreOf(results)).toEqual({ asked: 60, rightIntent: 58, exact: 57 });
  });

  it('stops before it could pass its number of calls, and then gives no verdict', async () => {
    const report = await run(right, 10);
    expect(report.results).toHaveLength(9);
    const text = formatEval(report, 1, 60);
    expect(text).toContain('questions 1 to 9 of 60');
    expect(text).toContain('no verdict');
    expect(formatEval(await run(right), 1, 60)).toContain('   PASSED');
  });

  describe('a lost connection (decided on 25 December 2026, before the next run)', () => {
    /** Both models fail as `failure` says for the numbered questions, and are right for the others. */
    const failing = (failure: (index: number, model: string) => LlmError | null) => {
      const model = (name: string): LlmProvider => ({
        model: name,
        complete: async (request) => {
          const index = EVAL_QUESTIONS.findIndex(
            ({ message, state }) => promptInput(message, state ?? null) === request.input,
          );
          const error = failure(index, name);
          if (error) throw error;
          return right.complete(request);
        },
      });
      return runTrial([model('a'), model('b')], EVAL_QUESTIONS, TODAY, {
        paceMs: 0,
        maxLostInRow: LOST_IN_ROW,
      });
    };
    const lost = (_index: number, model: string) =>
      model === 'a' ? new LlmError('timeout') : new LlmError('unavailable', null, 'ECONNRESET');

    it('NFR-19 three questions in a row without any HTTP answer end the run as INVALID, without a figure', async () => {
      const report = await failing((index, model) => (index >= 10 ? lost(index, model) : null));
      expect(report.results).toHaveLength(13);
      expect(report.invalid).toBe(true);
      const text = formatEval(report, 1, 60);
      expect(text).toContain('INVALID (connection)');
      expect(text).toContain('from question 1');
      expect(text).not.toContain('%');
      expect(text).not.toContain('PASSED');
      expect(text).not.toContain('right intent');
    });

    it('NFR-19 two in a row, and one after a question that was answered, do not end it', async () => {
      const report = await failing((index, model) =>
        [3, 4, 6, 7].includes(index) ? lost(index, model) : null,
      );
      expect(report.results).toHaveLength(60);
      expect(report.invalid).toBe(false);
      expect(scoreOf(report.results)).toEqual({ asked: 60, rightIntent: 56, exact: 56 });
    });

    it('NFR-19 an HTTP answer from one of the models, also an error, is no lost connection', async () => {
      const report = await failing((_index, model) =>
        model === 'a' ? new LlmError('timeout') : new LlmError('unavailable', 503),
      );
      expect(report.results).toHaveLength(60);
      expect(report.invalid).toBe(false);
      expect(formatEval(report, 1, 60)).toContain('NOT PASSED');
    });

    it('NFR-19 a connection that fails before question 1 is INVALID too', () => {
      expect(invalidText('ENOTFOUND')).toContain('INVALID (connection)');
      expect(invalidText('ENOTFOUND')).not.toContain('%');
    });
  });
});
