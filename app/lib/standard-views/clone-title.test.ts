import { describe, expect, it } from "vitest";

import {
  escapeIlikePrefix,
  nextStandardViewCloneTitle,
} from "@/lib/standard-views/clone-title";

describe("nextStandardViewCloneTitle", () => {
  it("starts at V1 when none exist", () => {
    expect(nextStandardViewCloneTitle("Contacts", [])).toBe("Contacts Clone V1");
  });

  it("increments past the highest matching version", () => {
    expect(
      nextStandardViewCloneTitle("Contacts", [
        "Contacts Clone V1",
        "Contacts Clone V3",
        "Other Clone V9",
      ]),
    ).toBe("Contacts Clone V4");
  });

  it("matches case-insensitively but keeps base casing", () => {
    expect(
      nextStandardViewCloneTitle("Contacts", ["contacts clone v2"]),
    ).toBe("Contacts Clone V3");
  });

  it("falls back when base title is blank", () => {
    expect(nextStandardViewCloneTitle("  ", [])).toBe("View Clone V1");
  });

  it("ignores titles that do not match the convention", () => {
    expect(
      nextStandardViewCloneTitle("Contacts", [
        "Contacts",
        "Contacts Clone",
        "Contacts Clone V",
        "Contacts Clone Vx",
      ]),
    ).toBe("Contacts Clone V1");
  });
});

describe("escapeIlikePrefix", () => {
  it("escapes ILIKE wildcards", () => {
    expect(escapeIlikePrefix("A_B%C")).toBe("A\\_B\\%C");
  });
});
