import { getPilotModelLabel, type PilotAiModelId } from "@/lib/ai/pilot-models";

/**
 * Reference list prices (USD per 1M tokens) for admin cost estimates.
 * Not used for billing — verify against your provider invoice.
 *
 * Sources (Apr 2026):
 * - Qwen: https://www.alibabacloud.com/help/en/model-studio/models (intl tier ≤128K)
 * - OpenAI: https://openai.com/api/pricing/
 * - Anthropic: https://docs.anthropic.com/en/docs/about-claude/models
 * - Google: https://ai.google.dev/gemini-api/docs/pricing
 */
export const PILOT_PRICING_AS_OF = "2026-06";

export type PilotModelTokenRates = {
  inputUsdPerMillion: number;
  outputUsdPerMillion: number;
  /** Short caveat shown in admin UI */
  pricingNote: string;
};

const RATES_USD_PER_MILLION: Partial<
  Record<PilotAiModelId | (string & {}), PilotModelTokenRates>
> = {
  "qwen3.6-flash": {
    inputUsdPerMillion: 0.25,
    outputUsdPerMillion: 1.5,
    pricingNote: "DashScope intl · Qwen3.6 Flash · ≤256K tier (higher tiers cost more)",
  },
  "qwen3.6-plus": {
    inputUsdPerMillion: 0.115,
    outputUsdPerMillion: 1.147,
    pricingNote: "DashScope intl · Qwen3.6 Plus · ≤128K tier",
  },
  "qwen3.7-max": {
    inputUsdPerMillion: 2.5,
    outputUsdPerMillion: 7.5,
    pricingNote: "DashScope intl · Qwen3.7 Max list price",
  },
  "gpt-4o-mini": {
    inputUsdPerMillion: 0.15,
    outputUsdPerMillion: 0.6,
    pricingNote: "OpenAI API list price",
  },
  "gpt-4o": {
    inputUsdPerMillion: 2.5,
    outputUsdPerMillion: 10,
    pricingNote: "OpenAI API list price",
  },
  "gpt-4.1": {
    inputUsdPerMillion: 2,
    outputUsdPerMillion: 8,
    pricingNote: "OpenAI API list price",
  },
  "gpt-5.2": {
    inputUsdPerMillion: 1.75,
    outputUsdPerMillion: 14,
    pricingNote: "OpenAI API list price (verify on openai.com)",
  },
  "gpt-5.6-luna": {
    inputUsdPerMillion: 1,
    outputUsdPerMillion: 6,
    pricingNote: "OpenAI GPT-5.6 Luna list (verify on openai.com)",
  },
  "gpt-5.6-terra": {
    inputUsdPerMillion: 2.5,
    outputUsdPerMillion: 15,
    pricingNote: "OpenAI GPT-5.6 Terra list (verify on openai.com)",
  },
  "gpt-5.6-sol": {
    inputUsdPerMillion: 5,
    outputUsdPerMillion: 30,
    pricingNote: "OpenAI GPT-5.6 Sol list (verify on openai.com)",
  },
  "claude-haiku-4-5": {
    inputUsdPerMillion: 0.8,
    outputUsdPerMillion: 4,
    pricingNote: "Anthropic list price",
  },
  "claude-sonnet-4-6": {
    inputUsdPerMillion: 3,
    outputUsdPerMillion: 15,
    pricingNote: "Anthropic list price",
  },
  "claude-opus-4-6": {
    inputUsdPerMillion: 15,
    outputUsdPerMillion: 75,
    pricingNote: "Anthropic list price",
  },
  "claude-opus-5": {
    inputUsdPerMillion: 5,
    outputUsdPerMillion: 25,
    pricingNote: "Anthropic Opus 5 list (verify)",
  },
  "claude-fable-5": {
    inputUsdPerMillion: 10,
    outputUsdPerMillion: 50,
    pricingNote: "Anthropic Fable 5 list (verify)",
  },
  "gemini-2.5-flash": {
    inputUsdPerMillion: 0.15,
    outputUsdPerMillion: 0.6,
    pricingNote: "Google Gemini API · standard tier",
  },
  "gemini-2.5-pro": {
    inputUsdPerMillion: 1.25,
    outputUsdPerMillion: 10,
    pricingNote: "Google Gemini API · standard tier",
  },
  "gemini-3-flash-preview": {
    inputUsdPerMillion: 0.15,
    outputUsdPerMillion: 0.6,
    pricingNote: "Google Gemini API · preview pricing may change",
  },
  "gemini-3.1-pro-preview": {
    inputUsdPerMillion: 1.25,
    outputUsdPerMillion: 10,
    pricingNote: "Google Gemini API · preview pricing may change",
  },

  // --- Vercel AI Gateway pool models (slugs stored verbatim in usage rows).
  // Every model referenced in quality-presets pools MUST have a rate here so
  // usage rows always carry a list-cost estimate (future credit metering).
  "google/gemini-3.5-flash-lite": {
    inputUsdPerMillion: 0.1,
    outputUsdPerMillion: 0.4,
    pricingNote: "Gateway list · Gemini 3.5 Flash-Lite (verify)",
  },
  "google/gemini-3.5-flash": {
    inputUsdPerMillion: 0.3,
    outputUsdPerMillion: 2.5,
    pricingNote: "Gateway list · Gemini 3.5 Flash (verify)",
  },
  "google/gemini-3.6-flash": {
    inputUsdPerMillion: 0.35,
    outputUsdPerMillion: 3,
    pricingNote: "Gateway list · Gemini 3.6 Flash (verify)",
  },
  "google/gemini-3.1-pro-preview": {
    inputUsdPerMillion: 1.25,
    outputUsdPerMillion: 10,
    pricingNote: "Gateway list · Gemini 3.1 Pro preview (verify)",
  },
  "openai/gpt-5-nano": {
    inputUsdPerMillion: 0.05,
    outputUsdPerMillion: 0.4,
    pricingNote: "Gateway list · GPT-5 Nano (verify)",
  },
  "openai/gpt-4.1-nano": {
    inputUsdPerMillion: 0.1,
    outputUsdPerMillion: 0.4,
    pricingNote: "Gateway list · GPT-4.1 Nano (2026-12-02)",
  },
  "openai/gpt-4.1-mini": {
    inputUsdPerMillion: 0.4,
    outputUsdPerMillion: 1.6,
    pricingNote: "Gateway list · GPT-4.1 Mini (verify)",
  },
  "openai/gpt-5.4-mini": {
    inputUsdPerMillion: 0.25,
    outputUsdPerMillion: 2,
    pricingNote: "Gateway list · GPT-5.4 Mini (verify)",
  },
  "openai/gpt-5.4": {
    inputUsdPerMillion: 1.75,
    outputUsdPerMillion: 14,
    pricingNote: "Gateway list · GPT-5.4 (verify)",
  },
  "openai/gpt-5.6-luna": {
    inputUsdPerMillion: 1,
    outputUsdPerMillion: 6,
    pricingNote: "Gateway list · GPT-5.6 Luna (verify)",
  },
  "openai/gpt-5.6-terra": {
    inputUsdPerMillion: 2.5,
    outputUsdPerMillion: 15,
    pricingNote: "Gateway list · GPT-5.6 Terra (verify)",
  },
  "openai/gpt-5.6-sol": {
    inputUsdPerMillion: 5,
    outputUsdPerMillion: 30,
    pricingNote: "Gateway list · GPT-5.6 Sol (verify)",
  },
  "anthropic/claude-haiku-4.5": {
    inputUsdPerMillion: 1,
    outputUsdPerMillion: 5,
    pricingNote: "Gateway list · Claude Haiku 4.5 (verify)",
  },
  "anthropic/claude-sonnet-4.6": {
    inputUsdPerMillion: 3,
    outputUsdPerMillion: 15,
    pricingNote: "Gateway list · Claude Sonnet 4.6 (verify)",
  },
  "anthropic/claude-opus-5": {
    inputUsdPerMillion: 5,
    outputUsdPerMillion: 25,
    pricingNote: "Gateway list · Claude Opus 5 (verify)",
  },
  "anthropic/claude-fable-5": {
    inputUsdPerMillion: 10,
    outputUsdPerMillion: 50,
    pricingNote: "Gateway list · Claude Fable 5 (verify)",
  },
  "deepseek/deepseek-v4-flash": {
    inputUsdPerMillion: 0.13,
    outputUsdPerMillion: 0.26,
    pricingNote: "Gateway list · DeepSeek V4 Flash (verify)",
  },
  "deepseek/deepseek-v4.1-flash": {
    inputUsdPerMillion: 0.3,
    outputUsdPerMillion: 1.2,
    pricingNote: "Gateway list · DeepSeek V4.1 Flash (2026-09-18)",
  },
  "deepseek/deepseek-v4-flash-0731": {
    inputUsdPerMillion: 0.076,
    outputUsdPerMillion: 0.153,
    pricingNote: "Gateway list · DeepSeek V4 Flash 0731 (2026-09-18)",
  },
  "zai/glm-5.3-flash": {
    inputUsdPerMillion: 0.15,
    outputUsdPerMillion: 0.5,
    pricingNote: "Gateway list · GLM 5.3 Flash (2026-09-18)",
  },
  "stepfun/step-3.7-flash": {
    inputUsdPerMillion: 0.2,
    outputUsdPerMillion: 1.15,
    pricingNote: "Gateway list · Step 3.7 Flash (2026-09-18)",
  },
  "meta/muse-spark-1.3-contributor": {
    inputUsdPerMillion: 0.1,
    outputUsdPerMillion: 0.2,
    pricingNote: "Gateway list · Muse Spark 1.3 Contributor (2026-09-18)",
  },
  "moonshotai/kimi-k3": {
    inputUsdPerMillion: 3,
    outputUsdPerMillion: 15,
    pricingNote: "Gateway list · Kimi K3 (2026-09-18)",
  },
  "anthropic/claude-sonnet-5": {
    inputUsdPerMillion: 2,
    outputUsdPerMillion: 10,
    pricingNote: "Gateway list · Claude Sonnet 5 (2026-09-18)",
  },
  "anthropic/claude-opus-4.8": {
    inputUsdPerMillion: 5,
    outputUsdPerMillion: 25,
    pricingNote: "Gateway list · Claude Opus 4.8 (2026-09-18)",
  },
  "alibaba/qwen3.7-flash": {
    inputUsdPerMillion: 0.03,
    outputUsdPerMillion: 0.13,
    pricingNote: "Gateway list · Qwen 3.7 Flash (verify)",
  },
  "alibaba/qwen3.8-flash": {
    inputUsdPerMillion: 0.15,
    outputUsdPerMillion: 0.47,
    pricingNote: "Gateway list · Qwen 3.8 Flash (verify)",
  },
};

export type PilotCostEstimate = {
  usd: number;
  rates: PilotModelTokenRates | null;
  modelId: string;
  modelLabel: string;
  disclaimer: string;
};

export function getPilotModelTokenRates(modelId: string): PilotModelTokenRates | null {
  if (modelId in RATES_USD_PER_MILLION) {
    return RATES_USD_PER_MILLION[modelId as PilotAiModelId] ?? null;
  }
  return null;
}

export function estimatePilotTokenCostUsd(input: {
  modelId: string;
  inputTokens: number;
  outputTokens: number;
}): PilotCostEstimate {
  const rates = getPilotModelTokenRates(input.modelId);
  const modelLabel = getPilotModelLabel(input.modelId);

  if (!rates) {
    return {
      usd: 0,
      rates: null,
      modelId: input.modelId,
      modelLabel,
      disclaimer: `No reference price on file for ${input.modelId}. Add rates in pilot-model-pricing.ts.`,
    };
  }

  const inputUsd =
    (Math.max(0, input.inputTokens) / 1_000_000) * rates.inputUsdPerMillion;
  const outputUsd =
    (Math.max(0, input.outputTokens) / 1_000_000) * rates.outputUsdPerMillion;

  return {
    usd: inputUsd + outputUsd,
    rates,
    modelId: input.modelId,
    modelLabel,
    disclaimer: `Estimate from list prices (${PILOT_PRICING_AS_OF}). Actual DashScope/OpenAI/Anthropic/Google invoices may differ (tiering, cache, free quota).`,
  };
}

export function formatUsdEstimate(usd: number): string {
  if (!Number.isFinite(usd) || usd <= 0) return "$0.00";
  if (usd < 0.01) return `$${usd.toFixed(4)}`;
  if (usd < 1) return `$${usd.toFixed(2)}`;
  if (usd < 100) return `$${usd.toFixed(2)}`;
  return `$${usd.toFixed(0)}`;
}

export function formatRatesPerMillion(rates: PilotModelTokenRates): string {
  return `$${rates.inputUsdPerMillion} in / $${rates.outputUsdPerMillion} out per 1M tokens`;
}
