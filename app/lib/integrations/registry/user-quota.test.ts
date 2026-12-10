import { afterEach, describe, expect, it } from "vitest";

import {
  consumeUserRegistryQuota,
  DEFAULT_REGISTRY_USER_QUOTA_PER_HOUR,
  requireUserRegistryQuota,
  resetRegistryUserQuotaForTests,
  setRegistryUserQuotaBackendForTests,
  type QuotaBackend,
  type RegistryQuotaScope,
} from "./user-quota";

class TestQuotaBackend implements QuotaBackend {
  private readonly counts = new Map<string, number>();

  async consume(scope: RegistryQuotaScope, limit: number) {
    const key = `${scope.organizationId}:${scope.userId}`;
    const count = (this.counts.get(key) ?? 0) + 1;
    this.counts.set(key, count);
    const resetAtMs = Date.now() + 3_600_000;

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

  reset(): void {
    this.counts.clear();
  }
}

const scope: RegistryQuotaScope = {
  organizationId: "org-1",
  userId: "user-1",
};

describe("registry user quota", () => {
  afterEach(async () => {
    setRegistryUserQuotaBackendForTests(null);
    await resetRegistryUserQuotaForTests();
  });

  it("allows default 10 actions per hour per user/workspace", async () => {
    const backend = new TestQuotaBackend();
    setRegistryUserQuotaBackendForTests(backend);

    for (let i = 0; i < DEFAULT_REGISTRY_USER_QUOTA_PER_HOUR; i += 1) {
      const result = await consumeUserRegistryQuota(scope);
      expect(result.allowed).toBe(true);
    }

    const blocked = await consumeUserRegistryQuota(scope);
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
  });

  it("isolates quota by workspace and user", async () => {
    const backend = new TestQuotaBackend();
    setRegistryUserQuotaBackendForTests(backend);

    await consumeUserRegistryQuota({ organizationId: "org-1", userId: "user-a" });
    await consumeUserRegistryQuota({ organizationId: "org-2", userId: "user-a" });
    await consumeUserRegistryQuota({ organizationId: "org-1", userId: "user-b" });

    const org1UserA = await consumeUserRegistryQuota({ organizationId: "org-1", userId: "user-a" });
    expect(org1UserA.allowed).toBe(true);
  });

  it("throws when requiring quota beyond the limit", async () => {
    const backend = new TestQuotaBackend();
    setRegistryUserQuotaBackendForTests(backend);
    const limit = 2;

    await requireUserRegistryQuota(scope, limit);
    await requireUserRegistryQuota(scope, limit);

    await expect(requireUserRegistryQuota(scope, limit)).rejects.toMatchObject({
      code: "USER_QUOTA_EXCEEDED",
    });
  });
});
