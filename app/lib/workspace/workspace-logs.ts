import type { SupabaseClient } from "@supabase/supabase-js";

import { parseSlashInput } from "@/lib/operations/parse-slash";
import type { WebhookEventSource } from "@/lib/workspace/webhook-types";

export const WORKSPACE_LOG_RETENTION_DAYS = 14;

export const WORKSPACE_ACTIVITY_CATEGORY = {
  CRUD: "crud",
  CHAT: "chat",
  SCHEMA: "schema",
  INTEGRATION: "integration",
} as const;

export type WorkspaceActivityCategory =
  (typeof WORKSPACE_ACTIVITY_CATEGORY)[keyof typeof WORKSPACE_ACTIVITY_CATEGORY];

export const WORKSPACE_ACTIVITY_ACTION = {
  RECORD_CREATE: "record.create",
  RECORD_UPDATE: "record.update",
  RECORD_DELETE: "record.delete",
  RECORD_READ: "record.read",
  PILOT_TURN: "pilot.turn",
} as const;

export type WorkspaceActivityAction =
  (typeof WORKSPACE_ACTIVITY_ACTION)[keyof typeof WORKSPACE_ACTIVITY_ACTION];

export type WorkspaceActivityLogListItem = {
  id: string;
  userId: string | null;
  userDisplayName: string | null;
  category: WorkspaceActivityCategory;
  action: string;
  source: WebhookEventSource;
  metadata: Record<string, unknown>;
  createdAt: string;
};

export type McpInteractionLogListItem = {
  id: string;
  userId: string | null;
  userDisplayName: string | null;
  connectionId: string | null;
  connectionName: string;
  toolName: string;
  status: "success" | "error";
  durationMs: number | null;
  error: string | null;
  inputSummary: Record<string, unknown>;
  createdAt: string;
};

export type WorkspaceActivityLogFilters = {
  category?: WorkspaceActivityCategory | "all";
  action?: string | null;
  source?: WebhookEventSource | "all";
  userId?: string | null;
  dateFrom?: string | null;
  dateTo?: string | null;
  limit?: number;
  offset?: number;
  cursorCreatedAt?: string | null;
  cursorId?: string | null;
};

export type McpInteractionLogFilters = {
  toolName?: string | null;
  status?: "success" | "error" | "all";
  userId?: string | null;
  connectionId?: string | null;
  dateFrom?: string | null;
  dateTo?: string | null;
  limit?: number;
  offset?: number;
  cursorCreatedAt?: string | null;
  cursorId?: string | null;
};

const METADATA_MAX_BYTES = 2048;
const METADATA_MAX_STRING = 200;
const METADATA_MAX_ARRAY = 10;
const ERROR_MAX_LENGTH = 500;

const MCP_MUTATION_TOOLS = new Set([
  "create_record",
  "update_record",
  "delete_record",
  "create_object",
  "update_object",
  "delete_object",
  "add_field",
  "update_field",
  "remove_field",
  "create_import_job",
  "run_import_job",
  "upload_attachment",
  "delete_attachment",
]);

const MCP_TARGETED_READ_TOOLS = new Set(["get_record", "describe_object", "get_import_job"]);

const MCP_HIGH_VOLUME_READ_TOOLS = new Set([
  "list_objects",
  "search_records",
  "list_import_jobs",
  "list_attachments",
  "list_related_records",
  "validate_import_job",
]);

type ActivityRow = {
  id: string;
  user_id: string | null;
  category: WorkspaceActivityCategory;
  action: string;
  source: WebhookEventSource;
  metadata: Record<string, unknown>;
  created_at: string;
};

type McpRow = {
  id: string;
  user_id: string | null;
  connection_id: string | null;
  connection_name: string;
  tool_name: string;
  status: "success" | "error";
  duration_ms: number | null;
  error: string | null;
  input_summary: Record<string, unknown>;
  created_at: string;
};

export function trimWorkspaceLogMetadata(
  metadata: Record<string, unknown>,
): Record<string, unknown> {
  const result: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(metadata)) {
    if (value === undefined || value === null) {
      continue;
    }

    if (typeof value === "string") {
      result[key] = value.length > METADATA_MAX_STRING ? value.slice(0, METADATA_MAX_STRING) : value;
      continue;
    }

    if (typeof value === "number" || typeof value === "boolean") {
      result[key] = value;
      continue;
    }

    if (Array.isArray(value)) {
      const trimmed = value.slice(0, METADATA_MAX_ARRAY).map((item) => {
        if (item && typeof item === "object" && !Array.isArray(item)) {
          return trimWorkspaceLogMetadata(item as Record<string, unknown>);
        }
        if (typeof item === "string") {
          return item.length > METADATA_MAX_STRING ? item.slice(0, METADATA_MAX_STRING) : item;
        }
        return item;
      });
      result[key] = trimmed;
      continue;
    }

    if (typeof value === "object") {
      result[key] = trimWorkspaceLogMetadata(value as Record<string, unknown>);
    }
  }

  const serialized = JSON.stringify(result);
  if (serialized.length <= METADATA_MAX_BYTES) {
    return result;
  }

  return { summary: serialized.slice(0, METADATA_MAX_STRING) };
}

function truncateError(error: string | null | undefined): string | null {
  if (!error?.trim()) {
    return null;
  }
  const trimmed = error.trim();
  return trimmed.length > ERROR_MAX_LENGTH ? trimmed.slice(0, ERROR_MAX_LENGTH) : trimmed;
}

function pickString(input: Record<string, unknown>, ...keys: string[]): string | undefined {
  for (const key of keys) {
    const value = input[key];
    if (typeof value === "string" && value.trim()) {
      return value.trim();
    }
  }
  return undefined;
}

function pickNumber(input: Record<string, unknown>, ...keys: string[]): number | undefined {
  for (const key of keys) {
    const value = input[key];
    if (typeof value === "number" && Number.isFinite(value)) {
      return value;
    }
  }
  return undefined;
}

export function summarizeMcpToolInput(
  toolName: string,
  input: Record<string, unknown>,
): Record<string, unknown> {
  if (MCP_MUTATION_TOOLS.has(toolName)) {
    const summary: Record<string, unknown> = { tool: toolName };
    const objectApiName = pickString(input, "objectApiName", "object_api_name", "object_name");
    const recordId = pickString(input, "recordId", "record_id", "jobId", "job_id", "attachmentId", "attachment_id");
    const name = pickString(input, "name", "apiName");
    if (objectApiName) summary.objectApiName = objectApiName;
    if (recordId) summary.recordId = recordId;
    if (name) summary.name = name;
    return trimWorkspaceLogMetadata(summary);
  }

  if (MCP_TARGETED_READ_TOOLS.has(toolName)) {
    const summary: Record<string, unknown> = { tool: toolName };
    const objectApiName = pickString(input, "objectApiName", "object_api_name");
    const recordId = pickString(input, "recordId", "record_id", "jobId", "job_id");
    if (objectApiName) summary.objectApiName = objectApiName;
    if (recordId) summary.recordId = recordId;
    return trimWorkspaceLogMetadata(summary);
  }

  if (MCP_HIGH_VOLUME_READ_TOOLS.has(toolName)) {
    const summary: Record<string, unknown> = { tool: toolName };
    const objectApiName =
      pickString(input, "objectApiName", "object_api_name", "object_name") ??
      (Array.isArray(input.object_names) ? (input.object_names as string[]).slice(0, 3) : undefined);
    const limit = pickNumber(input, "limit");
    const offset = pickNumber(input, "offset");
    const query = pickString(input, "query");
    if (objectApiName) {
      summary.objectApiName = objectApiName;
    }
    if (limit != null) {
      summary.limit = limit;
    }
    if (offset != null) {
      summary.offset = offset;
    }
    if (query) {
      summary.query = query.slice(0, 40);
    }
    return trimWorkspaceLogMetadata(summary);
  }

  return trimWorkspaceLogMetadata({ tool: toolName });
}

/** Inclusive local-calendar start for `<input type="date">` values (YYYY-MM-DD). */
export function workspaceLogDateFromIso(date: string): string {
  const [year, month, day] = date.split("-").map((part) => Number(part));
  if (!year || !month || !day) {
    return new Date(date).toISOString();
  }
  return new Date(year, month - 1, day, 0, 0, 0, 0).toISOString();
}

/** Inclusive local-calendar end for `<input type="date">` values (YYYY-MM-DD). */
export function workspaceLogDateToIso(date: string): string {
  const [year, month, day] = date.split("-").map((part) => Number(part));
  if (!year || !month || !day) {
    return new Date(`${date}T23:59:59.999Z`).toISOString();
  }
  return new Date(year, month - 1, day, 23, 59, 59, 999).toISOString();
}

export function buildPilotTurnQueryMetadata(userText: string): {
  slashCommand?: string;
  slashArgs?: string;
  userQuery?: string;
} {
  const trimmedText = userText.trim();
  if (!trimmedText) {
    return {};
  }

  const slash = parseSlashInput(trimmedText);
  if (slash) {
    return {
      slashCommand: slash.command,
      slashArgs: slash.args || undefined,
      userQuery: slash.args.trim() || undefined,
    };
  }

  return {
    userQuery: trimmedText,
  };
}

export type WorkspaceActivitySummaryKey =
  | "created"
  | "updated"
  | "updatedWithFields"
  | "deleted"
  | "pilotSlash"
  | "pilotSlashNoQuery"
  | "pilotSlashWithTools"
  | "pilotNl"
  | "pilotNlWithTools"
  | "pilotTurn"
  | "pilotTurnNoChannel"
  | "pilotTurnWithTools";

export function formatMcpInteractionSummary(inputSummary: Record<string, unknown>): string {
  const objectApiName = inputSummary.objectApiName;
  const recordId = inputSummary.recordId;
  const limit = inputSummary.limit;
  const parts: string[] = [];
  if (typeof objectApiName === "string") {
    parts.push(objectApiName);
  }
  if (Array.isArray(objectApiName)) {
    parts.push(objectApiName.join(", "));
  }
  if (typeof recordId === "string") {
    parts.push(recordId);
  }
  if (typeof limit === "number") {
    parts.push(`limit ${limit}`);
  }
  return parts.length ? parts.join(" · ") : "—";
}

export function formatWorkspaceActivitySummary(
  action: string,
  metadata: Record<string, unknown>,
  translate: (key: WorkspaceActivitySummaryKey, values?: Record<string, string>) => string,
): string {
  const objectApiName =
    typeof metadata.objectApiName === "string" ? metadata.objectApiName : null;
  const recordId = typeof metadata.recordId === "string" ? metadata.recordId : null;
  const recordName =
    typeof metadata.recordName === "string" && metadata.recordName.trim()
      ? metadata.recordName.trim()
      : null;
  const changedFields = Array.isArray(metadata.changedFields)
    ? metadata.changedFields.filter((field): field is string => typeof field === "string")
    : [];
  const operation =
    typeof metadata.operation === "string"
      ? metadata.operation
      : action === "record.create"
        ? "create"
        : action === "record.update"
          ? "update"
          : action === "record.delete"
            ? "delete"
            : null;

  if (objectApiName && operation) {
    const target = recordName ?? recordId ?? objectApiName;
    if (operation === "create") {
      return translate("created", { object: objectApiName, target });
    }
    if (operation === "update") {
      if (changedFields.length > 0) {
        return translate("updatedWithFields", {
          object: objectApiName,
          fields: changedFields.join(", "),
          target,
        });
      }
      return translate("updated", { object: objectApiName, target });
    }
    if (operation === "delete") {
      return translate("deleted", { object: objectApiName, target });
    }
  }

  const turnKind = typeof metadata.turnKind === "string" ? metadata.turnKind : null;
  const channel = typeof metadata.channel === "string" ? metadata.channel : null;
  const slashCommand =
    typeof metadata.slashCommand === "string" ? metadata.slashCommand : null;
  const userQuery =
    typeof metadata.userQuery === "string" && metadata.userQuery.trim()
      ? metadata.userQuery.trim()
      : typeof metadata.slashArgs === "string" && metadata.slashArgs.trim()
        ? metadata.slashArgs.trim()
        : null;
  const tools = Array.isArray(metadata.tools)
    ? metadata.tools.filter((tool): tool is string => typeof tool === "string")
    : [];

  if (slashCommand || userQuery || turnKind) {
    if (slashCommand) {
      const command = `/${slashCommand}`;
      if (userQuery && tools.length > 0) {
        return translate("pilotSlashWithTools", {
          command,
          query: userQuery,
          tools: tools.join(", "),
        });
      }
      if (userQuery) {
        return translate("pilotSlash", { command, query: userQuery });
      }
      return translate("pilotSlashNoQuery", { command });
    }

    if (userQuery) {
      if (tools.length > 0) {
        return translate("pilotNlWithTools", { query: userQuery, tools: tools.join(", ") });
      }
      return translate("pilotNl", { query: userQuery });
    }

    if (turnKind) {
      if (tools.length > 0) {
        return translate("pilotTurnWithTools", {
          kind: turnKind,
          channel: channel ?? "—",
          tools: tools.join(", "),
        });
      }
      return channel
        ? translate("pilotTurn", { kind: turnKind, channel })
        : translate("pilotTurnNoChannel", { kind: turnKind });
    }
  }

  return "—";
}

export async function logWorkspaceActivity(
  service: SupabaseClient,
  entry: {
    organizationId: string;
    userId: string | null;
    category: WorkspaceActivityCategory;
    action: string;
    source: WebhookEventSource;
    metadata?: Record<string, unknown>;
  },
): Promise<void> {
  const { error } = await service.from("workspace_activity_logs").insert({
    organization_id: entry.organizationId,
    user_id: entry.userId,
    category: entry.category,
    action: entry.action,
    source: entry.source,
    metadata: trimWorkspaceLogMetadata(entry.metadata ?? {}),
  });

  if (error) {
    throw error;
  }
}

export async function logMcpInteraction(
  service: SupabaseClient,
  entry: {
    organizationId: string;
    userId: string;
    connectionId: string;
    connectionName: string;
    toolName: string;
    status: "success" | "error";
    durationMs?: number | null;
    error?: string | null;
    inputSummary?: Record<string, unknown>;
  },
): Promise<void> {
  const { error } = await service.from("workspace_mcp_interaction_logs").insert({
    organization_id: entry.organizationId,
    user_id: entry.userId,
    connection_id: entry.connectionId,
    connection_name: entry.connectionName,
    tool_name: entry.toolName,
    status: entry.status,
    duration_ms: entry.durationMs ?? null,
    error: truncateError(entry.error),
    input_summary: trimWorkspaceLogMetadata(entry.inputSummary ?? {}),
  });

  if (error) {
    throw error;
  }
}

async function loadMemberDisplayNames(
  supabase: SupabaseClient,
  organizationId: string,
  userIds: string[],
): Promise<Map<string, string>> {
  const names = new Map<string, string>();
  const unique = [...new Set(userIds.filter(Boolean))];
  if (!unique.length) {
    return names;
  }

  const { data, error } = await supabase
    .from("organization_members")
    .select("user_id, first_name, last_name, username")
    .eq("organization_id", organizationId)
    .in("user_id", unique);

  if (error) {
    console.error("[workspace-logs] member names", error);
    return names;
  }

  for (const row of data ?? []) {
    const first = (row.first_name as string | null)?.trim() ?? "";
    const last = (row.last_name as string | null)?.trim() ?? "";
    const full = `${first} ${last}`.trim();
    const username = (row.username as string | null)?.trim() ?? "";
    names.set(row.user_id as string, full || username || "Member");
  }

  return names;
}

async function loadRecordDisplayNames(
  supabase: SupabaseClient,
  organizationId: string,
  recordIds: string[],
): Promise<Map<string, string>> {
  const names = new Map<string, string>();
  const unique = [...new Set(recordIds.filter(Boolean))];
  if (!unique.length) {
    return names;
  }

  const { data, error } = await supabase
    .from("custom_records")
    .select("id, name")
    .eq("org_id", organizationId)
    .in("id", unique);

  if (error) {
    console.error("[workspace-logs] record names", error);
    return names;
  }

  for (const row of data ?? []) {
    const name = (row.name as string | null)?.trim();
    if (name) {
      names.set(row.id as string, name);
    }
  }

  return names;
}

function enrichActivityMetadata(
  metadata: Record<string, unknown>,
  recordNames: Map<string, string>,
): Record<string, unknown> {
  if (typeof metadata.recordName === "string" && metadata.recordName.trim()) {
    return metadata;
  }

  const recordId = typeof metadata.recordId === "string" ? metadata.recordId : null;
  if (!recordId) {
    return metadata;
  }

  const resolvedName = recordNames.get(recordId);
  if (!resolvedName) {
    return metadata;
  }

  return { ...metadata, recordName: resolvedName };
}

function mapActivityRow(
  row: ActivityRow,
  userDisplayName: string | null,
): WorkspaceActivityLogListItem {
  return {
    id: row.id,
    userId: row.user_id,
    userDisplayName,
    category: row.category,
    action: row.action,
    source: row.source,
    metadata: row.metadata ?? {},
    createdAt: row.created_at,
  };
}

function mapMcpRow(row: McpRow, userDisplayName: string | null): McpInteractionLogListItem {
  return {
    id: row.id,
    userId: row.user_id,
    userDisplayName,
    connectionId: row.connection_id,
    connectionName: row.connection_name,
    toolName: row.tool_name,
    status: row.status,
    durationMs: row.duration_ms,
    error: row.error,
    inputSummary: row.input_summary ?? {},
    createdAt: row.created_at,
  };
}

export async function listWorkspaceActivityLogs(
  supabase: SupabaseClient,
  organizationId: string,
  filters: WorkspaceActivityLogFilters = {},
): Promise<
  { ok: true; rows: WorkspaceActivityLogListItem[]; total: number } | { ok: false; error: string }
> {
  const limit = Math.min(Math.max(filters.limit ?? 50, 1), 100);
  const offset = Math.max(filters.offset ?? 0, 0);

  let query = supabase
    .from("workspace_activity_logs")
    .select("*", { count: "exact" })
    .eq("organization_id", organizationId)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false });

  if (filters.cursorCreatedAt && filters.cursorId) {
    query = query.or(
      `created_at.lt.${filters.cursorCreatedAt},and(created_at.eq.${filters.cursorCreatedAt},id.lt.${filters.cursorId})`,
    );
  } else {
    query = query.range(offset, offset + limit - 1);
  }

  if (filters.category && filters.category !== "all") {
    query = query.eq("category", filters.category);
  }
  if (filters.action) {
    query = query.eq("action", filters.action);
  }
  if (filters.source && filters.source !== "all") {
    query = query.eq("source", filters.source);
  }
  if (filters.userId) {
    query = query.eq("user_id", filters.userId);
  }
  if (filters.dateFrom) {
    query = query.gte("created_at", filters.dateFrom);
  }
  if (filters.dateTo) {
    query = query.lte("created_at", filters.dateTo);
  }

  if (filters.cursorCreatedAt && filters.cursorId) {
    query = query.limit(limit);
  }

  const { data, error, count } = await query;

  if (error) {
    console.error("[workspace-logs] list activity", error);
    return { ok: false, error: error.message };
  }

  const rows = (data ?? []) as ActivityRow[];
  const userIds = rows.map((row) => row.user_id).filter((id): id is string => Boolean(id));
  const recordIds = rows
    .map((row) => {
      const id = row.metadata?.recordId;
      return typeof id === "string" ? id : null;
    })
    .filter((id): id is string => Boolean(id));
  const [displayNames, recordNames] = await Promise.all([
    loadMemberDisplayNames(supabase, organizationId, userIds),
    loadRecordDisplayNames(supabase, organizationId, recordIds),
  ]);

  return {
    ok: true,
    rows: rows.map((row) =>
      mapActivityRow(
        {
          ...row,
          metadata: enrichActivityMetadata(row.metadata ?? {}, recordNames),
        },
        row.user_id ? (displayNames.get(row.user_id) ?? null) : null,
      ),
    ),
    total: count ?? 0,
  };
}

export async function listMcpInteractionLogs(
  supabase: SupabaseClient,
  organizationId: string,
  filters: McpInteractionLogFilters = {},
): Promise<
  { ok: true; rows: McpInteractionLogListItem[]; total: number } | { ok: false; error: string }
> {
  const limit = Math.min(Math.max(filters.limit ?? 50, 1), 100);
  const offset = Math.max(filters.offset ?? 0, 0);

  let query = supabase
    .from("workspace_mcp_interaction_logs")
    .select("*", { count: "exact" })
    .eq("organization_id", organizationId)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false });

  if (filters.cursorCreatedAt && filters.cursorId) {
    query = query.or(
      `created_at.lt.${filters.cursorCreatedAt},and(created_at.eq.${filters.cursorCreatedAt},id.lt.${filters.cursorId})`,
    );
    query = query.limit(limit);
  } else {
    query = query.range(offset, offset + limit - 1);
  }

  if (filters.toolName) {
    query = query.eq("tool_name", filters.toolName);
  }
  if (filters.status && filters.status !== "all") {
    query = query.eq("status", filters.status);
  }
  if (filters.userId) {
    query = query.eq("user_id", filters.userId);
  }
  if (filters.connectionId) {
    query = query.eq("connection_id", filters.connectionId);
  }
  if (filters.dateFrom) {
    query = query.gte("created_at", filters.dateFrom);
  }
  if (filters.dateTo) {
    query = query.lte("created_at", filters.dateTo);
  }

  const { data, error, count } = await query;

  if (error) {
    console.error("[workspace-logs] list mcp", error);
    return { ok: false, error: error.message };
  }

  const rows = (data ?? []) as McpRow[];
  const userIds = rows.map((row) => row.user_id).filter((id): id is string => Boolean(id));
  const displayNames = await loadMemberDisplayNames(supabase, organizationId, userIds);

  return {
    ok: true,
    rows: rows.map((row) =>
      mapMcpRow(row, row.user_id ? (displayNames.get(row.user_id) ?? null) : null),
    ),
    total: count ?? 0,
  };
}

export async function getWorkspaceActivityLogById(
  supabase: SupabaseClient,
  organizationId: string,
  logId: string,
): Promise<{ ok: true; row: WorkspaceActivityLogListItem } | { ok: false; error: string }> {
  const { data, error } = await supabase
    .from("workspace_activity_logs")
    .select("*")
    .eq("id", logId)
    .eq("organization_id", organizationId)
    .maybeSingle();

  if (error) {
    return { ok: false, error: error.message };
  }
  if (!data) {
    return { ok: false, error: "Log entry not found." };
  }

  const row = data as ActivityRow;
  const recordId =
    typeof row.metadata?.recordId === "string" ? row.metadata.recordId : null;
  const [names, recordNames] = await Promise.all([
    row.user_id
      ? loadMemberDisplayNames(supabase, organizationId, [row.user_id])
      : Promise.resolve(new Map<string, string>()),
    recordId
      ? loadRecordDisplayNames(supabase, organizationId, [recordId])
      : Promise.resolve(new Map<string, string>()),
  ]);

  return {
    ok: true,
    row: mapActivityRow(
      {
        ...row,
        metadata: enrichActivityMetadata(row.metadata ?? {}, recordNames),
      },
      row.user_id ? (names.get(row.user_id) ?? null) : null,
    ),
  };
}

export async function getMcpInteractionLogById(
  supabase: SupabaseClient,
  organizationId: string,
  logId: string,
): Promise<{ ok: true; row: McpInteractionLogListItem } | { ok: false; error: string }> {
  const { data, error } = await supabase
    .from("workspace_mcp_interaction_logs")
    .select("*")
    .eq("id", logId)
    .eq("organization_id", organizationId)
    .maybeSingle();

  if (error) {
    return { ok: false, error: error.message };
  }
  if (!data) {
    return { ok: false, error: "Log entry not found." };
  }

  const row = data as McpRow;
  const names = row.user_id
    ? await loadMemberDisplayNames(supabase, organizationId, [row.user_id])
    : new Map<string, string>();

  return {
    ok: true,
    row: mapMcpRow(row, row.user_id ? (names.get(row.user_id) ?? null) : null),
  };
}

export async function purgeWorkspaceLogs(): Promise<{
  activityDeleted: number;
  mcpDeleted: number;
}> {
  const { createServiceRoleClient } = await import("@/lib/supabase/service-role");
  const service = createServiceRoleClient();

  const [activityResult, mcpResult] = await Promise.all([
    service.rpc("purge_workspace_activity_logs_older_than", {
      cutoff: `${WORKSPACE_LOG_RETENTION_DAYS} days`,
    }),
    service.rpc("purge_workspace_mcp_interaction_logs_older_than", {
      cutoff: `${WORKSPACE_LOG_RETENTION_DAYS} days`,
    }),
  ]);

  if (activityResult.error) {
    console.error("[workspace-logs] purge activity", activityResult.error);
  }
  if (mcpResult.error) {
    console.error("[workspace-logs] purge mcp", mcpResult.error);
  }

  return {
    activityDeleted: (activityResult.data as number | null) ?? 0,
    mcpDeleted: (mcpResult.data as number | null) ?? 0,
  };
}
