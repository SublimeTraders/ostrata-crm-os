import { describe, expect, it } from "vitest";

import { isSameOriginFormPost } from "@/lib/auth/same-origin-form-post";

describe("isSameOriginFormPost", () => {
  it("accepts a matching Origin header", () => {
    const request = new Request("https://app.ostrata.test/auth/password-reset/verify", {
      method: "POST",
      headers: { origin: "https://app.ostrata.test" },
    });
    expect(isSameOriginFormPost(request)).toBe(true);
  });

  it("rejects a cross-site Origin", () => {
    const request = new Request("https://app.ostrata.test/auth/password-reset/verify", {
      method: "POST",
      headers: { origin: "https://evil.example" },
    });
    expect(isSameOriginFormPost(request)).toBe(false);
  });

  it("falls back to Referer when Origin is missing", () => {
    const request = new Request("https://app.ostrata.test/auth/password-reset/update", {
      method: "POST",
      headers: { referer: "https://app.ostrata.test/forgot-password" },
    });
    expect(isSameOriginFormPost(request)).toBe(true);
  });

  it("rejects a POST with no Origin or Referer", () => {
    const request = new Request("https://app.ostrata.test/auth/password-reset/update", {
      method: "POST",
    });
    expect(isSameOriginFormPost(request)).toBe(false);
  });
});
