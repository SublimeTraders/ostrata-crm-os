"use server";

import { getTranslations } from "next-intl/server";

import { createClient } from "@/lib/supabase/server";
import { requireWorkspaceAdmin } from "@/lib/workspace/require-workspace-admin";
import {
  exportMcpInteractionLogsCsv,
  exportWorkspaceActivityLogsCsv,
  type WorkspaceLogCsvLabels,
} from "@/lib/workspace/workspace-logs-export";
import {
  getMcpInteractionLogById,
  getWorkspaceActivityLogById,
  listMcpInteractionLogs,
  listWorkspaceActivityLogs,
  type McpInteractionLogFilters,
  type WorkspaceActivityLogFilters,
  type WorkspaceActivitySummaryKey,
} from "@/lib/workspace/workspace-logs";

async function workspaceLogCsvLabels(): Promise<WorkspaceLogCsvLabels> {
  const t = await getTranslations("configure.pages.logs");
  return {
    unknownMember: t("unknownMember"),
    columns: {
      time: t("columns.time"),
      member: t("columns.member"),
      userId: t("exportColumns.userId"),
      category: t("columns.category"),
      action: t("columns.action"),
      source: t("columns.source"),
      summary: t("columns.summary"),
      metadata: t("exportColumns.metadata"),
      connection: t("columns.connection"),
      tool: t("columns.tool"),
      status: t("columns.status"),
      duration: t("columns.duration"),
      error: t("exportColumns.error"),
      inputSummary: t("exportColumns.inputSummary"),
    },
  };
}

export async function listWorkspaceActivityLogsAction(filters: WorkspaceActivityLogFilters = {}) {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();
  return listWorkspaceActivityLogs(supabase, membership.organizationId, filters);
}

export async function listMcpInteractionLogsAction(filters: McpInteractionLogFilters = {}) {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();
  return listMcpInteractionLogs(supabase, membership.organizationId, filters);
}

export async function getWorkspaceActivityLogAction(logId: string) {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();
  return getWorkspaceActivityLogById(supabase, membership.organizationId, logId);
}

export async function getMcpInteractionLogAction(logId: string) {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();
  return getMcpInteractionLogById(supabase, membership.organizationId, logId);
}

export async function exportWorkspaceActivityLogsAction(
  filters: WorkspaceActivityLogFilters = {},
) {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();
  const t = await getTranslations("configure.pages.logs");
  const labels = await workspaceLogCsvLabels();

  return exportWorkspaceActivityLogsCsv(
    supabase,
    membership.organizationId,
    filters,
    labels,
    (key, values) =>
      t(`summary.${key}` as `summary.${WorkspaceActivitySummaryKey}`, values),
  );
}

export async function exportMcpInteractionLogsAction(filters: McpInteractionLogFilters = {}) {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();
  const labels = await workspaceLogCsvLabels();
  return exportMcpInteractionLogsCsv(supabase, membership.organizationId, filters, labels);
}
