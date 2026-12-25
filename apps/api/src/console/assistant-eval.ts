import { marketToday } from '@reih/contracts';
import { SeedRefused } from '../database/seeders/seed-helpers.js';
import { promptToday } from '../policies/assistant/system-prompt.policy.js';
import { geminiConnectionProblem, GeminiProvider } from '../support/llm/index.js';
import { EVAL_QUESTIONS } from './assistant-eval-questions.js';
import { formatEval, invalidText, LOST_IN_ROW, parseEvalArgs } from './assistant-eval-run.js';
import { assertTryAllowed, runTrial, TRY_MODELS } from './assistant-try-run.js';

/** One question every 5.5 s: a model gets one call of it at most, and its limit is 15 a minute. */
const PACE_MS = 5_500;

/** NFR-19: the 60 questions to the real provider, asked as the assistant asks. */
async function main(): Promise<void> {
  const apiKey = assertTryAllowed(process.env, 'assistant:eval');
  const { from, maxCalls } = parseEvalArgs(process.argv.slice(2), EVAL_QUESTIONS.length);
  const problem = await geminiConnectionProblem();
  if (problem !== null) {
    process.stdout.write(invalidText(`Google's API could not be reached (${problem})`));
    process.exitCode = 1;
    return;
  }
  const [primary, fallback] = TRY_MODELS;
  const report = await runTrial(
    [
      new GeminiProvider({ apiKey, model: primary }),
      new GeminiProvider({ apiKey, model: fallback }),
    ],
    EVAL_QUESTIONS.slice(from - 1),
    promptToday(marketToday()),
    { paceMs: PACE_MS, maxCalls, maxLostInRow: LOST_IN_ROW },
  );
  process.stdout.write(formatEval(report, from, EVAL_QUESTIONS.length));
  if (report.invalid) process.exitCode = 1;
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof SeedRefused ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
