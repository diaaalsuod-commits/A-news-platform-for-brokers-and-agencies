import { describe, expect, it } from 'vitest';
import { EVAL_QUESTIONS } from '../../../src/console/assistant-eval-questions.js';
import { parseFreeArgs, shownAnswer } from '../../../src/console/assistant-free.js';
import { DATA_QUESTIONS, GENERAL_MESSAGES } from '../../../src/console/assistant-free-questions.js';
import { TRY_PROPERTY_TYPES, TRY_QUESTIONS } from '../../../src/console/assistant-try-questions.js';
import { TRY_QUESTIONS_2 } from '../../../src/console/assistant-try-questions-2.js';
import { systemPrompt } from '../../../src/policies/assistant/system-prompt.policy.js';

const questions = [...GENERAL_MESSAGES, ...DATA_QUESTIONS].map(({ message }) => message);

describe('assistant:free', () => {
  it('has 25 general and 25 data questions, none in the prompt, in AI-T or in NFR-19', () => {
    expect(GENERAL_MESSAGES).toHaveLength(25);
    expect(DATA_QUESTIONS).toHaveLength(25);
    expect(new Set(questions).size).toBe(50);
    const prompt = systemPrompt(TRY_PROPERTY_TYPES, { year: 2026, quarter: 4 });
    const judged = new Set(
      [...TRY_QUESTIONS, ...TRY_QUESTIONS_2, ...EVAL_QUESTIONS].map(({ message }) => message),
    );
    for (const message of questions) {
      expect(prompt).not.toContain(message);
      expect(judged.has(message), message).toBe(false);
      expect(message.length).toBeLessThanOrEqual(300);
    }
  });

  it('takes a set and a limit of calls, and nothing else', () => {
    expect(parseFreeArgs(['--set', 'data'])).toEqual({ set: 'data', only: [], maxCalls: 50 });
    expect(parseFreeArgs(['--set', 'general', '--only', '2,16'])).toMatchObject({ only: [2, 16] });
    for (const args of [
      [],
      ['--set', 'x'],
      ['--set', 'data', '--only', 'a'],
      ['--set', 'constructor'],
      ['--set', 'data', '--max-calls', '61'],
    ]) {
      expect(() => parseFreeArgs(args), args.join(' ')).toThrow('Usage');
    }
  });

  it('prints all that the broker sees: the label, the notes, the figures', () => {
    const lines = shownAnswer(
      {
        conversationId: '6a1f3c1e-0000-4000-8000-000000000001',
        kind: 'DATA_INFO',
        displayText: 'سطر \u20661\u2069\nسطر 2',
        speechText: '',
        general: true,
        notes: ['ملاحظة'],
        items: [],
        total: 0,
        options: [{ id: 'x', name: 'المزة' }],
        project: null,
        map: null,
        data: {
          places: [
            {
              id: '6a1f3c1e-0000-4000-8000-000000000001',
              name: 'درعا',
              projects: 0,
              units: 0,
              price: null,
            },
          ],
          projects: [],
          developers: [],
        },
        rate: null,
      },
      'ar',
    );
    expect(lines).toEqual([
      'سطر 1',
      'سطر 2',
      '[إجابة عامة من الذكاء الاصطناعي، وليست من بيانات REIH]',
      '- ملاحظة',
      '( المزة )',
      '• درعا | projects 0 | units 0',
    ]);
  });
});
