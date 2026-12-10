import type { SupabaseClient } from "@supabase/supabase-js";

import {
  formatMcpInteractionSummary,
  formatWorkspaceActivitySummary,
  listMcpInteractionLogs,
  listWorkspaceActivityLogs,
  type McpInteractionLogFilters,
  type McpInteractionLogListItem,
  type WorkspaceActivityLogFilters,
  type WorkspaceActivityLogListItem,
  type WorkspaceActivitySummaryKey,
} from "@/lib/workspace/workspace-logs";

export const WORKSPACE_LOG_EXPORT_PAGE_SIZE = 100;
export const WORKSPACE_LOG_EXPORT_MAX_ROWS = 5000;

export type WorkspaceLogCsvLabels = {
  unknownMember: string;
  columns: {
    time: string;
    member: string;
    userId: string;
    category: string;
    action: string;
    source: string;
    summary: string;
    metadata: string;
    connection: string;
    tool: string;
    status: string;
    duration: string;
    error: string;
    inputSummary: string;
  };
};

export type WorkspaceLogSummaryTranslator = (
  key: WorkspaceActivitySummaryKey,
  values?: Record<string, string>,
) => string;

export function escapeCsvCell(value: string): string {
  if (
    value.includes('"') ||
    value.includes(",") ||
    value.includes("\n") ||
    value.includes("\r")
  ) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function buildCsv(headers: string[], rows: string[][]): string {
  const lines = [
    headers.map(escapeCsvCell).join(","),
    ...rows.map((row) => row.map((cell) => escapeCsvCell(cell)).join(",")),
  ];
  return lines.join("\r\n");
}

function exportFilenameStem(kind: "activity" | "mcp"): string {
  const date = new Date().toISOString().slice(0, 10);
  return kind === "activity" ? `workspace-activity-logs-${date}` : `workspace-mcp-logs-${date}`;
}

async function fetchAllWorkspaceActivityLogs(
  supabase: SupabaseClient,
  organizationId: string,
  filters: WorkspaceActivityLogFilters,
): Promise<
  | { ok: true; rows: WorkspaceActivityLogListItem[]; truncated: boolean }
  | { ok: false; error: string }
> {
  const rows: WorkspaceActivityLogListItem[] = [];
  let offset = 0;
  let truncated = false;

  while (rows.length < WORKSPACE_LOG_EXPORT_MAX_ROWS) {
    const page = await listWorkspaceActivityLogs(supabase, organizationId, {
      ...filters,
      limit: WORKSPACE_LOG_EXPORT_PAGE_SIZE,
      offset,
      cursorCreatedAt: undefined,
      cursorId: undefined,
    });

    if (!page.ok) {
      return page;
    }

    rows.push(...page.rows);

    if (page.rows.length < WORKSPACE_LOG_EXPORT_PAGE_SIZE) {
      break;
    }

    offset += WORKSPACE_LOG_EXPORT_PAGE_SIZE;
    if (rows.length >= WORKSPACE_LOG_EXPORT_MAX_ROWS) {
      truncated = true;
      break;
    }
  }

  return {
    ok: true,
    rows: rows.slice(0, WORKSPACE_LOG_EXPORT_MAX_ROWS),
    truncated,
  };
}

async function fetchAllMcpInteractionLogs(
  supabase: SupabaseClient,
  organizationId: string,
  filters: McpInteractionLogFilters,
): Promise<
  | { ok: true; rows: McpInteractionLogListItem[]; truncated: boolean }
  | { ok: false; error: string }
> {
  const rows: McpInteractionLogListItem[] = [];
  let offset = 0;
  let truncated = false;

  while (rows.length < WORKSPACE_LOG_EXPORT_MAX_ROWS) {
    const page = await listMcpInteractionLogs(supabase, organizationId, {
      ...filters,
      limit: WORKSPACE_LOG_EXPORT_PAGE_SIZE,
      offset,
      cursorCreatedAt: undefined,
      cursorId: undefined,
    });

    if (!page.ok) {
      return page;
    }

    rows.push(...page.rows);

    if (page.rows.length < WORKSPACE_LOG_EXPORT_PAGE_SIZE) {
      break;
    }

    offset += WORKSPACE_LOG_EXPORT_PAGE_SIZE;
    if (rows.length >= WORKSPACE_LOG_EXPORT_MAX_ROWS) {
      truncated = true;
      break;
    }
  }

  return {
    ok: true,
    rows: rows.slice(0, WORKSPACE_LOG_EXPORT_MAX_ROWS),
    truncated,
  };
}

export function buildWorkspaceActivityLogsCsv(
  rows: WorkspaceActivityLogListItem[],
  labels: WorkspaceLogCsvLabels,
  translateSummary: WorkspaceLogSummaryTranslator,
): string {
  const headers = [
    labels.columns.time,
    labels.columns.member,
    labels.columns.userId,
    labels.columns.category,
    labels.columns.action,
    labels.columns.source,
    labels.columns.summary,
    labels.columns.metadata,
  ];

  const csvRows = rows.map((row) => [
    row.createdAt,
    row.userDisplayName ?? labels.unknownMember,
    row.userId ?? "",
    row.category,
    row.action,
    row.source,
    formatWorkspaceActivitySummary(row.action, row.metadata, translateSummary),
    JSON.stringify(row.metadata),
  ]);

  return buildCsv(headers, csvRows);
}

export function buildMcpInteractionLogsCsv(
  rows: McpInteractionLogListItem[],
  labels: WorkspaceLogCsvLabels,
): string {
  const headers = [
    labels.columns.time,
    labels.columns.member,
    labels.columns.userId,
    labels.columns.connection,
    labels.columns.tool,
    labels.columns.status,
    labels.columns.duration,
    labels.columns.error,
    labels.columns.summary,
    labels.columns.inputSummary,
  ];

  const csvRows = rows.map((row) => [
    row.createdAt,
    row.userDisplayName ?? labels.unknownMember,
    row.userId ?? "",
    row.connectionName,
    row.toolName,
    row.status,
    row.durationMs != null ? String(row.durationMs) : "",
    row.error ?? "",
    formatMcpInteractionSummary(row.inputSummary),
    JSON.stringify(row.inputSummary),
  ]);

  return buildCsv(headers, csvRows);
}

export async function exportWorkspaceActivityLogsCsv(
  supabase: SupabaseClient,
  organizationId: string,
  filters: WorkspaceActivityLogFilters,
  labels: WorkspaceLogCsvLabels,
  translateSummary: WorkspaceLogSummaryTranslator,
): Promise<
  | { ok: true; csv: string; filename: string; rowCount: number; truncated: boolean }
  | { ok: false; error: string }
> {
  const fetched = await fetchAllWorkspaceActivityLogs(supabase, organizationId, filters);
  if (!fetched.ok) {
    return fetched;
  }

  return {
    ok: true,
    csv: buildWorkspaceActivityLogsCsv(fetched.rows, labels, translateSummary),
    filename: `${exportFilenameStem("activity")}.csv`,
    rowCount: fetched.rows.length,
    truncated: fetched.truncated,
  };
}

export async function exportMcpInteractionLogsCsv(
  supabase: SupabaseClient,
  organizationId: string,
  filters: McpInteractionLogFilters,
  labels: WorkspaceLogCsvLabels,
): Promise<
  | { ok: true; csv: string; filename: string; rowCount: number; truncated: boolean }
  | { ok: false; error: string }
> {
  const fetched = await fetchAllMcpInteractionLogs(supabase, organizationId, filters);
  if (!fetched.ok) {
    return fetched;
  }

  return {
    ok: true,
    csv: buildMcpInteractionLogsCsv(fetched.rows, labels),
    filename: `${exportFilenameStem("mcp")}.csv`,
    rowCount: fetched.rows.length,
    truncated: fetched.truncated,
  };
}
