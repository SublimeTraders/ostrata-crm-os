import { describe, expect, it } from "vitest";

import { isDateLikeField } from "@/lib/workspace/schema-definition";

describe("follow-up reliability helpers", () => {
  it("isDateLikeField accepts date and datetime", () => {
    expect(isDateLikeField("date")).toBe(true);
    expect(isDateLikeField("datetime")).toBe(true);
    expect(isDateLikeField({ type: "date" })).toBe(true);
    expect(isDateLikeField({ type: "datetime" })).toBe(true);
    expect(isDateLikeField("text_short")).toBe(false);
    expect(isDateLikeField(null)).toBe(false);
  });
});
