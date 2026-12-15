import 'reflect-metadata';
import { EnvValidationError, parseEnv } from '../config/env.schema.js';
import { SeedRefused } from '../database/seeders/seed-helpers.js';
import { assertE2eAllowed } from './e2e-guards.js';
import { formatReadProjectLine, parseProjectIdArg, readPublishedProject } from './e2e-read.js';

/**
 * Prints a project as ProjectReadModel returns it to brokers, with its licensed media, so the
 * end-to-end tests can check "returned by ProjectReadModel" without copying its filters
 * (docs/plans/p4.4.md, rule 11). Read-only; not an HTTP endpoint; local stacks only.
 *
 *   pnpm --filter @reih/api e2e:read-project --id <project uuid>
 *
 * Prints E2E_READ_PROJECT {"project":…,"media":[…]} and exits 0; a project that is not published
 * prints {"project":null,"media":[]}. A refusal or an error exits 1.
 */
async function main(): Promise<void> {
  const env = parseEnv(process.env);
  // Refuse before connecting to anything, and before the application is even loaded.
  assertE2eAllowed(env);
  const projectId = parseProjectIdArg(process.argv.slice(2));

  const { NestFactory } = await import('@nestjs/core');
  const { AppModule } = await import('../providers/app.module.js');
  const { ProjectReadModel } = await import('../services/content/index.js');
  const app = await NestFactory.createApplicationContext(AppModule, { logger: false });
  try {
    const result = await readPublishedProject(app.get(ProjectReadModel), projectId);
    process.stdout.write(formatReadProjectLine(result));
  } finally {
    await app.close();
  }
}

main().catch((error: unknown) => {
  const expected = error instanceof SeedRefused || error instanceof EnvValidationError;
  process.stderr.write(`${expected ? (error as Error).message : String(error)}\n`);
  process.exitCode = 1;
});
