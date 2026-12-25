import 'reflect-metadata';
import { parseArgs } from 'node:util';
import type { AssistantResponse, Money } from '@reih/contracts';
import { messages } from '@reih/i18n';
import { EnvValidationError, parseEnv } from '../config/env.schema.js';
import { SeedRefused } from '../database/seeders/seed-helpers.js';
import { languageOf } from '../policies/assistant/small-talk.policy.js';
import { LlmError, type LlmProvider } from '../support/llm/index.js';
import { readOnlyUrl } from './assistant-ask.js';
import { DATA_QUESTIONS, type FreeQuestion, GENERAL_MESSAGES } from './assistant-free-questions.js';
import { assertTryAllowed } from './assistant-try-run.js';
import { assertE2eAllowed } from './e2e-guards.js';

const SETS: Record<string, readonly FreeQuestion[]> = {
  general: GENERAL_MESSAGES,
  data: DATA_QUESTIONS,
};
const USAGE =
  'Usage: assistant:free --set general|data [--only <number>,<number>...] [--max-calls <number>]';
/** 15 requests a minute are free for each model, and a question asks a model once. */
const PACE_MS = 5_500;

export function parseFreeArgs(args: string[]): {
  set: keyof typeof SETS;
  /** The numbers of the questions to ask; empty for all. */
  only: number[];
  maxCalls: number;
} {
  let values: { set?: string; only?: string; 'max-calls'?: string };
  try {
    ({ values } = parseArgs({
      args,
      options: {
        set: { type: 'string' },
        only: { type: 'string' },
        'max-calls': { type: 'string' },
      },
      strict: true,
    }));
  } catch {
    throw new SeedRefused(USAGE);
  }
  const maxCalls = Number(values['max-calls'] ?? 50);
  if (!values.set || !Object.hasOwn(SETS, values.set) || !(maxCalls >= 2 && maxCalls <= 60)) {
    throw new SeedRefused(USAGE);
  }
  const only = (values.only?.split(',') ?? []).map(Number);
  if (!only.every((number) => Number.isInteger(number) && number >= 1))
    throw new SeedRefused(USAGE);
  return { set: values.set, only, maxCalls };
}

const money = ({ syp, converted }: Money) =>
  `${syp} SYP${converted ? ` (${converted.currency} ${converted.amount})` : ''}`;

/** Everything the panel shows of an answer, in its order. */
export function shownAnswer(answer: AssistantResponse, language: 'ar' | 'en'): string[] {
  const text = (value: string) => value.replace(/[\u2066-\u2069]/g, '');
  const { places = [], projects = [], developers = [] } = answer.data ?? {};
  return [
    ...text(answer.displayText).split('\n'),
    ...(answer.general ? [`[${messages[language].assistantPanel.general}]`] : []),
    ...answer.notes.map((note) => `- ${text(note)}`),
    ...answer.options.map(({ name }) => `( ${name} )`),
    ...places.map(
      ({ name, projects: count, units, price }) =>
        `• ${name} | projects ${count} | units ${units}` +
        (price ? ` | ${money(price.min)} – ${money(price.max)}` : ''),
    ),
    ...projects.map(
      ({ name, district, units, from }) =>
        `• ${name} (${district}) | units ${units}${from ? ` | from ${money(from)}` : ''}`,
    ),
    ...developers.map(({ name, projects: count }) => `• ${name} | projects ${count}`),
    ...answer.items.map(
      ({ project, district, propertyType, layout, size, price }) =>
        `• ${project.name} (${district.name}) | ${propertyType.name} | ${layout.name} | ${size} m² | ${money(price)}`,
    ),
    ...(answer.items.length > 0 ? [`total ${answer.total}`] : []),
  ];
}

/**
 * Free questions through the whole service with the real language model, on the local database: SELECT only, the
 * state in Redis. For each, what the model understood and what the broker sees. Local stacks only, never CI.
 *
 *   pnpm --filter @reih/api assistant:free --set data
 */
async function main(): Promise<void> {
  assertTryAllowed(process.env, 'assistant:free');
  assertE2eAllowed(parseEnv(process.env));
  const { set, only, maxCalls } = parseFreeArgs(process.argv.slice(2));
  process.env.DATABASE_URL = readOnlyUrl(process.env.DATABASE_URL ?? '');
  // The real one, whatever .env says for the development server.
  process.env.ASSISTANT_PROVIDER = 'gemini';

  const { NestFactory } = await import('@nestjs/core');
  const { AppModule } = await import('../providers/app.module.js');
  const { AssistantService } = await import('../services/assistant/assistant.service.js');
  const { AgencyService } = await import('../services/agency/index.js');
  const { LLM_MODELS } = await import('../support/llm/index.js');
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error'] });
  try {
    const { items } = await app.get(AgencyService).list({ page: 1, pageSize: 1, status: 'active' });
    const agency = items[0];
    if (!agency)
      throw new SeedRefused('assistant:free needs an active agency (pnpm db:seed:demo).');
    // Nobody's account: the id only names the conversation in Redis.
    const user = {
      id: 'assistant-free',
      role: 'broker',
      agencyId: agency.id,
      sessionId: '',
    } as const;

    let calls = 0;
    let quota = false;
    let heard: string[] = [];
    for (const model of app.get<LlmProvider[]>(LLM_MODELS, { strict: false })) {
      const complete = model.complete.bind(model);
      model.complete = async (request) => {
        try {
          const reply = await complete(request);
          calls += 1;
          heard.push(`${model.model}: ${reply.text.replace(/\s+/g, ' ')}`);
          return reply;
        } catch (error) {
          const { kind, status, code } = error as LlmError;
          if (kind !== 'not_called') calls += 1;
          quota ||= kind === 'quota' || code === 'daily_limit';
          heard.push(`${model.model}: ${[kind, status, code].filter(Boolean).join(', ')}`);
          throw error;
        }
      };
    }

    const questions = SETS[set] as readonly FreeQuestion[];
    let conversationId: string | undefined;
    for (const [index, { message, follows }] of questions.entries()) {
      if (only.length > 0 && !only.includes(index + 1)) continue;
      if (quota || calls + 2 > maxCalls) {
        process.stdout.write(
          `stopped before ${index + 1}: ${quota ? 'quota' : 'the limit of calls'}\n`,
        );
        break;
      }
      const started = performance.now();
      heard = [];
      const language = languageOf(message);
      const answer = await app
        .get(AssistantService)
        .ask(
          user,
          { message, currency: 'SYP', ...(follows && conversationId ? { conversationId } : {}) },
          language,
        );
      conversationId = answer.conversationId;
      process.stdout.write(
        [
          `== ${index + 1}. ${message}`,
          ...heard.map((line) => `   understood ${line}`),
          `   ${answer.kind}, ${Math.round(performance.now() - started)} ms`,
          ...shownAnswer(answer, language).map((line) => `   | ${line}`),
          '',
          '',
        ].join('\n'),
      );
      const rest = PACE_MS - (performance.now() - started);
      if (rest > 0) await new Promise((resolve) => setTimeout(resolve, rest));
    }
    process.stdout.write(`${calls} real calls in this run.\n`);
  } finally {
    await app.close();
  }
}

if (process.argv[1]?.endsWith('assistant-free.js')) {
  main().catch((error: unknown) => {
    const expected = error instanceof SeedRefused || error instanceof EnvValidationError;
    process.stderr.write(`${expected ? (error as Error).message : String(error)}\n`);
    process.exitCode = 1;
  });
}
