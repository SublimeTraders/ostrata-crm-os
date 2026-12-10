import type { AppLocale } from "@/i18n/config";
import { pilotAiBudgetBlocked } from "@/lib/ai/pilot-ui-messages";
import type { PilotTaskTier } from "@/lib/ai/quality-presets";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

/** Max tool+model rounds per Pilot message — not tenant-configurable; complex queries need headroom. */
export const PILOT_MAX_AGENT_STEPS = 12;

/**
 * Per-tier step caps. Every step resends the full prompt, so a looping model
 * on a lookup costs as much as a real multi-record job.
 */
export const PILOT_AGENT_STEPS_BY_TIER = {
  simple: 5,
  standard: 8,
  complex: PILOT_MAX_AGENT_STEPS,
} as const satisfies Record<PilotTaskTier, number>;

export function pilotAgentStepCap(tier: PilotTaskTier | null): number {
  return tier ? PILOT_AGENT_STEPS_BY_TIER[tier] : PILOT_MAX_AGENT_STEPS;
}

export type AiBudgetStatus =
  | { ok: true; usedTokens: number; budget: number | null; softWarning: boolean }
  | { ok: false; reason: "hard_cap"; usedTokens: number; budget: number };

function utcUsageDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export async function getOrganizationDailyTokenBudget(
  organizationId: string,
): Promise<number | null> {
  const service = createServiceRoleClient();
  const { data, error } = await service
    .from("organizations")
    .select("ai_daily_token_budget")
    .eq("id", organizationId)
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  const budget = data.ai_daily_token_budget;
  return typeof budget === "number" && budget > 0 ? budget : null;
}

export async function checkOrganizationAiBudget(
  organizationId: string,
  dailyTokenBudget?: number | null,
): Promise<AiBudgetStatus> {
  const budget =
    dailyTokenBudget !== undefined
      ? dailyTokenBudget
      : await getOrganizationDailyTokenBudget(organizationId);

  if (budget == null) {
    return { ok: true, usedTokens: 0, budget: null, softWarning: false };
  }

  const service = createServiceRoleClient();
  // One row per model per day — sum across models for the daily total.
  const { data, error } = await service
    .from("organization_ai_usage_daily")
    .select("input_tokens, output_tokens")
    .eq("organization_id", organizationId)
    .eq("usage_date", utcUsageDate());

  if (error) {
    console.error("[ai-budget] read", error);
    return { ok: true, usedTokens: 0, budget, softWarning: false };
  }

  const usedTokens = (data ?? []).reduce(
    (sum, row) => sum + Number(row.input_tokens ?? 0) + Number(row.output_tokens ?? 0),
    0,
  );

  if (usedTokens >= budget) {
    return { ok: false, reason: "hard_cap", usedTokens, budget };
  }

  const softWarning = usedTokens >= Math.floor(budget * 0.8);
  return { ok: true, usedTokens, budget, softWarning };
}

export function formatAiBudgetBlockedMessage(locale: AppLocale = "en"): string {
  return pilotAiBudgetBlocked(locale);
}
