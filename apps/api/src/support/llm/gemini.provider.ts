import { z } from 'zod';
import {
  LlmError,
  type LlmErrorKind,
  type LlmProvider,
  type LlmReply,
  type LlmRequest,
} from './llm-provider.js';

const GEMINI_URL = 'https://generativelanguage.googleapis.com';
/** The version of the API these fields were read from (documentation of 2026-12-24). */
const API_REVISION = '2026-05-20';
const TIMEOUT_MS = 8_000;
/** Room for a chat reply of about 700 letters, which in Arabic is some 400 tokens, and the JSON around it. */
const MAX_OUTPUT_TOKENS = 1_000;

export interface GeminiOptions {
  apiKey: string;
  model: string;
  /** Only the tests change these two. */
  baseUrl?: string;
  timeoutMs?: number;
}

const count = z.number().int().min(0).catch(0);
const interactionSchema = z.object({
  status: z.string(),
  steps: z
    .array(
      z.object({
        type: z.string(),
        content: z.array(z.object({ type: z.string(), text: z.string().optional() })).optional(),
      }),
    )
    .default([]),
  usage: z
    .object({ total_input_tokens: count, total_output_tokens: count, total_thought_tokens: count })
    .optional(),
});
const errorSchema = z.object({
  error: z.object({ code: z.union([z.string(), z.number()]).optional(), message: z.string() }),
});

/** An HTTP status, and for 400 the code, as what the caller can do about it. */
function kindOf(status: number, code: string | null): LlmErrorKind {
  if (status === 429) return code === 'quota_exceeded' ? 'quota' : 'rate_limited';
  if (status === 408 || status === 504) return 'timeout';
  if (status >= 500) return 'unavailable';
  if (status === 401 || status === 402 || status === 403) return 'refused';
  // A region or a project that is not served is a 400 with this code, not a 403.
  if (code?.toLowerCase() === 'failed_precondition') return 'refused';
  return 'bad_request';
}

/**
 * Google's Gemini API, through its Interactions API with structured output. Plain fetch, no SDK. The key
 * goes in a header, never in the address, and store: false keeps the question out of the provider's
 * stored interactions (NFR-18).
 */
export class GeminiProvider implements LlmProvider {
  readonly model: string;
  readonly #apiKey: string;
  private readonly url: string;
  private readonly timeoutMs: number;

  constructor({ apiKey, model, baseUrl = GEMINI_URL, timeoutMs = TIMEOUT_MS }: GeminiOptions) {
    this.#apiKey = apiKey;
    this.model = model;
    this.url = `${baseUrl}/v1beta/interactions`;
    this.timeoutMs = timeoutMs;
  }

  async complete({
    instructions,
    input,
    schema,
    timeoutMs,
    signal,
  }: LlmRequest): Promise<LlmReply> {
    const limit = AbortSignal.timeout(Math.min(timeoutMs ?? this.timeoutMs, this.timeoutMs));
    let status: number;
    let body: string;
    try {
      const response = await fetch(this.url, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-goog-api-key': this.#apiKey,
          'api-revision': API_REVISION,
        },
        // No temperature: these models ignore it, and later ones may refuse it.
        body: JSON.stringify({
          model: this.model,
          system_instruction: instructions,
          input,
          store: false,
          response_format: { type: 'text', mime_type: 'application/json', schema },
          generation_config: { thinking_level: 'minimal', max_output_tokens: MAX_OUTPUT_TOKENS },
        }),
        // A redirect would send the key to another address.
        redirect: 'error',
        // Covers the body too, not only the first byte.
        signal: signal ? AbortSignal.any([limit, signal]) : limit,
      });
      status = response.status;
      body = await response.text();
    } catch (error) {
      if (signal?.aborted) throw new LlmError('aborted');
      if (limit.aborted) throw new LlmError('timeout');
      throw new LlmError('unavailable', null, connectionCode(error));
    }

    const json = parseJson(body);
    if (status < 200 || status > 299) throw this.failure(status, json);
    const interaction = interactionSchema.safeParse(json);
    if (!interaction.success) throw new LlmError('unavailable', status);

    const { status: outcome, steps, usage } = interaction.data;
    const text = steps
      .filter((step) => step.type === 'model_output')
      .flatMap((step) => step.content ?? [])
      .map((content) => (content.type === 'text' ? (content.text ?? '') : ''))
      .join('');
    if (outcome !== 'completed' || text === '') {
      throw new LlmError('incomplete', status, outcome.slice(0, 40));
    }
    return {
      text,
      tokens: {
        input: usage?.total_input_tokens ?? 0,
        output: usage?.total_output_tokens ?? 0,
        thought: usage?.total_thought_tokens ?? 0,
      },
    };
  }

  private failure(status: number, json: unknown): LlmError {
    const parsed = errorSchema.safeParse(json);
    if (!parsed.success) return new LlmError(kindOf(status, null), status);
    const { code, message } = parsed.data.error;
    const name = code === undefined ? null : String(code).slice(0, 60);
    return new LlmError(
      kindOf(status, name),
      status,
      name,
      message.replaceAll(this.#apiKey, '[key]'),
    );
  }
}

/**
 * Whether Google's API can be reached at all: null when any HTTP answer comes, otherwise why none did. It
 * sends no key and asks no model, so it costs no call.
 */
export async function geminiConnectionProblem(
  baseUrl = GEMINI_URL,
  timeoutMs = TIMEOUT_MS,
): Promise<string | null> {
  const limit = AbortSignal.timeout(timeoutMs);
  try {
    const response = await fetch(`${baseUrl}/v1beta/models`, { redirect: 'manual', signal: limit });
    await response.body?.cancel();
    return null;
  } catch (error) {
    return limit.aborted ? 'timeout' : (connectionCode(error) ?? 'no connection');
  }
}

/** Why no connection was made, such as ENOTFOUND or ECONNRESET: ours to fix, not the provider's. */
function connectionCode(error: unknown): string | null {
  const cause = error instanceof Error ? error.cause : null;
  const code = cause && typeof cause === 'object' && 'code' in cause ? cause.code : null;
  return typeof code === 'string' && /^[A-Z0-9_]{1,40}$/.test(code) ? code : null;
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
