import 'reflect-metadata';
import type { AssistantResponse } from '@reih/contracts';
import { EnvValidationError, parseEnv } from '../config/env.schema.js';
import { SeedRefused } from '../database/seeders/seed-helpers.js';
import { ASK_QUESTIONS } from './assistant-ask-questions.js';
import { assertTryAllowed } from './assistant-try-run.js';
import { assertE2eAllowed } from './e2e-guards.js';

/** Every connection of this process refuses to write: PostgreSQL itself stops a mistake of ours. */
export function readOnlyUrl(databaseUrl: string): string {
  const url = new URL(databaseUrl);
  url.searchParams.set('options', '-c default_transaction_read_only=on');
  return url.toString();
}

/** One answer as the owner reads it: all of it, without the marks for the direction of the text. */
export function formatAnswer(shows: string, message: string, answer: AssistantResponse): string {
  const text = (value: string) => value.replace(/[\u2066-\u2069]/g, '');
  return [
    `== ${shows}`,
    `السؤال: ${message}`,
    `kind: ${answer.kind}, total: ${answer.total}`,
    text(answer.displayText),
    ...answer.items.map(
      ({ project, district, propertyType, layout, size, price, lastVerifiedOn, stale }) =>
        `• ${project.name} (${district.name}) | ${propertyType.name} | ${layout.name} | ${size} m² | ` +
        `${price.syp} SYP | ${lastVerifiedOn}${stale ? ' | stale' : ''}`,
    ),
    ...(answer.options.length > 0
      ? [`الخيارات: ${answer.options.map(({ name }) => name).join(' | ')}`]
      : []),
    `الصوت: ${text(answer.speechText)}`,
    '',
  ].join('\n');
}

/**
 * AI-3: ten questions through the whole service with the real provider, on the local database: SELECT only,
 * the state in Redis. Local stacks only, never CI.
 *
 *   pnpm --filter @reih/api assistant:ask
 */
async function main(): Promise<void> {
  assertTryAllowed(process.env, 'assistant:ask');
  assertE2eAllowed(parseEnv(process.env));
  process.env.DATABASE_URL = readOnlyUrl(process.env.DATABASE_URL ?? '');

  const { NestFactory } = await import('@nestjs/core');
  const { AppModule } = await import('../providers/app.module.js');
  const { AssistantService } = await import('../services/assistant/assistant.service.js');
  const { AgencyService } = await import('../services/agency/index.js');
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  try {
    const { items } = await app.get(AgencyService).list({ page: 1, pageSize: 1, status: 'active' });
    const agency = items[0];
    if (!agency) throw new SeedRefused('assistant:ask needs an active agency (pnpm db:seed:demo).');
    // Nobody's account: the id only names the conversation in Redis.
    const user = {
      id: 'assistant-ask',
      role: 'broker',
      agencyId: agency.id,
      sessionId: '',
    } as const;
    let conversationId: string | undefined;
    for (const { shows, message, follows } of ASK_QUESTIONS) {
      const answer = await app
        .get(AssistantService)
        .ask(
          user,
          { message, currency: 'SYP', ...(follows && conversationId ? { conversationId } : {}) },
          'ar',
        );
      conversationId = answer.conversationId;
      process.stdout.write(`${formatAnswer(shows, message, answer)}\n`);
    }
  } finally {
    await app.close();
  }
}

if (process.argv[1]?.endsWith('assistant-ask.js')) {
  main().catch((error: unknown) => {
    const expected = error instanceof SeedRefused || error instanceof EnvValidationError;
    process.stderr.write(`${expected ? (error as Error).message : String(error)}\n`);
    process.exitCode = 1;
  });
}
