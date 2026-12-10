import { describe, expect, it } from "vitest";

import {
  normalizeEmailForMatch,
  normalizeNameForMatch,
  normalizePhoneForMatch,
} from "@/lib/import/normalize-match";

describe("normalize-match", () => {
  it("normalizes phone digits for matching", () => {
    expect(normalizePhoneForMatch("+1 (415) 555-0100")).toBe("4155550100");
    expect(normalizePhoneForMatch("555-0100")).toBe("5550100");
  });

  it("normalizes names and emails", () => {
    expect(normalizeNameForMatch("  Acme   Corp ")).toBe("acme corp");
    expect(normalizeEmailForMatch(" Ada@Example.COM ")).toBe("ada@example.com");
  });
});
