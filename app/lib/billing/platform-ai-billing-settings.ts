import {
  AI_QUALITY_PRESETS,
  type AiQualityPreset,
} from "@/lib/ai/quality-presets";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

/**
 * Platform AI billing knobs — singleton row in `platform_ai_billing_settings`.
 *
 * Deliberately NOT on `platform_settings`: that table has a public-read RLS
 * policy and these values are the markup structure. The table has no RLS
 * policies at all, so it is service-role only.
 *
 * Customer price = list USD × USD→EUR × (1 + margin). The margin is the
 * quality tier's percent, unless that tier has a per-model override.
 */
export type AiModelMarginOverrides = Partial<
  Record<AiQualityPreset, Record<string, number>>
>;

export type PlatformAiBillingSettings = {
  /** "Workspaces get €X each month" — the monthly allowance, in cents. */
  monthlyAllowanceCents: number;
  /** Markup percent for every model in the tier, before line overrides. */
  tierMargins: Record<AiQualityPreset, number>;
  /** Manual margin percents keyed by quality tier, then Gateway slug. */
  modelMarginOverrides: AiModelMarginOverrides;
  usdToEurRate: number;
  usdToEurRateUpdatedAt: string | null;
};

export const PLATFORM_AI_BILLING_DEFAULTS: PlatformAiBillingSettings = {
  /** PRO included AI credit per month (€5). */
  monthlyAllowanceCents: 500,
  tierMargins: {
    cheapest: 30,
    balanced: 30,
    best: 30,
  },
  modelMarginOverrides: {},
  usdToEurRate: 0.92,
  usdToEurRateUpdatedAt: null,
};

/** Warn in admin UI when the manual FX rate is older than this. */
export const FX_RATE_STALE_AFTER_DAYS = 30;

const SETTINGS_ROW_ID = 1;
const CACHE_TTL_MS = 60_000;

let cache: { value: PlatformAiBillingSettings; at: number } | null = null;

function toNumber(value: unknown, fallback: number): number {
  const n = typeof value === "string" ? Number(value) : value;
  return typeof n === "number" && Number.isFinite(n) ? n : fallback;
}

export function parseModelMarginOverrides(value: unknown): AiModelMarginOverrides {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const source = value as Record<string, unknown>;
  const overrides: AiModelMarginOverrides = {};
  for (const preset of AI_QUALITY_PRESETS) {
    const bucket = source[preset];
    if (!bucket || typeof bucket !== "object" || Array.isArray(bucket)) continue;
    const lines: Record<string, number> = {};
    for (const [slug, raw] of Object.entries(bucket)) {
      const margin = toNumber(raw, Number.NaN);
      if (!Number.isFinite(margin)) continue;
      lines[slug] = margin;
    }
    if (Object.keys(lines).length > 0) overrides[preset] = lines;
  }
  return overrides;
}

export function invalidatePlatformAiBillingSettingsCache(): void {
  cache = null;
}

/**
 * Load the billing settings (per-instance 60s cache — metering reads this on
 * every AI call). Missing row / read error → safe defaults, logged.
 */
export async function getPlatformAiBillingSettings(options?: {
  bypassCache?: boolean;
}): Promise<PlatformAiBillingSettings> {
  if (!options?.bypassCache && cache && Date.now() - cache.at < CACHE_TTL_MS) {
    return cache.value;
  }

  try {
    const service = createServiceRoleClient();
    const { data, error } = await service
      .from("platform_ai_billing_settings")
      .select(
        "monthly_allowance_cents, margin_cheapest_percent, margin_balanced_percent, margin_best_percent, model_margin_overrides, usd_to_eur_rate, usd_to_eur_rate_updated_at",
      )
      .eq("id", SETTINGS_ROW_ID)
      .maybeSingle();

    if (error || !data) {
      if (error) console.error("[ai-billing-settings] read", error);
      return PLATFORM_AI_BILLING_DEFAULTS;
    }

    const value: PlatformAiBillingSettings = {
      monthlyAllowanceCents: toNumber(
        data.monthly_allowance_cents,
        PLATFORM_AI_BILLING_DEFAULTS.monthlyAllowanceCents,
      ),
      tierMargins: {
        cheapest: toNumber(
          data.margin_cheapest_percent,
          PLATFORM_AI_BILLING_DEFAULTS.tierMargins.cheapest,
        ),
        balanced: toNumber(
          data.margin_balanced_percent,
          PLATFORM_AI_BILLING_DEFAULTS.tierMargins.balanced,
        ),
        best: toNumber(
          data.margin_best_percent,
          PLATFORM_AI_BILLING_DEFAULTS.tierMargins.best,
        ),
      },
      modelMarginOverrides: parseModelMarginOverrides(data.model_margin_overrides),
      usdToEurRate: toNumber(
        data.usd_to_eur_rate,
        PLATFORM_AI_BILLING_DEFAULTS.usdToEurRate,
      ),
      usdToEurRateUpdatedAt:
        typeof data.usd_to_eur_rate_updated_at === "string"
          ? data.usd_to_eur_rate_updated_at
          : null,
    };

    cache = { value, at: Date.now() };
    return value;
  } catch (err) {
    console.error("[ai-billing-settings] read", err);
    return PLATFORM_AI_BILLING_DEFAULTS;
  }
}

/** Whether the FX rate is stale enough to warrant an admin warning. */
export function isFxRateStale(settings: PlatformAiBillingSettings): boolean {
  if (!settings.usdToEurRateUpdatedAt) return true;
  const updated = new Date(settings.usdToEurRateUpdatedAt).getTime();
  if (!Number.isFinite(updated)) return true;
  return Date.now() - updated > FX_RATE_STALE_AFTER_DAYS * 24 * 60 * 60 * 1000;
}
