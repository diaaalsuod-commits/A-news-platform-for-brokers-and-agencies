import { SeedRefused } from '../database/seeders/seed-helpers.js';
import { GeminiProvider } from '../support/llm/index.js';
import { TRY_QUESTIONS } from './assistant-try-questions.js';
import {
  assertTryAllowed,
  formatReport,
  hasPassed,
  runTrial,
  TRY_MODELS,
} from './assistant-try-run.js';

/** AI-T: the 20 questions to both models, at the same time because each has its own limits. */
async function main(): Promise<void> {
  const apiKey = assertTryAllowed(process.env);
  const reports = await Promise.all(
    TRY_MODELS.map((model) => runTrial(new GeminiProvider({ apiKey, model }), TRY_QUESTIONS)),
  );
  for (const report of reports) {
    process.stdout.write(`${formatReport(report, TRY_QUESTIONS.length)}\n`);
  }
  const calls = reports.reduce((sum, report) => sum + report.calls, 0);
  process.stdout.write(`${calls} real calls in this run (at most 100 a day).\n`);
  if (!reports.some((report) => hasPassed(report, TRY_QUESTIONS.length))) process.exitCode = 1;
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof SeedRefused ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
