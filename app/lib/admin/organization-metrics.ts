import type { SupabaseClient } from "@supabase/supabase-js";

import {
  estimatePilotTokenCostUsd,
  formatRatesPerMillion,
  getPilotModelTokenRates,
  PILOT_PRICING_AS_OF,
  type PilotCostEstimate,
} from "@/lib/ai/pilot-model-pricing";
import {
  getPilotModelLabel,
  getPilotProviderForModel,
  normalizePilotAiModelId,
} from "@/lib/ai/pilot-models";
import { isAiGatewayEnabled } from "@/lib/ai/gateway";
import { resolveOrganizationAiQualityPreset } from "@/lib/ai/resolve-quality-preset";
import { parseSchemaDefinitionDocument } from "@/lib/workspace/schema-definition-document";

export type OrganizationModelWindowUsage = {
  inputTokens: number;
  outputTokens: number;
  modelCalls: number;
  usd: number;
};

export type OrganizationModelSpendRow = {
  modelId: string;
  modelLabel: string;
  /** True when no list price is on file — UI shows "—" instead of $0.00. */
  unpriced: boolean;
  today: OrganizationModelWindowUsage;
  last7Days: OrganizationModelWindowUsage;
  last30Days: OrganizationModelWindowUsage;
};

export type OrganizationAiUsageSummary = {
  today: { inputTokens: number; outputTokens: number; modelCalls: number };
  last7Days: { inputTokens: number; outputTokens: number; modelCalls: number };
  last30Days: { inputTokens: number; outputTokens: number; modelCalls: number };
  callSitesToday: Record<string, number>;
  /** "preset:tier" counters (e.g. "balanced:complex") — today's calls. */
  presetTierToday: Record<string, number>;
  /** "preset:tier" counters over the last 30 days. */
  presetTierLast30Days: Record<string, number>;
  costEstimateToday: PilotCostEstimate;
  costEstimateLast7Days: PilotCostEstimate;
  costEstimateLast30Days: PilotCostEstimate;
  /** Per-model spend, sorted by 30-day estimated USD (highest first). */
  modelBreakdown: OrganizationModelSpendRow[];
  pricingRatesLabel: string | null;
  pricingAsOf: string;
};

export type OrganizationStorageMetrics = {
  attachmentCount: number;
  attachmentBytes: number;
  avatarConfigured: boolean;
};

export type OrganizationScaleMetrics = {
  memberCount: number;
  objectSchemaCount: number;
  fieldCount: number;
  recordCount: number;
  pilotThreadCount: number;
  pilotMessageCount: number;
  apiKeyCount: number;
  activeApiKeyCount: number;
  googleDriveConnected: boolean;
  calendarConnections: number;
  pendingInvites: number;
  pendingJoinRequests: number;
};

export type OrganizationDetailMetrics = {
  id: string;
  name: string;
  workspaceSlug: string;
  isActive: boolean;
  createdAt: string | null;
  aiModel: string;
  aiProvider: string;
  /** Gateway routing: effective quality preset + whether it's an org override. */
  gatewayEnabled: boolean;
  aiQualityPreset: string | null;
  aiQualityPresetSource: "override" | "platform" | null;
  aiDailyTokenBudget: number | null;
  schemaVersion: number;
  usage: OrganizationAiUsageSummary;
  storage: OrganizationStorageMetrics;
  scale: OrganizationScaleMetrics;
};

function sumJsonCounters(target: Record<string, number>, source: unknown) {
  if (!source || typeof source !== "object") return;
  for (const [key, value] of Object.entries(source as Record<string, number>)) {
    target[key] = (target[key] ?? 0) + Number(value ?? 0);
  }
}

function sumUsageRows(
  rows: Array<{
    input_tokens: number | null;
    output_tokens: number | null;
    model_calls: number | null;
    call_sites?: unknown;
    preset_tier_breakdown?: unknown;
  }> | null,
): {
  inputTokens: number;
  outputTokens: number;
  modelCalls: number;
  callSites: Record<string, number>;
  presetTiers: Record<string, number>;
} {
  let inputTokens = 0;
  let outputTokens = 0;
  let modelCalls = 0;
  const callSites: Record<string, number> = {};
  const presetTiers: Record<string, number> = {};

  for (const row of rows ?? []) {
    inputTokens += Number(row.input_tokens ?? 0);
    outputTokens += Number(row.output_tokens ?? 0);
    modelCalls += Number(row.model_calls ?? 0);
    sumJsonCounters(callSites, row.call_sites);
    sumJsonCounters(presetTiers, row.preset_tier_breakdown);
  }

  return { inputTokens, outputTokens, modelCalls, callSites, presetTiers };
}

function utcDateOffset(daysAgo: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

type UsageRowWithModel = {
  usage_date: string;
  model_id?: string | null;
  input_tokens: number | null;
  output_tokens: number | null;
  model_calls: number | null;
};

/**
 * Per-model spend rows. `unknown` buckets (pre-migration usage) are costed
 * with the org's assigned model rates as the best available estimate.
 */
function buildModelSpendBreakdown(input: {
  rows: UsageRowWithModel[];
  today: string;
  since7: string;
  fallbackModelId: string;
}): OrganizationModelSpendRow[] {
  const byModel = new Map<
    string,
    { today: OrganizationModelWindowUsage; last7Days: OrganizationModelWindowUsage; last30Days: OrganizationModelWindowUsage }
  >();

  const emptyWindow = (): OrganizationModelWindowUsage => ({
    inputTokens: 0,
    outputTokens: 0,
    modelCalls: 0,
    usd: 0,
  });

  for (const row of input.rows) {
    const modelId = row.model_id?.trim() || "unknown";
    const entry =
      byModel.get(modelId) ??
      { today: emptyWindow(), last7Days: emptyWindow(), last30Days: emptyWindow() };

    const windows: OrganizationModelWindowUsage[] = [entry.last30Days];
    if (row.usage_date >= input.since7) windows.push(entry.last7Days);
    if (row.usage_date === input.today) windows.push(entry.today);

    for (const window of windows) {
      window.inputTokens += Number(row.input_tokens ?? 0);
      window.outputTokens += Number(row.output_tokens ?? 0);
      window.modelCalls += Number(row.model_calls ?? 0);
    }

    byModel.set(modelId, entry);
  }

  const breakdown: OrganizationModelSpendRow[] = [];
  for (const [modelId, windows] of byModel) {
    const pricingModelId = modelId === "unknown" ? input.fallbackModelId : modelId;
    const unpriced = getPilotModelTokenRates(pricingModelId) == null;
    for (const window of [windows.today, windows.last7Days, windows.last30Days]) {
      window.usd = estimatePilotTokenCostUsd({
        modelId: pricingModelId,
        inputTokens: window.inputTokens,
        outputTokens: window.outputTokens,
      }).usd;
    }
    breakdown.push({
      modelId,
      modelLabel: modelId === "unknown" ? "Unknown (pre-tracking)" : getPilotModelLabel(modelId),
      unpriced,
      ...windows,
    });
  }

  return breakdown.sort((a, b) => b.last30Days.usd - a.last30Days.usd);
}

/** Blend per-model spend into a single window estimate (sums per-model USD). */
function blendedCostEstimate(
  breakdown: OrganizationModelSpendRow[],
  window: "today" | "last7Days" | "last30Days",
  fallbackModelId: string,
): PilotCostEstimate {
  const active = breakdown.filter((row) => row[window].modelCalls > 0 || row[window].usd > 0);

  if (active.length === 1) {
    const only = active[0]!;
    const pricingModelId = only.modelId === "unknown" ? fallbackModelId : only.modelId;
    return estimatePilotTokenCostUsd({
      modelId: pricingModelId,
      inputTokens: only[window].inputTokens,
      outputTokens: only[window].outputTokens,
    });
  }

  const usd = active.reduce((sum, row) => sum + row[window].usd, 0);
  return {
    usd,
    rates: null,
    modelId: active.length === 0 ? fallbackModelId : "multiple",
    modelLabel: active.length === 0 ? getPilotModelLabel(fallbackModelId) : "Multiple models",
    disclaimer: `Estimate from list prices (${PILOT_PRICING_AS_OF}); each model costed at its own rate. Actual invoices may differ.`,
  };
}

export async function loadOrganizationDetailMetrics(
  service: SupabaseClient,
  organizationId: string,
): Promise<OrganizationDetailMetrics | null> {
  const { data: org, error: orgError } = await service
    .from("organizations")
    .select(
      "id, name, workspace_slug, is_active, created_at, ai_model, ai_quality_preset, ai_daily_token_budget, schema_version, avatar_path",
    )
    .eq("id", organizationId)
    .maybeSingle();

  if (orgError || !org) {
    console.error("[admin/metrics] org", orgError);
    return null;
  }

  const today = utcDateOffset(0);
  const since7 = utcDateOffset(6);
  const since30 = utcDateOffset(29);

  const [
    usageRes,
    membersRes,
    schemasRes,
    recordsRes,
    threadsRes,
    attachmentsRes,
    apiKeysRes,
    googleRes,
    calendarRes,
    invitesRes,
    joinRes,
  ] = await Promise.all([
    service
      .from("organization_ai_usage_daily")
      .select(
        "usage_date, model_id, input_tokens, output_tokens, model_calls, call_sites, preset_tier_breakdown",
      )
      .eq("organization_id", organizationId)
      .gte("usage_date", since30)
      .order("usage_date", { ascending: false }),
    service
      .from("organization_members")
      .select("user_id", { count: "exact", head: true })
      .eq("organization_id", organizationId),
    service
      .from("custom_object_schemas")
      .select("id, schema_definition")
      .eq("org_id", organizationId),
    service
      .from("custom_records")
      .select("id", { count: "exact", head: true })
      .eq("org_id", organizationId),
    service
      .from("pilot_threads")
      .select("message_count")
      .eq("organization_id", organizationId),
    service
      .from("record_attachments")
      .select("size_bytes")
      .eq("organization_id", organizationId),
    service.from("workspace_api_keys").select("id, revoked_at").eq("organization_id", organizationId),
    service
      .from("workspace_composio_drive_connections")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", organizationId)
      .eq("status", "active"),
    service
      .from("user_composio_connections")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", organizationId)
      .eq("toolkit", "googlecalendar")
      .eq("status", "active"),
    service
      .from("workspace_member_invites")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", organizationId)
      .eq("status", "pending"),
    service
      .from("workspace_join_requests")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", organizationId)
      .eq("status", "pending"),
  ]);

  const usageRows = usageRes.data ?? [];
  const todayRows = usageRows.filter((r) => r.usage_date === today);
  const last7Rows = usageRows.filter((r) => r.usage_date >= since7);
  const todaySum = sumUsageRows(todayRows);
  const last7Sum = sumUsageRows(last7Rows);
  const last30Sum = sumUsageRows(usageRows);

  const schemas = schemasRes.data ?? [];
  let fieldCount = 0;
  for (const schema of schemas) {
    const { fields } = parseSchemaDefinitionDocument(schema.schema_definition);
    fieldCount += fields.length;
  }

  const threads = threadsRes.data ?? [];
  const pilotMessageCount = threads.reduce(
    (sum, row) => sum + Number(row.message_count ?? 0),
    0,
  );

  const attachments = attachmentsRes.data ?? [];
  const attachmentBytes = attachments.reduce(
    (sum, row) => sum + Number(row.size_bytes ?? 0),
    0,
  );

  const apiKeys = apiKeysRes.data ?? [];

  const aiModel = normalizePilotAiModelId(org.ai_model ?? "qwen3.6-flash");
  const modelRates = getPilotModelTokenRates(aiModel);

  const gatewayEnabled = isAiGatewayEnabled();
  const presetResolution = gatewayEnabled
    ? await resolveOrganizationAiQualityPreset(
        organizationId,
        org.ai_quality_preset ?? null,
      )
    : null;

  // Cost each usage bucket at its own model's rates (org model for legacy
  // rows recorded before per-model tracking).
  const modelBreakdown = buildModelSpendBreakdown({
    rows: usageRows,
    today,
    since7,
    fallbackModelId: aiModel,
  });
  const costEstimateToday = blendedCostEstimate(modelBreakdown, "today", aiModel);
  const costEstimateLast7Days = blendedCostEstimate(modelBreakdown, "last7Days", aiModel);
  const costEstimateLast30Days = blendedCostEstimate(modelBreakdown, "last30Days", aiModel);

  return {
    id: org.id,
    name: org.name,
    workspaceSlug: org.workspace_slug,
    isActive: org.is_active,
    createdAt: org.created_at,
    aiModel,
    aiProvider: getPilotProviderForModel(aiModel) ?? "unknown",
    gatewayEnabled,
    aiQualityPreset: presetResolution?.preset ?? null,
    aiQualityPresetSource: presetResolution?.source ?? null,
    aiDailyTokenBudget:
      typeof org.ai_daily_token_budget === "number" && org.ai_daily_token_budget > 0
        ? org.ai_daily_token_budget
        : null,
    schemaVersion: typeof org.schema_version === "number" ? org.schema_version : 1,
    usage: {
      today: {
        inputTokens: todaySum.inputTokens,
        outputTokens: todaySum.outputTokens,
        modelCalls: todaySum.modelCalls,
      },
      last7Days: {
        inputTokens: last7Sum.inputTokens,
        outputTokens: last7Sum.outputTokens,
        modelCalls: last7Sum.modelCalls,
      },
      last30Days: {
        inputTokens: last30Sum.inputTokens,
        outputTokens: last30Sum.outputTokens,
        modelCalls: last30Sum.modelCalls,
      },
      callSitesToday: todaySum.callSites,
      presetTierToday: todaySum.presetTiers,
      presetTierLast30Days: last30Sum.presetTiers,
      costEstimateToday,
      costEstimateLast7Days,
      costEstimateLast30Days,
      modelBreakdown,
      pricingRatesLabel: modelRates ? formatRatesPerMillion(modelRates) : null,
      pricingAsOf: PILOT_PRICING_AS_OF,
    },
    storage: {
      attachmentCount: attachments.length,
      attachmentBytes,
      avatarConfigured: Boolean(org.avatar_path?.trim()),
    },
    scale: {
      memberCount: membersRes.count ?? 0,
      objectSchemaCount: schemas.length,
      fieldCount,
      recordCount: recordsRes.count ?? 0,
      pilotThreadCount: threads.length,
      pilotMessageCount,
      apiKeyCount: apiKeys.length,
      activeApiKeyCount: apiKeys.filter((k) => !k.revoked_at).length,
      googleDriveConnected: (googleRes.count ?? 0) > 0,
      calendarConnections: calendarRes.count ?? 0,
      pendingInvites: invitesRes.count ?? 0,
      pendingJoinRequests: joinRes.count ?? 0,
    },
  };
}

export function formatTokenCount(value: number): string {
  if (value >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(1)}M`;
  }
  if (value >= 1_000) {
    return `${(value / 1_000).toFixed(1)}K`;
  }
  return value.toLocaleString();
}

export function formatBytes(value: number): string {
  if (value >= 1_073_741_824) {
    return `${(value / 1_073_741_824).toFixed(2)} GB`;
  }
  if (value >= 1_048_576) {
    return `${(value / 1_048_576).toFixed(1)} MB`;
  }
  if (value >= 1024) {
    return `${(value / 1024).toFixed(1)} KB`;
  }
  return `${value} B`;
}
