import { marketToday } from '@reih/contracts';
import { SeedRefused } from '../database/seeders/seed-helpers.js';
import { promptToday } from '../policies/assistant/system-prompt.policy.js';
import { GeminiProvider } from '../support/llm/index.js';
import { TRY_QUESTIONS } from './assistant-try-questions.js';
import { TRY_QUESTIONS_2 } from './assistant-try-questions-2.js';
import {
  assertTryAllowed,
  callsOf,
  formatReport,
  hasPassed,
  runTrial,
  TRY_MODELS,
} from './assistant-try-run.js';

/** AI-T: the 30 questions, once with each model first and the other as its fallback, at the same time. */
async function main(): Promise<void> {
  const apiKey = assertTryAllowed(process.env);
  const [primary, fallback] = TRY_MODELS.map((model) => new GeminiProvider({ apiKey, model })) as [
    GeminiProvider,
    GeminiProvider,
  ];
  const questions = [...TRY_QUESTIONS, ...TRY_QUESTIONS_2];
  const today = promptToday(marketToday());
  const reports = await Promise.all([
    runTrial([primary, fallback], questions, today),
    runTrial([fallback, primary], questions, today),
  ]);
  for (const report of reports) process.stdout.write(`${formatReport(report)}\n`);
  const calls = reports.reduce((sum, report) => sum + callsOf(report), 0);
  process.stdout.write(`${calls} real calls in this run (at most 200 a day).\n`);
  // The assistant's own order decides: the first model with the second as its fallback.
  if (!hasPassed(reports[0])) process.exitCode = 1;
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof SeedRefused ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
