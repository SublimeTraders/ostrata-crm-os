import { createServiceRoleClient } from "@/lib/supabase/service-role";

export type WorkspaceAiUsageDayRow = {
  date: string;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  modelCalls: number;
  /** Highest-volume call site for the day (chat, proactive, live_view, …), when tracked. */
  topCallSite: string | null;
};

export type WorkspaceAiUsageSummary = {
  days: WorkspaceAiUsageDayRow[];
  totalTokens: number;
  totalCalls: number;
  windowDays: number;
  /** False when the usage table is missing/unreadable — UI should show a soft empty state. */
  available: boolean;
};

function utcDateOffset(daysAgo: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

function topCallSiteFrom(callSites: unknown): string | null {
  if (!callSites || typeof callSites !== "object") return null;
  const entries = Object.entries(callSites as Record<string, number>);
  if (entries.length === 0) return null;
  entries.sort((a, b) => Number(b[1] ?? 0) - Number(a[1] ?? 0));
  return entries[0]?.[0] ?? null;
}

/**
 * Last `windowDays` of aggregated Pilot AI token usage for a workspace, one
 * row per day (summed across models). RLS denies direct reads on
 * organization_ai_usage_daily (service-role writes only), so this uses the
 * service-role client scoped to an already-authorized organizationId.
 */
export async function loadWorkspaceAiUsageDaily(
  organizationId: string,
  windowDays = 30,
): Promise<WorkspaceAiUsageSummary> {
  const empty: WorkspaceAiUsageSummary = {
    days: [],
    totalTokens: 0,
    totalCalls: 0,
    windowDays,
    available: false,
  };

  try {
    const service = createServiceRoleClient();
    const since = utcDateOffset(windowDays - 1);
    const { data, error } = await service
      .from("organization_ai_usage_daily")
      .select("usage_date, input_tokens, output_tokens, model_calls, call_sites")
      .eq("organization_id", organizationId)
      .gte("usage_date", since)
      .order("usage_date", { ascending: false });

    if (error) {
      return empty;
    }

    const byDate = new Map<string, WorkspaceAiUsageDayRow>();
    for (const row of data ?? []) {
      const date = row.usage_date as string;
      const existing =
        byDate.get(date) ??
        ({
          date,
          inputTokens: 0,
          outputTokens: 0,
          totalTokens: 0,
          modelCalls: 0,
          topCallSite: null,
        } satisfies WorkspaceAiUsageDayRow);

      existing.inputTokens += Number(row.input_tokens ?? 0);
      existing.outputTokens += Number(row.output_tokens ?? 0);
      existing.modelCalls += Number(row.model_calls ?? 0);
      existing.totalTokens = existing.inputTokens + existing.outputTokens;
      existing.topCallSite = existing.topCallSite ?? topCallSiteFrom(row.call_sites);

      byDate.set(date, existing);
    }

    const days = Array.from(byDate.values()).sort((a, b) => (a.date < b.date ? 1 : -1));
    const totalTokens = days.reduce((sum, d) => sum + d.totalTokens, 0);
    const totalCalls = days.reduce((sum, d) => sum + d.modelCalls, 0);

    return { days, totalTokens, totalCalls, windowDays, available: true };
  } catch {
    return empty;
  }
}
