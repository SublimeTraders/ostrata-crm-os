import { describe, expect, it } from "vitest";

import {
  formatFieldDateForDisplay,
  formatFieldDateTimeForDisplay,
} from "@/lib/format/field-datetime";

describe("formatFieldDateForDisplay", () => {
  it("formats a date-only value without a time", () => {
    const result = formatFieldDateForDisplay("2026-09-14", "en");
    expect(result).toMatch(/14/);
    expect(result).toMatch(/2026/);
    expect(result).not.toMatch(/T/);
    expect(result).not.toMatch(/\d{2}:\d{2}/);
  });

  it("returns empty for a blank value", () => {
    expect(formatFieldDateForDisplay("  ")).toBe("");
  });
});

describe("formatFieldDateTimeForDisplay", () => {
  it("formats datetime-local without the ISO T separator", () => {
    const result = formatFieldDateTimeForDisplay("2026-09-14T17:21", "fr");
    expect(result).not.toMatch(/T\d{2}:\d{2}/);
    expect(result).toMatch(/17:21/);
    expect(result).toMatch(/2026/);
    expect(result).toMatch(/14/);
  });

  it("formats datetime-local values that include seconds", () => {
    const result = formatFieldDateTimeForDisplay("2026-09-14T17:21:00", "en");
    expect(result).not.toMatch(/T17:21/);
    expect(result).toMatch(/17:21/);
  });

  it("omits time when the stored value is date-only", () => {
    const result = formatFieldDateTimeForDisplay("2026-09-14", "en");
    expect(result).not.toMatch(/\d{2}:\d{2}/);
  });

  it("returns the raw string when it cannot be parsed", () => {
    expect(formatFieldDateTimeForDisplay("not-a-date")).toBe("not-a-date");
  });
});
