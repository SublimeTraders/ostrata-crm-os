import { describe, expect, it } from "vitest";

import { buildAiLongTextSystemPrompt } from "@/lib/ai/ai-field-prompts";

describe("buildAiLongTextSystemPrompt", () => {
  it("instructs English output for workspace locale en", () => {
    const prompt = buildAiLongTextSystemPrompt({
      locale: "en",
      schemaName: "Contacts",
      recordName: "Ada Lovelace",
    });
    expect(prompt).toContain("Write summary and nextAction in English");
    expect(prompt).not.toContain("UNIQUEMENT en français");
  });

  it("instructs French output for workspace locale fr", () => {
    const prompt = buildAiLongTextSystemPrompt({
      locale: "fr",
      schemaName: "Contacts",
      recordName: "Ada Lovelace",
    });
    expect(prompt).toContain("UNIQUEMENT en français");
    expect(prompt).toContain("rédigées en français");
  });
});
