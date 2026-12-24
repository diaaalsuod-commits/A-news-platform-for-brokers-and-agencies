import { Module } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { ENV, type Env } from '../config/index.js';
import { providerDay } from '../policies/assistant/limits.policy.js';
import { recordedAnswer } from '../policies/assistant/recorded-answers.policy.js';
import {
  DailyCalls,
  FakeProvider,
  GeminiProvider,
  GuardedProvider,
  LLM_MODELS,
  type LlmModels,
} from '../support/llm/index.js';
import { REDIS } from '../support/queue/index.js';
import { RedisModule } from './redis.module.js';

/** The language model of the assistant: Gemini, or recorded answers in development and tests. */
export function llmModels(env: Env, redis: Redis): LlmModels {
  const names = [env.ASSISTANT_MODEL_PRIMARY, env.ASSISTANT_MODEL_FALLBACK] as const;
  if (env.ASSISTANT_PROVIDER === 'fake') {
    // No quota to protect: an e2e run must not use up the real calls of the same day.
    const fake = (model: string) => new FakeProvider(model, ({ input }) => recordedAnswer(input));
    return [fake(names[0]), fake(names[1])];
  }
  const apiKey = env.ASSISTANT_API_KEY;
  if (!apiKey) return null;
  const calls = new DailyCalls(redis, env.ASSISTANT_DAILY_CALLS, () => providerDay(new Date()));
  const gemini = (model: string) =>
    new GuardedProvider(new GeminiProvider({ apiKey, model }), calls);
  return [gemini(names[0]), gemini(names[1])];
}

@Module({
  imports: [RedisModule],
  providers: [{ provide: LLM_MODELS, inject: [ENV, REDIS], useFactory: llmModels }],
  exports: [LLM_MODELS],
})
export class LlmModule {}
