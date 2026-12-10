import { describe, expect, it } from "vitest";

import { hardenAuthCookieOptions } from "@/lib/supabase/cookie-options";

describe("hardenAuthCookieOptions", () => {
  it("forces secure and httpOnly in production", () => {
    const prev = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    try {
      const options = hardenAuthCookieOptions({ sameSite: "lax" });
      expect(options.secure).toBe(true);
      expect(options.httpOnly).toBe(true);
      expect(options.path).toBe("/");
      expect(options.sameSite).toBe("lax");
    } finally {
      process.env.NODE_ENV = prev;
    }
  });

  it("does not force secure outside production", () => {
    const prev = process.env.NODE_ENV;
    process.env.NODE_ENV = "development";
    try {
      const options = hardenAuthCookieOptions({});
      expect(options.secure).toBe(false);
      expect(options.httpOnly).toBe(true);
    } finally {
      process.env.NODE_ENV = prev;
    }
  });
});
