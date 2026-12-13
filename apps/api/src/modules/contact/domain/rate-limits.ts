/**
 * NFR-08: the reveal's rate limit, a fixed window (docs/decisions.md). The SRS sets no number; the
 * daily limit of FR-CNT-02 is another rule, set by the Platform Admin.
 */
export const REVEAL_RATE_LIMIT = { limit: 20, windowSeconds: 15 * 60 } as const;
