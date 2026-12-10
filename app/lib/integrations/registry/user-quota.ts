import { userQuotaExceededError } from "./errors";
import { createRegistryRedisClient, type RegistryRedisLike } from "./registry-redis-client";

/** Default per-user/per-workspace registry actions per hour. */
export const DEFAULT_REGISTRY_USER_QUOTA_PER_HOUR = 10;

const REDIS_KEY_PREFIX = "registry:quota";

export type RegistryQuotaScope = {
  organizationId: string;
  userId: string;
};

export type RegistryQuotaResult = {
  allowed: boolean;
  remaining: number;
  limit: number;
  resetAtMs: number;
};

type QuotaBackend = {
  consume(scope: RegistryQuotaScope, limit: number): Promise<RegistryQuotaResult>;
  reset?(): void;
};

type RedisLike = RegistryRedisLike;

class InMemoryQuotaBackend implements QuotaBackend {
  private readonly counts = new Map<string, { count: number; windowStartMs: number }>();

  async consume(scope: RegistryQuotaScope, limit: number): Promise<RegistryQuotaResult> {
    const windowStartMs = hourWindowStart(Date.now());
    const resetAtMs = windowStartMs + 3_600_000;
    const key = quotaKey(scope, windowStartMs);

    const current = this.counts.get(key) ?? { count: 0, windowStartMs };
    if (current.windowStartMs !== windowStartMs) {
      current.count = 0;
      current.windowStartMs = windowStartMs;
    }

    if (current.count >= limit) {
      this.counts.set(key, current);
      return { allowed: false, remaining: 0, limit, resetAtMs };
    }

    current.count += 1;
    this.counts.set(key, current);
    return {
      allowed: true,
      remaining: Math.max(0, limit - current.count),
      limit,
      resetAtMs,
    };
  }

  reset(): void {
    this.counts.clear();
  }
}

class RedisQuotaBackend implements QuotaBackend {
  constructor(private readonly redis: RedisLike) {}

  async consume(scope: RegistryQuotaScope, limit: number): Promise<RegistryQuotaResult> {
    const windowStartMs = hourWindowStart(Date.now());
    const resetAtMs = windowStartMs + 3_600_000;
    const key = quotaKey(scope, windowStartMs);

    const count = await this.redis.incr(key);
    if (count === 1) {
      await this.redis.expire(key, 7_200);
    }

    if (count > limit) {
      return { allowed: false, remaining: 0, limit, resetAtMs };
    }

    return {
      allowed: true,
      remaining: Math.max(0, limit - count),
      limit,
      resetAtMs,
    };
  }
}

function hourWindowStart(nowMs: number): number {
  return Math.floor(nowMs / 3_600_000) * 3_600_000;
}

function quotaKey(scope: RegistryQuotaScope, windowStartMs: number): string {
  return `${REDIS_KEY_PREFIX}:${scope.organizationId}:${scope.userId}:${windowStartMs}`;
}

async function createBackend(): Promise<QuotaBackend> {
  const redis = await createRegistryRedisClient();
  if (redis) {
    return new RedisQuotaBackend(redis);
  }
  return new InMemoryQuotaBackend();
}

let backendPromise: Promise<QuotaBackend> | null = null;
let backendOverride: QuotaBackend | null = null;

function getBackend(): Promise<QuotaBackend> {
  if (backendOverride) {
    return Promise.resolve(backendOverride);
  }
  if (!backendPromise) {
    backendPromise = createBackend();
  }
  return backendPromise;
}

/** Replace backend (tests). */
export function setRegistryUserQuotaBackendForTests(next: QuotaBackend | null): void {
  backendOverride = next;
  if (!next) {
    backendPromise = null;
  }
}

/** Reset in-memory quota state (tests). */
export async function resetRegistryUserQuotaForTests(): Promise<void> {
  (await getBackend()).reset?.();
}

/** Consume one registry user action; returns quota status. */
export async function consumeUserRegistryQuota(
  scope: RegistryQuotaScope,
  limit = DEFAULT_REGISTRY_USER_QUOTA_PER_HOUR,
): Promise<RegistryQuotaResult> {
  return (await getBackend()).consume(scope, limit);
}

/** Consume quota or throw `USER_QUOTA_EXCEEDED`. */
export async function requireUserRegistryQuota(
  scope: RegistryQuotaScope,
  limit = DEFAULT_REGISTRY_USER_QUOTA_PER_HOUR,
): Promise<RegistryQuotaResult> {
  const result = await consumeUserRegistryQuota(scope, limit);
  if (!result.allowed) {
    throw userQuotaExceededError();
  }
  return result;
}

export type { QuotaBackend };
