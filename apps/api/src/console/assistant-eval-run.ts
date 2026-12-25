import { parseArgs } from 'node:util';
import { SeedRefused } from '../database/seeders/seed-helpers.js';
import { callsOf, questionLines, type TryReport, type TryResult } from './assistant-try-run.js';

/** NFR-19 */
const RIGHT_INTENT = 90;
const RIGHT_FILTERS = 85;

/** Decided on 25 December 2026, before the next run: so many questions in a row without any HTTP answer. */
export const LOST_IN_ROW = 3;

const USAGE = 'Usage: assistant:eval [--from <question>] [--max-calls <number>]';

/** Where to begin, and when to stop: a run may be split so that a day's calls are enough. */
export function parseEvalArgs(
  args: string[],
  questions: number,
): { from: number; maxCalls: number } {
  let values: { from?: string; 'max-calls'?: string };
  try {
    ({ values } = parseArgs({
      args,
      options: { from: { type: 'string' }, 'max-calls': { type: 'string' } },
      strict: true,
    }));
  } catch {
    throw new SeedRefused(USAGE);
  }
  const whole = (text: string | undefined, fallback: number) =>
    text === undefined ? fallback : /^\d{1,3}$/.test(text) ? Number(text) : NaN;
  const from = whole(values.from, 1);
  // Never more than the owner's limit of 200 real calls a day.
  const maxCalls = whole(values['max-calls'], 200);
  if (!(from >= 1 && from <= questions) || !(maxCalls >= 2 && maxCalls <= 200)) {
    throw new SeedRefused(USAGE);
  }
  return { from, maxCalls };
}

export interface EvalScore {
  asked: number;
  rightIntent: number;
  /** Right in everything the search uses: intent, mode, filters, unit, currency and topic. */
  exact: number;
}

/** An answer that is not valid has neither the right intent nor the right filters. */
export function scoreOf(results: readonly TryResult[]): EvalScore {
  const intentWrong = ({ valid, final }: TryResult) =>
    !valid || final.some((difference) => difference.startsWith('intent:'));
  return {
    asked: results.length,
    rightIntent: results.filter((result) => !intentWrong(result)).length,
    exact: results.filter(({ final }) => final.length === 0).length,
  };
}

export const hasPassedEval = (score: EvalScore, questions: number): boolean =>
  score.asked === questions &&
  score.rightIntent * 100 >= RIGHT_INTENT * questions &&
  score.exact * 100 >= RIGHT_FILTERS * questions;

/** No score and no percentage: what was asked before the connection was lost is not patched later. */
export const invalidText = (why: string): string =>
  [
    '   INVALID (connection): no figures and no verdict.',
    `   ${why}. Repeat the whole run from question 1.`,
    '',
  ].join('\n');

export function formatEval(report: TryReport, from: number, questions: number): string {
  const { results, stopped } = report;
  if (report.invalid) {
    const asked = `-- ${results.length} questions asked, ${callsOf(report)} real calls`;
    return [...questionLines(results, from), asked, invalidText(stopped ?? '')].join('\n');
  }
  const score = scoreOf(results);
  const percent = (part: number) => `${((part * 100) / Math.max(score.asked, 1)).toFixed(1)}%`;
  const first = results.filter((result) => result.first.length === 0).length;
  return [
    ...questionLines(results, from),
    `-- questions ${from} to ${from + score.asked - 1} of ${questions}, ${report.model} first`,
    `   right intent: ${score.rightIntent} of ${score.asked}, ${percent(score.rightIntent)} (NFR-19: ${RIGHT_INTENT}%)`,
    `   exactly the right filters: ${score.exact} of ${score.asked}, ${percent(score.exact)} (NFR-19: ${RIGHT_FILTERS}%); first try alone: ${first}`,
    `   valid: ${results.filter(({ valid }) => valid).length}; ${callsOf(report)} real calls`,
    ...(stopped ? [`   stopped: ${stopped}`] : []),
    score.asked === questions
      ? `   ${hasPassedEval(score, questions) ? 'PASSED' : 'NOT PASSED'}`
      : '   A part of the questions: no verdict.',
    '',
  ].join('\n');
}
