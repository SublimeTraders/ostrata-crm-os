import { describe, expect, it } from "vitest";

import {
  THEME_INIT_SCRIPT,
  THEME_STORAGE_KEY,
  resolveSsrTheme,
} from "@/components/theme/theme-init-script";

describe("resolveSsrTheme", () => {
  it("uses explicit light or dark from the cookie", () => {
    expect(resolveSsrTheme("light")).toBe("light");
    expect(resolveSsrTheme("dark")).toBe("dark");
  });

  it("falls back to dark for system or missing", () => {
    expect(resolveSsrTheme("system")).toBe("dark");
    expect(resolveSsrTheme(undefined)).toBe("dark");
    expect(resolveSsrTheme("nope")).toBe("dark");
  });
});

describe("THEME_INIT_SCRIPT", () => {
  it("reads the same storage key the provider writes and mirrors it to a cookie", () => {
    expect(THEME_INIT_SCRIPT).toContain(`var k="${THEME_STORAGE_KEY}"`);
    expect(THEME_INIT_SCRIPT).toContain("localStorage.getItem(k)");
    expect(THEME_INIT_SCRIPT).toContain('setAttribute("data-theme"');
    expect(THEME_INIT_SCRIPT).toContain("document.cookie");
  });
});
