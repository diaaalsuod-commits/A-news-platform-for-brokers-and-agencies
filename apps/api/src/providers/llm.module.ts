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
  type LlmProvider,
} from '../support/llm/index.js';
import { REDIS } from '../support/queue/index.js';
import { RedisModule } from './redis.module.js';

/** The language model of the assistant: Gemini, or recorded answers in development and tests. */
export function llmModels(env: Env, redis: Redis): LlmModels {
  const names = [env.ASSISTANT_MODEL_PRIMARY, env.ASSISTANT_MODEL_FALLBACK] as const;
  let provider: (model: string) => LlmProvider;
  if (env.ASSISTANT_PROVIDER === 'fake') {
    provider = (model) => new FakeProvider(model, ({ input }) => recordedAnswer(input));
  } else {
    const apiKey = env.ASSISTANT_API_KEY;
    if (!apiKey) return null;
    provider = (model) => new GeminiProvider({ apiKey, model });
  }
  const calls = new DailyCalls(redis, env.ASSISTANT_DAILY_CALLS, () => providerDay(new Date()));
  return [
    new GuardedProvider(provider(names[0]), calls),
    new GuardedProvider(provider(names[1]), calls),
  ];
}

@Module({
  imports: [RedisModule],
  providers: [{ provide: LLM_MODELS, inject: [ENV, REDIS], useFactory: llmModels }],
  exports: [LLM_MODELS],
})
export class LlmModule {}
