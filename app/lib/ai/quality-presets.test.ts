import { describe, expect, it } from "vitest";

import { getPilotModelTokenRates } from "@/lib/ai/pilot-model-pricing";
import {
  AI_QUALITY_PRESETS,
  PILOT_TASK_TIERS,
  PRESET_LANGUAGE_POOLS,
} from "@/lib/ai/quality-presets";

describe("PRESET_LANGUAGE_POOLS", () => {
  const allSlugs = AI_QUALITY_PRESETS.flatMap((preset) =>
    PILOT_TASK_TIERS.flatMap((tier) => [...PRESET_LANGUAGE_POOLS[preset][tier]]),
  );

  it("has a list price for every Gateway pool slug", () => {
    const missing = [...new Set(allSlugs)].filter(
      (slug) => getPilotModelTokenRates(slug) == null,
    );
    expect(missing).toEqual([]);
  });

  it("includes current Gateway volume-leader slugs", () => {
    const unique = new Set(allSlugs);
    expect(
      [
        "deepseek/deepseek-v4.1-flash",
        "zai/glm-5.3-flash",
        "openai/gpt-5.6-luna",
        "deepseek/deepseek-v4-flash-0731",
        "stepfun/step-3.7-flash",
        "meta/muse-spark-1.3-contributor",
        "anthropic/claude-sonnet-5",
        "moonshotai/kimi-k3",
        "anthropic/claude-opus-4.8",
      ].filter((slug) => !unique.has(slug)),
    ).toEqual([]);
  });
});
