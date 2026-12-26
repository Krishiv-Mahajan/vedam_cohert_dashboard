export interface RateLimitSnapshot {
  limit: number | null;
  remaining: number | null;
  resetAt: string | null;
  resource: string | null;
}

/**
 * The quota GitHub reports on a response, kept so a read can be reported
 * against it rather than guessed at. A missing header reports null, never zero.
 */
export function readRateLimit(headers: Headers): RateLimitSnapshot {
  const number = (value: string | null) => {
    if (value === null) {
      return null;
    }
    const parsed = Number.parseInt(value, 10);
    return Number.isFinite(parsed) ? parsed : null;
  };

  const reset = number(headers.get("x-ratelimit-reset"));

  return {
    limit: number(headers.get("x-ratelimit-limit")),
    remaining: number(headers.get("x-ratelimit-remaining")),
    resetAt: reset === null ? null : new Date(reset * 1000).toISOString(),
    resource: headers.get("x-ratelimit-resource"),
  };
}
