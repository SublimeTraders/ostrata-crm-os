import { estimatePilotTokenCostUsd } from "@/lib/ai/pilot-model-pricing";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

export type PilotAiCallSite =
  | "pilot_turn"
  | "pilot_guide"
  | "crud_extract"
  | "crud_extract_retry"
  | "crud_extract_text_fallback"
  | "gmail_action_extract"
  | "gmail_contact_extract"
  | "attachment"
  | "dashboard_design"
  | "summarize_related"
  | "email_exchange_note"
  | "live_view_gen"
  | "live_view_modify"
  | "turn_intent"
  | "company_create_flow_reply"
  | "email_turn_intent"
  | "email_compose_intent"
  | "email_compose_fields"
  | "email_compose_fields_retry"
  | "email_compose"
  | "ai_field_refresh"
  | "task_triage";

export type AiUsageCounts = {
  inputTokens?: number;
  outputTokens?: number;
};

function utcUsageDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function estimateTokensFromText(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return Math.max(1, Math.ceil(trimmed.length / 4));
}

export function resolveTokenCounts(input: {
  usage?: AiUsageCounts | null;
  promptText?: string;
  completionText?: string;
}): { inputTokens: number; outputTokens: number } {
  const inputTokens =
    typeof input.usage?.inputTokens === "number" && input.usage.inputTokens >= 0
      ? input.usage.inputTokens
      : estimateTokensFromText(input.promptText ?? "");

  const outputTokens =
    typeof input.usage?.outputTokens === "number" && input.usage.outputTokens >= 0
      ? input.usage.outputTokens
      : estimateTokensFromText(input.completionText ?? "");

  return { inputTokens, outputTokens };
}

/** Extract token usage from AI SDK generateText / generateObject results. */
export function usageFromAiSdkResult(result: {
  usage?: {
    inputTokens?: number;
    outputTokens?: number;
    promptTokens?: number;
    completionTokens?: number;
  };
  text?: string;
}): AiUsageCounts {
  const usage = result.usage;
  if (!usage) return {};

  const inputTokens = usage.inputTokens ?? usage.promptTokens;
  const outputTokens = usage.outputTokens ?? usage.completionTokens;

  return {
    inputTokens: typeof inputTokens === "number" ? inputTokens : undefined,
    outputTokens: typeof outputTokens === "number" ? outputTokens : undefined,
  };
}

export async function recordOrganizationAiUsage(input: {
  organizationId: string;
  callSite: PilotAiCallSite;
  usage?: AiUsageCounts | null;
  promptText?: string;
  completionText?: string;
  modelId?: string | null;
  /** Effective quality preset for this call (Gateway path). */
  qualityPreset?: string | null;
  /** Triaged task tier for this call (Gateway path). */
  taskTier?: string | null;
}): Promise<void> {
  const { inputTokens, outputTokens } = resolveTokenCounts(input);
  if (inputTokens === 0 && outputTokens === 0) {
    return;
  }

  const usageDate = utcUsageDate();
  // One aggregate row per (org, day, model). The id is stored VERBATIM
  // (Gateway slugs like "anthropic/claude-sonnet-4.6" included) — never
  // normalized to a catalog default, or admin metrics would lie about which
  // model actually ran. "unknown" only for empty ids.
  const modelId = input.modelId?.trim() || "unknown";
  const service = createServiceRoleClient();

  const { data: existing, error: readError } = await service
    .from("organization_ai_usage_daily")
    .select(
      "input_tokens, output_tokens, model_calls, call_sites, preset_tier_breakdown, estimated_list_cost_usd",
    )
    .eq("organization_id", input.organizationId)
    .eq("usage_date", usageDate)
    .eq("model_id", modelId)
    .maybeSingle();

  if (readError) {
    console.error("[ai-usage] read", readError);
    return;
  }

  const callSites =
    existing?.call_sites && typeof existing.call_sites === "object"
      ? { ...(existing.call_sites as Record<string, number>) }
      : {};

  callSites[input.callSite] = (callSites[input.callSite] ?? 0) + 1;

  // Additive "preset:tier" counters (same pattern as call_sites) — a scalar
  // column would be overwritten within the (org, day, model) bucket.
  const presetTierBreakdown =
    existing?.preset_tier_breakdown &&
    typeof existing.preset_tier_breakdown === "object"
      ? { ...(existing.preset_tier_breakdown as Record<string, number>) }
      : {};

  if (input.qualityPreset && input.taskTier) {
    const key = `${input.qualityPreset}:${input.taskTier}`;
    presetTierBreakdown[key] = (presetTierBreakdown[key] ?? 0) + 1;
  }

  // Persist a list-price USD estimate at write time so a future credit system
  // can meter spend without retroactively re-pricing history.
  const callCostUsd = estimatePilotTokenCostUsd({
    modelId,
    inputTokens,
    outputTokens,
  }).usd;
  const estimatedListCostUsd =
    Number(existing?.estimated_list_cost_usd ?? 0) + callCostUsd;

  const payload = {
    organization_id: input.organizationId,
    usage_date: usageDate,
    model_id: modelId,
    input_tokens: (existing?.input_tokens ?? 0) + inputTokens,
    output_tokens: (existing?.output_tokens ?? 0) + outputTokens,
    model_calls: (existing?.model_calls ?? 0) + 1,
    call_sites: callSites,
    preset_tier_breakdown: presetTierBreakdown,
    estimated_list_cost_usd: Number(estimatedListCostUsd.toFixed(6)),
  };

  const { error: writeError } = await service
    .from("organization_ai_usage_daily")
    .upsert(payload, { onConflict: "organization_id,usage_date,model_id" });

  if (writeError) {
    console.error("[ai-usage] write", writeError, {
      organizationId: input.organizationId,
      modelId,
    });
  }
}
