"use server";

import { revalidatePath } from "next/cache";

import { assertPlatformAdminAction } from "@/lib/admin/require-platform-admin";
import {
  AI_QUALITY_PRESETS,
  PILOT_TASK_TIERS,
  PRESET_LANGUAGE_POOLS,
  type AiQualityPreset,
} from "@/lib/ai/quality-presets";
import {
  invalidatePlatformAiBillingSettingsCache,
  type AiModelMarginOverrides,
} from "@/lib/billing/platform-ai-billing-settings";
import {
  clampFreeSeatPoolSize,
  syncPlatformBillingPlanToStripe,
} from "@/lib/billing/platform-billing-plan";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

export type UpdatePlatformBillingPlanResult =
  | {
      ok: true;
      syncedAt: string;
      stripeProductId: string | null;
      stripePriceMonthlyId: string | null;
      stripePriceYearlyId: string | null;
    }
  | { ok: false; error: string };

export async function updatePlatformBillingPlanAction(input: {
  monthlyAmountEuros: number;
  yearlyDiscountPercent: number;
}): Promise<UpdatePlatformBillingPlanResult> {
  await assertPlatformAdminAction("pricing");

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const monthlyAmountCents = Math.round(Number(input.monthlyAmountEuros) * 100);
  const yearlyDiscountPercent = Math.round(Number(input.yearlyDiscountPercent));

  const result = await syncPlatformBillingPlanToStripe(createServiceRoleClient(), {
    monthlyAmountCents,
    yearlyDiscountPercent,
    updatedBy: user?.id ?? null,
  });

  if (!result.ok) {
    return { ok: false, error: result.error };
  }

  revalidatePath("/admin/billing");
  revalidatePath("/admin/accounts");
  revalidatePath("/pricing");
  revalidatePath("/dashboard/billing");
  return {
    ok: true,
    syncedAt: result.plan.stripePricesSyncedAt ?? new Date().toISOString(),
    stripeProductId: result.plan.stripeProductId,
    stripePriceMonthlyId: result.plan.stripePriceMonthlyId,
    stripePriceYearlyId: result.plan.stripePriceYearlyId,
  };
}

/**
 * Platform admin → AI credit billing knobs (allowance, per-tier margins, FX).
 * Bumps the FX timestamp only when the rate actually changed.
 */
export async function updatePlatformFreeSeatPoolSizeAction(input: {
  freeSeatPoolSize: number;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  await assertPlatformAdminAction("pricing");

  if (!Number.isFinite(Number(input.freeSeatPoolSize))) {
    return { ok: false, error: "Free seat count must be between 1 and 50." };
  }

  const freeSeatPoolSize = clampFreeSeatPoolSize(Number(input.freeSeatPoolSize));
  const service = createServiceRoleClient();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { error } = await service
    .from("platform_settings")
    .update({
      free_seat_pool_size: freeSeatPoolSize,
      updated_at: new Date().toISOString(),
      updated_by: user?.id ?? null,
    })
    .eq("id", 1);

  if (error) {
    console.error("[admin] save free seat pool size", error);
    return { ok: false, error: error.message };
  }

  revalidatePath("/admin/billing");
  revalidatePath("/pricing");
  revalidatePath("/onboarding/plans");
  return { ok: true };
}

export async function updatePlatformAiBillingSettingsAction(input: {
  monthlyAllowanceEuros: number;
  usdToEurRate: number;
  tierMargins: Record<AiQualityPreset, number>;
  modelMarginOverrides: AiModelMarginOverrides;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  await assertPlatformAdminAction("pricing");

  const monthlyAllowanceCents = Math.round(Number(input.monthlyAllowanceEuros) * 100);
  const usdToEurRate = Number(input.usdToEurRate);
  const tierMargins = {
    cheapest: Number(input.tierMargins.cheapest),
    balanced: Number(input.tierMargins.balanced),
    best: Number(input.tierMargins.best),
  };

  if (!Number.isFinite(monthlyAllowanceCents) || monthlyAllowanceCents < 0) {
    return { ok: false, error: "Monthly allowance must be zero or positive." };
  }
  if (AI_QUALITY_PRESETS.some((preset) => !isValidMarginPercent(tierMargins[preset]))) {
    return { ok: false, error: "Margins must be between 0 and 500%." };
  }
  if (!Number.isFinite(usdToEurRate) || usdToEurRate <= 0 || usdToEurRate > 10) {
    return { ok: false, error: "USD→EUR rate looks invalid." };
  }

  const modelMarginOverrides = sanitizeMarginOverrides(
    input.modelMarginOverrides,
    tierMargins,
  );
  if (modelMarginOverrides === null) {
    return { ok: false, error: "Margins must be between 0 and 500%." };
  }

  const service = createServiceRoleClient();

  const { data: existing } = await service
    .from("platform_ai_billing_settings")
    .select("usd_to_eur_rate, usd_to_eur_rate_updated_at")
    .eq("id", 1)
    .maybeSingle();
  const rateChanged =
    existing == null || Number(existing.usd_to_eur_rate) !== usdToEurRate;
  const usdToEurRateUpdatedAt = rateChanged
    ? new Date().toISOString()
    : ((existing?.usd_to_eur_rate_updated_at as string | null) ?? null);

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { error } = await service.from("platform_ai_billing_settings").upsert(
    {
      id: 1,
      monthly_allowance_cents: monthlyAllowanceCents,
      margin_cheapest_percent: tierMargins.cheapest,
      margin_balanced_percent: tierMargins.balanced,
      margin_best_percent: tierMargins.best,
      model_margin_overrides: modelMarginOverrides,
      usd_to_eur_rate: usdToEurRate,
      usd_to_eur_rate_updated_at: usdToEurRateUpdatedAt,
      updated_at: new Date().toISOString(),
      updated_by: user?.id ?? null,
    },
    { onConflict: "id" },
  );

  if (error) {
    console.error("[admin] save AI billing settings", error);
    return { ok: false, error: error.message };
  }

  invalidatePlatformAiBillingSettingsCache();
  revalidatePath("/admin/billing");
  return { ok: true };
}

function isValidMarginPercent(value: number): boolean {
  return Number.isFinite(value) && value >= 0 && value <= 500;
}

/** Drop unknown slugs and lines that just repeat the tier margin. */
function sanitizeMarginOverrides(
  input: AiModelMarginOverrides,
  tierMargins: Record<AiQualityPreset, number>,
): AiModelMarginOverrides | null {
  const overrides: AiModelMarginOverrides = {};
  for (const preset of AI_QUALITY_PRESETS) {
    const allowed = new Set(
      PILOT_TASK_TIERS.flatMap((tier) => PRESET_LANGUAGE_POOLS[preset][tier]),
    );
    const lines: Record<string, number> = {};
    for (const [slug, raw] of Object.entries(input[preset] ?? {})) {
      if (!allowed.has(slug)) continue;
      const margin = Number(raw);
      if (!isValidMarginPercent(margin)) return null;
      if (margin === tierMargins[preset]) continue;
      lines[slug] = margin;
    }
    if (Object.keys(lines).length > 0) overrides[preset] = lines;
  }
  return overrides;
}
