import {
  revertWorkspaceAiInstructionsAction,
  saveWorkspaceAiInstructionsAction,
  saveWorkspaceAiQualityPresetAction,
} from "@/app/[locale]/dashboard/(configure)/ai-and-agents/actions";
import { WorkspacePilotAiConsole } from "@/components/ai-and-agents/workspace-pilot-ai-console";
import { WorkspaceSettingsPageHeader } from "@/components/workspace/workspace-settings-page-header";
import { WorkspaceSettingsPageShell } from "@/components/workspace/workspace-settings-page-shell";
import { getOrganizationAiWalletSummary } from "@/lib/ai/ai-credits";
import { confirmAiCreditTopupSession } from "@/lib/billing/ai-credit-topup";
import { listAiFieldBatchJobsForOrg, releaseStaleAiFieldBatchJobs } from "@/lib/ai/ai-field-batch-jobs-db";
import { isAiGatewayEnabled } from "@/lib/ai/gateway";
import { getPilotModelLabel, normalizePilotAiModelId } from "@/lib/ai/pilot-models";
import { isAiQualityPreset, type AiQualityPreset } from "@/lib/ai/quality-presets";
import {
  getPlatformAiQualityPreset,
  resolveOrganizationAiQualityPreset,
} from "@/lib/ai/resolve-quality-preset";
import { listActiveSkills } from "@/lib/ai/skills/catalog";
import { buildActionToolEntries } from "@/lib/ai/tool-registry/build-action-tools";
import { buildCrmToolEntries } from "@/lib/ai/tool-registry/build-crm-tools";
import { loadWorkspaceAiUsageDaily } from "@/lib/ai/workspace-ai-usage";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { schemaHasAiFields } from "@/lib/workspace/ai-field";
import { listCustomObjectSchemasEnsuringDefaults } from "@/lib/workspace/custom-object-schemas";
import { requireWorkspaceAdmin } from "@/lib/workspace/require-workspace-admin";

import { getTranslations } from "next-intl/server";

export const metadata = { title: "AI and Agents — Setup" };
export const dynamic = "force-dynamic";

type OrganizationAiRow = {
  ai_model: string | null;
  workspace_ai_instructions: string | null;
  router_model: string | null;
  router_model_mode: string | null;
  live_view_model: string | null;
  live_view_model_mode: string | null;
};

/**
 * Extended AI columns (workspace_ai_instructions, router_model*, live_view_model*) may lag
 * behind the app on environments where the latest migration hasn't run yet. Try the full
 * select first; on error (e.g. missing column), fall back to ai_model only so the page still
 * renders instead of losing every field.
 */
async function loadOrganizationAiRow(
  supabase: Awaited<ReturnType<typeof createClient>>,
  organizationId: string,
): Promise<{ row: OrganizationAiRow; columnsAvailable: boolean }> {
  const full = await supabase
    .from("organizations")
    .select(
      "ai_model, workspace_ai_instructions, router_model, router_model_mode, live_view_model, live_view_model_mode",
    )
    .eq("id", organizationId)
    .maybeSingle();

  if (!full.error) {
    return {
      row: {
        ai_model: full.data?.ai_model ?? null,
        workspace_ai_instructions: full.data?.workspace_ai_instructions ?? null,
        router_model: full.data?.router_model ?? null,
        router_model_mode: full.data?.router_model_mode ?? null,
        live_view_model: full.data?.live_view_model ?? null,
        live_view_model_mode: full.data?.live_view_model_mode ?? null,
      },
      columnsAvailable: true,
    };
  }

  const fallback = await supabase
    .from("organizations")
    .select("ai_model")
    .eq("id", organizationId)
    .maybeSingle();

  return {
    row: {
      ai_model: fallback.data?.ai_model ?? null,
      workspace_ai_instructions: null,
      router_model: null,
      router_model_mode: null,
      live_view_model: null,
      live_view_model_mode: null,
    },
    columnsAvailable: false,
  };
}

/**
 * EUR consumption per UTC day from the credit ledger (30-day window) — the
 * Usage tab's EUR column. Consumption rows are already aggregated per
 * (org, day, call_site) by the consume RPC. Returns {} on any error.
 */
async function loadUsageEurByDate(
  organizationId: string,
  windowDays: number,
): Promise<Record<string, number>> {
  try {
    const service = createServiceRoleClient();
    const since = new Date(Date.now() - windowDays * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);
    const { data, error } = await service
      .from("organization_ai_credit_ledger")
      .select("usage_date, amount_microcents")
      .eq("organization_id", organizationId)
      .eq("kind", "consumption")
      .gte("usage_date", since);
    if (error || !data) {
      if (error) console.error("[ai-usage] ledger EUR read", error);
      return {};
    }
    const byDate: Record<string, number> = {};
    for (const row of data) {
      const date = row.usage_date as string | null;
      if (!date) continue;
      byDate[date] = (byDate[date] ?? 0) + Math.abs(Number(row.amount_microcents ?? 0));
    }
    return byDate;
  } catch (err) {
    console.error("[ai-usage] ledger EUR read", err);
    return {};
  }
}

function formatModeModelLabel(
  mode: string | null | undefined,
  model: string | null | undefined,
  autoLabel: string,
): string {
  if (mode === "fixed" && model) {
    return getPilotModelLabel(normalizePilotAiModelId(model));
  }
  return autoLabel;
}

export default async function AiAndAgentsPage({
  searchParams,
}: {
  searchParams: Promise<{ topup?: string; session_id?: string }>;
}) {
  const membership = await requireWorkspaceAdmin();
  const params = await searchParams;
  // Credit the wallet from the Checkout Session before rendering the tracker.
  // The webhook is still the durable path; this one is idempotent and is what
  // actually updates the balance when Stripe cannot reach localhost.
  if (params.topup === "success" && params.session_id) {
    await confirmAiCreditTopupSession(createServiceRoleClient(), {
      sessionId: params.session_id,
      organizationId: membership.organizationId,
    });
  }
  const [t, tEyebrow, tOverview] = await Promise.all([
    getTranslations("configure.pages.aiAndAgents"),
    getTranslations("configure.eyebrows"),
    getTranslations("configure.pages.aiAndAgents.console.overview"),
  ]);
  const supabase = await createClient();

  await releaseStaleAiFieldBatchJobs(supabase, membership.organizationId);

  const [{ data: schemas }, jobs, { row: org, columnsAvailable }, usage, usageEurByDate] =
    await Promise.all([
      listCustomObjectSchemasEnsuringDefaults(supabase, membership.organizationId),
      listAiFieldBatchJobsForOrg(supabase, membership.organizationId, 15),
      loadOrganizationAiRow(supabase, membership.organizationId),
      loadWorkspaceAiUsageDaily(membership.organizationId, 30),
      loadUsageEurByDate(membership.organizationId, 30),
    ]);

  const aiSchemas = (schemas ?? []).filter((schema) => schemaHasAiFields(schema.fields));
  const skills = listActiveSkills();
  const crmToolEntries = buildCrmToolEntries(schemas ?? [], {
    canCreate: true,
    canUpdate: true,
    canDelete: true,
    allowWrites: true,
  });
  const actionToolEntries = buildActionToolEntries({
    organizationId: membership.organizationId,
    userId: membership.userId,
    registryEnabled: true,
  });
  const toolEntries = [...crmToolEntries, ...actionToolEntries];
  const modelId = normalizePilotAiModelId(org.ai_model ?? "");

  // Gateway path: workspace admins pick their quality tier, see the per-tier
  // model pools and the credit tracker. Everything hidden when Gateway is off.
  let presetLabel: string | null = null;
  let tierAndCredits: {
    initialPreset: AiQualityPreset | null;
    platformDefault: AiQualityPreset;
    locked: boolean;
    wallet: {
      available: boolean;
      allowanceMicrocents: number;
      purchasedMicrocents: number;
      purchasedSpentMicrocents: number;
      monthlyAllowanceCents: number;
      monthlyAllowanceEntitled: boolean;
      platformMonthlyAllowanceCents: number;
    };
    savePresetAction: typeof saveWorkspaceAiQualityPresetAction;
  } | null = null;
  if (isAiGatewayEnabled()) {
    // Raw org override (null = inherit); tolerate a missing column on
    // environments where the preset migration hasn't run yet.
    let orgPresetRaw: string | null = null;
    const presetRow = await supabase
      .from("organizations")
      .select("ai_quality_preset")
      .eq("id", membership.organizationId)
      .maybeSingle();
    if (!presetRow.error) {
      orgPresetRaw = (presetRow.data as { ai_quality_preset?: string | null } | null)
        ?.ai_quality_preset ?? null;
    }

    const [resolved, platformDefault, walletSummary] = await Promise.all([
      resolveOrganizationAiQualityPreset(membership.organizationId, orgPresetRaw),
      getPlatformAiQualityPreset(),
      getOrganizationAiWalletSummary(membership.organizationId),
    ]);

    const name = tOverview(
      resolved.preset === "cheapest"
        ? "presetCheapest"
        : resolved.preset === "best"
          ? "presetBest"
          : "presetBalanced",
    );
    presetLabel =
      resolved.source === "platform"
        ? `${name}${tOverview("presetInheritedSuffix")}`
        : name;

    const initialPreset: AiQualityPreset | null = isAiQualityPreset(orgPresetRaw ?? "")
      ? (orgPresetRaw as AiQualityPreset)
      : null;

    tierAndCredits = {
      initialPreset,
      platformDefault,
      locked: walletSummary.presetLocked,
      wallet: {
        available: walletSummary.available,
        allowanceMicrocents: walletSummary.allowanceMicrocents,
        purchasedMicrocents: walletSummary.purchasedMicrocents,
        purchasedSpentMicrocents: walletSummary.purchasedSpentMicrocents,
        monthlyAllowanceCents: walletSummary.monthlyAllowanceCents,
        monthlyAllowanceEntitled: walletSummary.monthlyAllowanceEntitled,
        platformMonthlyAllowanceCents: walletSummary.platformMonthlyAllowanceCents,
      },
      savePresetAction: saveWorkspaceAiQualityPresetAction,
    };
  }

  return (
    <WorkspaceSettingsPageShell>
      <WorkspaceSettingsPageHeader
        eyebrow={tEyebrow("aiAndAgents")}
        title={t("title")}
        description={t("description")}
      />
      <WorkspacePilotAiConsole
        initialInstructions={org.workspace_ai_instructions ?? ""}
        skills={skills.map((s) => ({ name: s.name, label: s.label, description: s.description }))}
        tools={toolEntries.map((entry) => ({
          name: entry.name,
          category: entry.category,
          description: entry.description,
          isWrite: entry.isWrite,
        }))}
        presetLabel={presetLabel}
        tierAndCredits={tierAndCredits}
        modelLabel={getPilotModelLabel(modelId)}
        routerLabel={formatModeModelLabel(
          org.router_model_mode,
          org.router_model,
          tOverview("routerAuto"),
        )}
        columnsAvailable={columnsAvailable}
        usage={usage}
        usageEurByDate={usageEurByDate}
        aiSchemas={aiSchemas}
        initialJobs={jobs}
        saveInstructionsAction={saveWorkspaceAiInstructionsAction}
        revertInstructionsAction={revertWorkspaceAiInstructionsAction}
      />
    </WorkspaceSettingsPageShell>
  );
}
