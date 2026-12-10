import { describe, expect, it } from "vitest";

import {
  codeDefaultForPlatformAiPromptSection,
  resolvePlatformAiPromptSection,
} from "@/lib/ai/platform-ai-prompts";
import { CHAT_SYSTEM_PROMPTS } from "@/lib/ai/prompts/chat-system-prompts";

describe("platform AI prompt sections", () => {
  it("falls back to code defaults when no override", () => {
    expect(resolvePlatformAiPromptSection("base", {})).toBe(
      codeDefaultForPlatformAiPromptSection("base"),
    );
    expect(codeDefaultForPlatformAiPromptSection("base")).toBe(
      CHAT_SYSTEM_PROMPTS.BASE,
    );
  });

  it("uses override when present", () => {
    expect(
      resolvePlatformAiPromptSection("search_rules", {
        search_rules: "CUSTOM SEARCH RULES",
      }),
    ).toBe("CUSTOM SEARCH RULES");
  });
});
