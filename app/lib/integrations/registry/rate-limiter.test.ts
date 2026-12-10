import { afterEach, describe, expect, it } from "vitest";

import {
  acquireRegistryApiToken,
  REGISTRY_RATE_LIMIT_PER_SECOND,
  resetRegistryRateLimiterForTests,
  setRegistryRateLimiterBackendForTests,
  tryAcquireRegistryApiToken,
  type RateLimiterBackend,
} from "./rate-limiter";

class TestRateLimiter implements RateLimiterBackend {
  private count = 0;

  constructor(private readonly maxPerWindow: number) {}

  async acquire(): Promise<{ allowed: boolean; retryAfterMs?: number }> {
    this.count += 1;
    if (this.count <= this.maxPerWindow) {
      return { allowed: true };
    }
    return { allowed: false, retryAfterMs: 100 };
  }

  reset(): void {
    this.count = 0;
  }
}

describe("registry rate limiter", () => {
  afterEach(async () => {
    setRegistryRateLimiterBackendForTests(null);
    await resetRegistryRateLimiterForTests();
  });

  it("allows up to 7 requests per second in memory", async () => {
    const backend = new TestRateLimiter(REGISTRY_RATE_LIMIT_PER_SECOND);
    setRegistryRateLimiterBackendForTests(backend);

    for (let i = 0; i < REGISTRY_RATE_LIMIT_PER_SECOND; i += 1) {
      await expect(acquireRegistryApiToken({ maxWaitMs: 100 })).resolves.toBeUndefined();
    }

    await expect(acquireRegistryApiToken({ maxWaitMs: 50 })).rejects.toMatchObject({
      code: "RATE_LIMIT",
    });
  });

  it("tryAcquire returns false when bucket is empty", async () => {
    const backend = new TestRateLimiter(1);
    setRegistryRateLimiterBackendForTests(backend);

    await expect(tryAcquireRegistryApiToken()).resolves.toBe(true);
    await expect(tryAcquireRegistryApiToken()).resolves.toBe(false);
  });
});
