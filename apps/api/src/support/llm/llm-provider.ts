/** What a language model is asked: instructions, one input, and the JSON Schema of its answer. */
export interface LlmRequest {
  instructions: string;
  input: string;
  schema: Record<string, unknown>;
  /** Shorter than the provider's own limit when the caller has less time left. */
  timeoutMs?: number;
  /** Aborted when nobody waits for this answer any more. */
  signal?: AbortSignal;
}

export interface LlmReply {
  /** The model's text, expected to be JSON. Not checked here. */
  text: string;
  tokens: { input: number; output: number; thought: number };
}

/** The port to a language model service. Another provider is another class, not another caller. */
export interface LlmProvider {
  readonly model: string;
  /** Rejects with LlmError only. */
  complete(request: LlmRequest): Promise<LlmReply>;
}

/**
 * - refused: the key, the project or the region is not accepted; asking again cannot help.
 * - bad_request: the provider does not accept the request itself.
 * - rate_limited: too many requests just now; quota: the limit of the day is used up.
 * - timeout, unavailable: no answer now.
 * - incomplete: an answer without a finished text.
 * - aborted: the other model has answered first, so we gave this call up.
 * - not_called: we did not ask: the day's own limit is reached, or the model is left alone for a minute.
 */
export type LlmErrorKind =
  | 'refused'
  | 'bad_request'
  | 'rate_limited'
  | 'quota'
  | 'timeout'
  | 'unavailable'
  | 'incomplete'
  | 'aborted'
  | 'not_called';

/**
 * A failed call. The provider's own words may quote the request, so they are not in the message nor in a
 * property that the logger would write (support/http/log-safety.ts, NFR-18): only providerMessage() gives
 * them, for a command that shows them to the owner.
 */
export class LlmError extends Error {
  override readonly name = 'LlmError';
  readonly #providerMessage: string | null;

  constructor(
    readonly kind: LlmErrorKind,
    readonly status: number | null = null,
    readonly code: string | null = null,
    providerMessage: string | null = null,
  ) {
    super(`The language model service failed: ${kind}`);
    this.#providerMessage = providerMessage;
  }

  providerMessage(): string | null {
    return this.#providerMessage;
  }
}
