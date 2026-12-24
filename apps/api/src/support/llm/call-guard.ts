import type { Redis } from 'ioredis';
import { LlmError, type LlmProvider, type LlmReply, type LlmRequest } from './llm-provider.js';

/** After this many failed calls in a row a model is left alone for a while. */
const FAILURES = 3;
const PAUSE_MS = 60_000;
const DAY_SECONDS = 48 * 60 * 60;

/** Counts the calls of one day of the provider for the whole platform (C19 of docs/plans/ai-assistant.md). */
export class DailyCalls {
  constructor(
    private readonly redis: Redis,
    private readonly limit: number,
    /** The provider's day, not Syria's: its quota starts anew at its own midnight. */
    private readonly day: () => string,
  ) {}

  /** True when one more call may be made; it is then counted. */
  async take(): Promise<boolean> {
    const key = `assistant:calls:${this.day()}`;
    const [[, count]] = (await this.redis.multi().incr(key).expire(key, DAY_SECONDS).exec()) as [
      [Error | null, number],
      unknown,
    ];
    return count <= this.limit;
  }
}

/**
 * One model behind the day's limit and a circuit breaker. A call that is not made fails with "not_called",
 * so the fallback model is asked at once.
 */
export class GuardedProvider implements LlmProvider {
  readonly model: string;
  private failures = 0;
  private pausedUntil = 0;

  constructor(
    private readonly provider: LlmProvider,
    private readonly calls: DailyCalls,
    private readonly now: () => number = Date.now,
  ) {
    this.model = provider.model;
  }

  async complete(request: LlmRequest): Promise<LlmReply> {
    if (this.now() < this.pausedUntil) throw new LlmError('not_called', null, 'paused');
    let allowed: boolean;
    try {
      allowed = await this.calls.take();
    } catch {
      // Without the counter nobody knows what is left of the quota.
      throw new LlmError('not_called', null, 'counter_unavailable');
    }
    if (!allowed) throw new LlmError('not_called', null, 'daily_limit');

    try {
      const reply = await this.provider.complete(request);
      this.failures = 0;
      return reply;
    } catch (error) {
      // Given up by us: it says nothing about the model.
      if (error instanceof LlmError && error.kind === 'aborted') throw error;
      this.failures += 1;
      if (this.failures >= FAILURES) {
        this.failures = 0;
        this.pausedUntil = this.now() + PAUSE_MS;
      }
      throw error;
    }
  }
}
