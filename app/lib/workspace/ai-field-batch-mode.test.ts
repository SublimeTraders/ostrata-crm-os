import { describe, expect, it } from "vitest";

import {
  aiFieldStatusKey,
  recordMatchesAiBatchMode,
} from "@/lib/workspace/ai-field";

const fields = [
  { apiName: "ai_insights", type: "ai_long_text" },
  { apiName: "ai_score", type: "ai_score" },
];

describe("recordMatchesAiBatchMode", () => {
  it("matches missing mode when insights are empty", () => {
    expect(
      recordMatchesAiBatchMode(
        fields,
        { [aiFieldStatusKey("ai_insights")]: "error" },
        "missing",
      ),
    ).toBe(true);
  });

  it("skips ready records in missing mode", () => {
    expect(
      recordMatchesAiBatchMode(
        fields,
        {
          ai_insights__summary: "Summary",
          ai_insights__next_action: "Follow up",
          [aiFieldStatusKey("ai_insights")]: "ready",
          ai_score: "80",
          [aiFieldStatusKey("ai_score")]: "ready",
        },
        "missing",
      ),
    ).toBe(false);
  });

  it("matches ready records in all mode", () => {
    expect(
      recordMatchesAiBatchMode(
        fields,
        {
          ai_insights__summary: "Summary",
          ai_insights__next_action: "Follow up",
          [aiFieldStatusKey("ai_insights")]: "ready",
          ai_score: "80",
          [aiFieldStatusKey("ai_score")]: "ready",
        },
        "all",
      ),
    ).toBe(true);
  });

  it("never matches while generating", () => {
    expect(
      recordMatchesAiBatchMode(
        fields,
        { [aiFieldStatusKey("ai_score")]: "generating" },
        "all",
      ),
    ).toBe(false);
  });
});
