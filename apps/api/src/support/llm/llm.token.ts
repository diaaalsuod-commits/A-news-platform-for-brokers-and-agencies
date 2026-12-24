import type { LlmProvider } from './llm-provider.js';

/** The first model and its fallback, or null when no key is set. */
export type LlmModels = readonly [LlmProvider, LlmProvider] | null;
export const LLM_MODELS = Symbol('LLM_MODELS');
