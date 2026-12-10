import {
  getPilotModelTokenRates,
  type PilotModelTokenRates,
} from "@/lib/ai/pilot-model-pricing";
import {
  AI_QUALITY_PRESETS,
  getPresetModelSlug,
  isAiQualityPreset,
  PILOT_TASK_TIERS,
  PRESET_LANGUAGE_POOLS,
  type AiQualityPreset,
  type PilotTaskTier,
} from "@/lib/ai/quality-presets";
import type { PlatformAiBillingSettings } from "@/lib/billing/platform-ai-billing-settings";

/**
 * Customer tariff — what a workspace is billed for one AI call, in
 * micro-cents of EUR (1e-4 cent = 1e-6 EUR). Separate on purpose from
 * `estimatePilotTokenCostUsd`, which returns `usd: 0` for unknown models —
 * exactly the wrong default for billing.
 *
 * customer = provider list USD × usd→eur × (1 + margin)
 *
 * Margin is the quality tier's percent, or that tier's per-model override.
 */

/** Micro-cents per EUR: 100 cents × 10,000 micro-cents. */
export const MICROCENTS_PER_EUR = 1_000_000;

/**
 * Unknown model id → conservative fallback: the Balanced/standard primary
 * slug's rates. Never free.
 */
export const AI_CREDIT_FALLBACK_MODEL_SLUG = getPresetModelSlug(
  "balanced",
  "standard",
);

export function resolveCustomerTokenRates(modelId: string): {
  rates: PilotModelTokenRates;
  usedFallback: boolean;
} {
  const direct = getPilotModelTokenRates(modelId.trim());
  if (direct) {
    return { rates: direct, usedFallback: false };
  }
  const fallback = getPilotModelTokenRates(AI_CREDIT_FALLBACK_MODEL_SLUG);
  if (!fallback) {
    // Guarded by the CI pool assertion — should be unreachable.
    throw new Error(
      `[ai-tariff] fallback model ${AI_CREDIT_FALLBACK_MODEL_SLUG} has no rates entry`,
    );
  }
  return { rates: fallback, usedFallback: true };
}

/**
 * Margin percent for one model inside a quality tier. A stored line override
 * wins; otherwise the tier header margin applies.
 */
export function marginPercentForModel(
  settings: PlatformAiBillingSettings,
  preset: AiQualityPreset,
  slug: string,
): number {
  const override = settings.modelMarginOverrides[preset]?.[slug];
  if (typeof override === "number" && Number.isFinite(override)) return override;
  return settings.tierMargins[preset];
}

/**
 * Which tier's margin to bill. An explicit call preset wins. Otherwise a
 * model that lives in exactly one tier uses that tier. Unknown models and
 * models shared across tiers fall back to Balanced.
 */
export function resolveMarginPreset(
  modelId: string,
  options?: { qualityPreset?: string | null; usedFallback?: boolean },
): AiQualityPreset {
  if (isAiQualityPreset(options?.qualityPreset)) return options.qualityPreset;
  if (options?.usedFallback) return "balanced";
  const found = AI_QUALITY_PRESETS.filter((preset) =>
    PILOT_TASK_TIERS.some((tier) =>
      PRESET_LANGUAGE_POOLS[preset][tier].includes(modelId),
    ),
  );
  return found.length === 1 ? found[0] : "balanced";
}

/** customer EUR = list USD × FX × (1 + margin%). */
export function customerEurFromListUsd(
  listUsd: number,
  fxRate: number,
  marginPercent: number,
): number {
  return listUsd * fxRate * (1 + marginPercent / 100);
}

export type CustomerCostEstimate = {
  microcents: number;
  providerUsd: number;
  marginFraction: number;
  usedFallback: boolean;
  rates: PilotModelTokenRates;
};

export function estimateCustomerCostMicrocents(input: {
  modelId: string | null | undefined;
  inputTokens: number;
  outputTokens: number;
  settings: PlatformAiBillingSettings;
  qualityPreset?: string | null;
}): CustomerCostEstimate {
  const modelId = input.modelId?.trim() || "";
  const { rates, usedFallback } = resolveCustomerTokenRates(modelId);
  if (usedFallback && modelId) {
    console.warn("[ai-tariff] no rates for model — using fallback tariff", {
      modelId,
      fallback: AI_CREDIT_FALLBACK_MODEL_SLUG,
    });
  }

  const inputUsd =
    (Math.max(0, input.inputTokens) / 1_000_000) * rates.inputUsdPerMillion;
  const outputUsd =
    (Math.max(0, input.outputTokens) / 1_000_000) * rates.outputUsdPerMillion;
  const providerUsd = inputUsd + outputUsd;

  const preset = resolveMarginPreset(modelId, {
    qualityPreset: input.qualityPreset,
    usedFallback,
  });
  const pricedSlug = usedFallback ? AI_CREDIT_FALLBACK_MODEL_SLUG : modelId;
  const marginPercent = marginPercentForModel(input.settings, preset, pricedSlug);
  const marginFraction = marginPercent / 100;

  const eur = customerEurFromListUsd(providerUsd, input.settings.usdToEurRate, marginPercent);
  const microcents = Math.ceil(eur * MICROCENTS_PER_EUR);

  return {
    microcents: Math.max(0, microcents),
    providerUsd,
    marginFraction,
    usedFallback,
    rates,
  };
}

/** Customer EUR per 1M tokens at an explicit margin percent. */
export function customerEurPerMillion(
  rates: PilotModelTokenRates,
  fxRate: number,
  marginPercent: number,
): { inputEurPerMillion: number; outputEurPerMillion: number } {
  return {
    inputEurPerMillion: customerEurFromListUsd(
      rates.inputUsdPerMillion,
      fxRate,
      marginPercent,
    ),
    outputEurPerMillion: customerEurFromListUsd(
      rates.outputUsdPerMillion,
      fxRate,
      marginPercent,
    ),
  };
}

export type TierTariffRow = {
  slug: string;
  tasks: PilotTaskTier[];
  listInUsd: number;
  listOutUsd: number;
};

export type TierTariffTable = {
  preset: AiQualityPreset;
  rows: TierTariffRow[];
};

/** One table per quality tier. A slug is one row even if it sits in several task cells. */
export function listTierTariffTables(): TierTariffTable[] {
  return AI_QUALITY_PRESETS.map((preset) => {
    const bySlug = new Map<string, PilotTaskTier[]>();
    for (const tier of PILOT_TASK_TIERS) {
      for (const slug of PRESET_LANGUAGE_POOLS[preset][tier]) {
        const tasks = bySlug.get(slug) ?? [];
        if (!tasks.includes(tier)) tasks.push(tier);
        bySlug.set(slug, tasks);
      }
    }
    const rows: TierTariffRow[] = [];
    for (const [slug, tasks] of bySlug) {
      const rates = getPilotModelTokenRates(slug);
      if (!rates) continue;
      rows.push({
        slug,
        tasks,
        listInUsd: rates.inputUsdPerMillion,
        listOutUsd: rates.outputUsdPerMillion,
      });
    }
    return { preset, rows };
  });
}

export type GatewayPoolSlugEntry = {
  slug: string;
  /** Which presets include this slug (any tier). */
  presets: AiQualityPreset[];
  /** preset:tier cells that list the slug. */
  cells: Array<{ preset: AiQualityPreset; tier: PilotTaskTier }>;
};

/** Every unique Gateway slug across the language pools, with tier membership. */
export function listGatewayPoolSlugs(): GatewayPoolSlugEntry[] {
  const bySlug = new Map<string, GatewayPoolSlugEntry>();
  for (const preset of Object.keys(PRESET_LANGUAGE_POOLS) as AiQualityPreset[]) {
    const pool = PRESET_LANGUAGE_POOLS[preset];
    for (const tier of Object.keys(pool) as PilotTaskTier[]) {
      for (const slug of pool[tier]) {
        const entry = bySlug.get(slug) ?? { slug, presets: [], cells: [] };
        if (!entry.presets.includes(preset)) entry.presets.push(preset);
        entry.cells.push({ preset, tier });
        bySlug.set(slug, entry);
      }
    }
  }
  return [...bySlug.values()];
}
