import { describe, expect, it } from "vitest";

import {
  aiFieldNextActionKey,
  aiFieldStatusKey,
  aiFieldSummaryKey,
  buildAiFieldGeneratingPatch,
  buildAiLongTextReadyPatch,
  buildAiScoreReadyPatch,
  clampAiScore,
  parseAiLongTextValue,
  parseAiScoreValue,
  recordHasGeneratingAiFields,
  stripAiFieldValuesFromSave,
} from "@/lib/workspace/ai-field";

describe("ai-field storage helpers", () => {
  it("builds long text ready patch with meta keys", () => {
    const patch = buildAiLongTextReadyPatch({
      apiName: "ai_insights",
      summary: "Summary text",
      nextAction: "Call the contact",
      generatedAt: "2026-06-12T10:00:00.000Z",
    });

    expect(patch[aiFieldSummaryKey("ai_insights")]).toBe("Summary text");
    expect(patch[aiFieldNextActionKey("ai_insights")]).toBe("Call the contact");
    expect(patch[aiFieldStatusKey("ai_insights")]).toBe("ready");
  });

  it("parses score values and clamps range", () => {
    expect(clampAiScore(120)).toBe(100);
    expect(clampAiScore(-5)).toBe(0);

    const parsed = parseAiScoreValue("ai_score", {
      ai_score: "72",
      [aiFieldStatusKey("ai_score")]: "ready",
    });
    expect(parsed.score).toBe(72);
    expect(parsed.status).toBe("ready");
  });

  it("detects generating status across fields", () => {
    expect(
      recordHasGeneratingAiFields(
        [{ apiName: "ai_score", type: "ai_score" }],
        { [aiFieldStatusKey("ai_score")]: "generating" },
      ),
    ).toBe(true);
  });

  it("strips AI field values from save payloads", () => {
    const stripped = stripAiFieldValuesFromSave(
      {
        name: "Acme",
        ai_score: "80",
        [aiFieldStatusKey("ai_score")]: "ready",
        [aiFieldSummaryKey("ai_insights")]: "hello",
        [aiFieldNextActionKey("ai_insights")]: "act",
        [aiFieldStatusKey("ai_insights")]: "ready",
      },
      [
        { apiName: "name", type: "text_short" },
        { apiName: "ai_score", type: "ai_score" },
        { apiName: "ai_insights", type: "ai_long_text" },
      ],
    );

    expect(stripped.name).toBe("Acme");
    expect(stripped.ai_score).toBeUndefined();
    expect(stripped[aiFieldSummaryKey("ai_insights")]).toBeUndefined();
  });

  it("parses long text sections", () => {
    const parsed = parseAiLongTextValue("ai_insights", {
      [aiFieldSummaryKey("ai_insights")]: "John is a contact.",
      [aiFieldNextActionKey("ai_insights")]: "Email John.",
      [aiFieldStatusKey("ai_insights")]: "ready",
    });

    expect(parsed.summary).toContain("John");
    expect(parsed.nextAction).toContain("Email");
  });

  it("marks generating patch", () => {
    const patch = buildAiFieldGeneratingPatch("ai_score", "ai_score");
    expect(patch[aiFieldStatusKey("ai_score")]).toBe("generating");
    expect(buildAiScoreReadyPatch({ apiName: "ai_score", score: 55 }).ai_score).toBe("55");
  });
});
