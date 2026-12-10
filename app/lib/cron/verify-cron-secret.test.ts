import { describe, expect, it } from "vitest";

import { verifyCronSecret } from "@/lib/cron/verify-cron-secret";

describe("verifyCronSecret", () => {
  it("accepts bearer authorization", () => {
    const prev = process.env.CRON_SECRET;
    process.env.CRON_SECRET = "test-secret";
    const request = new Request("https://example.com", {
      headers: { authorization: "Bearer test-secret" },
    });
    expect(verifyCronSecret(request)).toBe(true);
    process.env.CRON_SECRET = prev;
  });

  it("rejects missing secret", () => {
    const prev = process.env.CRON_SECRET;
    process.env.CRON_SECRET = "test-secret";
    const request = new Request("https://example.com");
    expect(verifyCronSecret(request)).toBe(false);
    process.env.CRON_SECRET = prev;
  });
});
