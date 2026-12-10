import { rateLimitError } from "./errors";
import { createRegistryRedisClient, type RegistryRedisLike } from "./registry-redis-client";

/** Global registry API rate: ~7 requests per second. */
export const REGISTRY_RATE_LIMIT_PER_SECOND = 7;

const REDIS_KEY_PREFIX = "registry:rate";

type RateLimiterBackend = {
  acquire(): Promise<{ allowed: boolean; retryAfterMs?: number }>;
  reset?(): void;
};

type RedisLike = RegistryRedisLike;

class InMemoryTokenBucket implements RateLimiterBackend {
  private tokens: number;
  private lastRefillMs: number;

  constructor(
    private readonly capacity: number,
    private readonly refillPerMs: number,
  ) {
    this.tokens = capacity;
    this.lastRefillMs = Date.now();
  }

  private refill(now: number): void {
    const elapsed = Math.max(0, now - this.lastRefillMs);
    if (elapsed === 0) return;
    this.tokens = Math.min(this.capacity, this.tokens + elapsed * this.refillPerMs);
    this.lastRefillMs = now;
  }

  async acquire(): Promise<{ allowed: boolean; retryAfterMs?: number }> {
    const now = Date.now();
    this.refill(now);

    if (this.tokens >= 1) {
      this.tokens -= 1;
      return { allowed: true };
    }

    const deficit = 1 - this.tokens;
    const retryAfterMs = Math.ceil(deficit / this.refillPerMs);
    return { allowed: false, retryAfterMs };
  }

  reset(): void {
    this.tokens = this.capacity;
    this.lastRefillMs = Date.now();
  }
}

class RedisSlidingWindowLimiter implements RateLimiterBackend {
  constructor(
    private readonly redis: RedisLike,
    private readonly maxPerSecond: number,
  ) {}

  async acquire(): Promise<{ allowed: boolean; retryAfterMs?: number }> {
    const windowSecond = Math.floor(Date.now() / 1000);
    const key = `${REDIS_KEY_PREFIX}:${windowSecond}`;

    const count = await this.redis.incr(key);
    if (count === 1) {
      await this.redis.expire(key, 2);
    }

    if (count <= this.maxPerSecond) {
      return { allowed: true };
    }

    const msIntoWindow = Date.now() % 1000;
    return { allowed: false, retryAfterMs: Math.max(1, 1000 - msIntoWindow) };
  }
}

async function createBackend(): Promise<RateLimiterBackend> {
  const redis = await createRegistryRedisClient();
  if (redis) {
    return new RedisSlidingWindowLimiter(redis, REGISTRY_RATE_LIMIT_PER_SECOND);
  }

  return new InMemoryTokenBucket(
    REGISTRY_RATE_LIMIT_PER_SECOND,
    REGISTRY_RATE_LIMIT_PER_SECOND / 1000,
  );
}

let backendPromise: Promise<RateLimiterBackend> | null = null;
let backendOverride: RateLimiterBackend | null = null;

function getBackend(): Promise<RateLimiterBackend> {
  if (backendOverride) {
    return Promise.resolve(backendOverride);
  }
  if (!backendPromise) {
    backendPromise = createBackend();
  }
  return backendPromise;
}

/** Replace backend (tests). */
export function setRegistryRateLimiterBackendForTests(next: RateLimiterBackend | null): void {
  backendOverride = next;
  if (!next) {
    backendPromise = null;
  }
}

/** Reset in-memory limiter state (tests). */
export async function resetRegistryRateLimiterForTests(): Promise<void> {
  const current = await getBackend();
  current.reset?.();
}

/**
 * Acquire one registry API token. Waits with short sleeps until allowed or throws
 * after `maxWaitMs` (default 5s).
 */
export async function acquireRegistryApiToken(options?: {
  maxWaitMs?: number;
}): Promise<void> {
  const maxWaitMs = options?.maxWaitMs ?? 5_000;
  const deadline = Date.now() + maxWaitMs;

  while (Date.now() < deadline) {
    const result = await (await getBackend()).acquire();
    if (result.allowed) return;

    const waitMs = Math.min(result.retryAfterMs ?? 50, deadline - Date.now());
    if (waitMs <= 0) break;
    await sleep(waitMs);
  }

  throw rateLimitError(Math.max(0, deadline - Date.now()));
}

/** Non-blocking token check. */
export async function tryAcquireRegistryApiToken(): Promise<boolean> {
  const result = await (await getBackend()).acquire();
  return result.allowed;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export type { RateLimiterBackend };
