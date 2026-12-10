import { describe, expect, it } from "vitest";

import {
  AI_CREDIT_FALLBACK_MODEL_SLUG,
  customerEurFromListUsd,
  estimateCustomerCostMicrocents,
  listGatewayPoolSlugs,
  marginPercentForModel,
  resolveCustomerTokenRates,
  resolveMarginPreset,
} from "@/lib/ai/ai-credit-tariff";
import { getPilotModelTokenRates } from "@/lib/ai/pilot-model-pricing";
import { PLATFORM_AI_BILLING_DEFAULTS } from "@/lib/billing/platform-ai-billing-settings";

const settings = PLATFORM_AI_BILLING_DEFAULTS;

describe("gateway pool pricing coverage (CI assertion)", () => {
  it("every language-pool slug has a rates entry so a pool change can never become free", () => {
    const missing = listGatewayPoolSlugs()
      .filter((entry) => getPilotModelTokenRates(entry.slug) == null)
      .map((entry) => entry.slug);
    expect(missing).toEqual([]);
  });

  it("the fallback tariff model has rates", () => {
    expect(getPilotModelTokenRates(AI_CREDIT_FALLBACK_MODEL_SLUG)).not.toBeNull();
  });
});

describe("marginPercentForModel", () => {
  it("uses the tier margin unless that tier has a line override", () => {
    expect(marginPercentForModel(settings, "balanced", "anthropic/claude-haiku-4.5")).toBe(
      settings.tierMargins.balanced,
    );
    const withOverride = {
      ...settings,
      modelMarginOverrides: {
        best: { "anthropic/claude-fable-5": 12 },
      },
    };
    expect(
      marginPercentForModel(withOverride, "best", "anthropic/claude-fable-5"),
    ).toBe(12);
    expect(
      marginPercentForModel(withOverride, "balanced", "anthropic/claude-fable-5"),
    ).toBe(settings.tierMargins.balanced);
  });
});

describe("resolveMarginPreset", () => {
  it("prefers the call preset over pool membership", () => {
    expect(
      resolveMarginPreset("anthropic/claude-haiku-4.5", { qualityPreset: "best" }),
    ).toBe("best");
  });

  it("uses the only tier a model belongs to", () => {
    expect(resolveMarginPreset("deepseek/deepseek-v4.1-flash")).toBe("cheapest");
  });

  it("falls back to balanced for unknown models", () => {
    expect(resolveMarginPreset("acme/unknown-model", { usedFallback: true })).toBe(
      "balanced",
    );
  });
});

describe("estimateCustomerCostMicrocents", () => {
  it("bills micro-cent amounts with no per-call cent floor", () => {
    const result = estimateCustomerCostMicrocents({
      modelId: "alibaba/qwen3.7-flash",
      inputTokens: 500,
      outputTokens: 5,
      settings,
      qualityPreset: "cheapest",
    });
    expect(result.usedFallback).toBe(false);
    expect(result.microcents).toBeGreaterThan(0);
    expect(result.microcents).toBeLessThan(10_000);
  });

  it("uses the conservative fallback tariff for unknown models", () => {
    const unknown = estimateCustomerCostMicrocents({
      modelId: "acme/unknown-model",
      inputTokens: 1000,
      outputTokens: 1000,
      settings,
    });
    const fallback = estimateCustomerCostMicrocents({
      modelId: AI_CREDIT_FALLBACK_MODEL_SLUG,
      inputTokens: 1000,
      outputTokens: 1000,
      settings,
      qualityPreset: "balanced",
    });
    expect(unknown.usedFallback).toBe(true);
    expect(unknown.microcents).toBe(fallback.microcents);
    expect(unknown.microcents).toBeGreaterThan(0);
  });

  it("applies FX and the tier margin on top of provider list cost", () => {
    const rates = getPilotModelTokenRates("openai/gpt-5.6-terra");
    expect(rates).not.toBeNull();
    const result = estimateCustomerCostMicrocents({
      modelId: "openai/gpt-5.6-terra",
      inputTokens: 1_000_000,
      outputTokens: 0,
      settings,
      qualityPreset: "best",
    });
    const expectedEur = customerEurFromListUsd(
      rates!.inputUsdPerMillion,
      settings.usdToEurRate,
      settings.tierMargins.best,
    );
    expect(result.microcents).toBe(Math.ceil(expectedEur * 1_000_000));
    expect(result.marginFraction).toBeCloseTo(settings.tierMargins.best / 100);
  });

  it("bills a line override only inside its tier", () => {
    const overridden = {
      ...settings,
      modelMarginOverrides: {
        best: { "openai/gpt-5.6-terra": 10 },
      },
    };
    const best = estimateCustomerCostMicrocents({
      modelId: "openai/gpt-5.6-terra",
      inputTokens: 1_000_000,
      outputTokens: 0,
      settings: overridden,
      qualityPreset: "best",
    });
    const balanced = estimateCustomerCostMicrocents({
      modelId: "openai/gpt-5.6-terra",
      inputTokens: 1_000_000,
      outputTokens: 0,
      settings: overridden,
      qualityPreset: "balanced",
    });
    expect(best.marginFraction).toBeCloseTo(0.1);
    expect(balanced.marginFraction).toBeCloseTo(settings.tierMargins.balanced / 100);
    expect(best.microcents).not.toBe(balanced.microcents);
  });
});

describe("resolveCustomerTokenRates", () => {
  it("resolves known slugs directly", () => {
    expect(resolveCustomerTokenRates("anthropic/claude-opus-5").usedFallback).toBe(
      false,
    );
  });
});
