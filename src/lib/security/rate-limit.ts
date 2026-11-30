import crypto from "node:crypto";

export interface RateLimitTierConfig {
  limit: number;
  windowMs: number;
}

export const RATE_LIMIT_TIERS = {
  PUBLIC_ANON_SUBMIT: { limit: 5, windowMs: 15 * 60 * 1000 },
  ANON_AUTH_ATTEMPT: { limit: 10, windowMs: 15 * 60 * 1000 },
  CHAT_MESSAGE: { limit: 30, windowMs: 60 * 1000 },
  FILE_UPLOAD: { limit: 10, windowMs: 15 * 60 * 1000 },
  ADMIN_EXPORT: { limit: 20, windowMs: 60 * 1000 },
} as const satisfies Record<string, RateLimitTierConfig>;

export type RateLimitTier = keyof typeof RATE_LIMIT_TIERS;

export interface RateLimitCheckResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: number;
}

export interface RateLimiter {
  consume(
    key: string,
    tier: RateLimitTier,
    nowMs?: number,
  ): Promise<RateLimitCheckResult>;
}

interface BucketEntry {
  count: number;
  resetAt: number;
}

/**
 * In-memory fixed-window rate limiter suitable for single-instance/dev & unit tests.
 */
export class InMemoryRateLimiter implements RateLimiter {
  private readonly buckets = new Map<string, BucketEntry>();
  private ops = 0;

  async consume(
    key: string,
    tier: RateLimitTier,
    nowMs: number = Date.now(),
  ): Promise<RateLimitCheckResult> {
    const config = RATE_LIMIT_TIERS[tier];
    const bucketKey = `${tier}:${key}`;
    this.ops += 1;

    if (this.ops % 250 === 0) {
      this.cleanupExpired(nowMs);
    }

    const existing = this.buckets.get(bucketKey);
    if (!existing || existing.resetAt <= nowMs) {
      const resetAt = nowMs + config.windowMs;
      this.buckets.set(bucketKey, { count: 1, resetAt });
      return {
        allowed: true,
        limit: config.limit,
        remaining: Math.max(config.limit - 1, 0),
        resetAt,
      };
    }

    if (existing.count >= config.limit) {
      return {
        allowed: false,
        limit: config.limit,
        remaining: 0,
        resetAt: existing.resetAt,
      };
    }

    existing.count += 1;
    return {
      allowed: true,
      limit: config.limit,
      remaining: Math.max(config.limit - existing.count, 0),
      resetAt: existing.resetAt,
    };
  }

  private cleanupExpired(nowMs: number): void {
    for (const [k, v] of this.buckets.entries()) {
      if (v.resetAt <= nowMs) {
        this.buckets.delete(k);
      }
    }
  }
}

/**
 * Distributed rate limiter backed by Upstash Redis REST pipeline.
 */
export class UpstashRateLimiter implements RateLimiter {
  constructor(
    private readonly restUrl: string,
    private readonly restToken: string,
  ) {}

  async consume(
    key: string,
    tier: RateLimitTier,
    nowMs: number = Date.now(),
  ): Promise<RateLimitCheckResult> {
    const config = RATE_LIMIT_TIERS[tier];
    const windowBucket = Math.floor(nowMs / config.windowMs);
    const redisKey = `rl:${tier}:${key}:${windowBucket}`;
    const resetAt = (windowBucket + 1) * config.windowMs;

    const response = await fetch(`${this.restUrl}/pipeline`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.restToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify([
        ["INCR", redisKey],
        ["PEXPIRE", redisKey, config.windowMs, "NX"],
      ]),
    });

    if (!response.ok) {
      throw new Error(`Upstash rate limit error: HTTP ${response.status}`);
    }

    const results = (await response.json()) as Array<{ result?: number }>;
    const count = Number(results[0]?.result ?? 1);
    const allowed = count <= config.limit;

    return {
      allowed,
      limit: config.limit,
      remaining: allowed ? Math.max(config.limit - count, 0) : 0,
      resetAt,
    };
  }
}

let defaultRateLimiter: RateLimiter | null = null;

export function getRateLimiter(): RateLimiter {
  if (defaultRateLimiter) {
    return defaultRateLimiter;
  }

  const upstashUrl = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const upstashToken = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();

  if (upstashUrl && upstashToken) {
    defaultRateLimiter = new UpstashRateLimiter(upstashUrl, upstashToken);
  } else {
    defaultRateLimiter = new InMemoryRateLimiter();
  }

  return defaultRateLimiter;
}

/**
 * Hashes a rate-limit identifier with a server salt so raw IPs/keys are never stored.
 */
export function hashRateLimitKey(raw: string, salt: string): string {
  return crypto.createHmac("sha256", salt).update(raw, "utf8").digest("hex");
}
