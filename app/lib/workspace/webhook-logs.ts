import type { SupabaseClient } from "@supabase/supabase-js";

import type {
  WebhookDeliveryDirection,
  WebhookDeliveryStatus,
} from "@/lib/workspace/webhook-types";

export type WebhookLogListItem = {
  id: string;
  direction: WebhookDeliveryDirection;
  webhookId: string | null;
  webhookName: string | null;
  eventType: string;
  schemaId: string | null;
  recordId: string | null;
  inboundAction: string | null;
  mappedFields: Record<string, string> | null;
  source: string | null;
  requestPayload: unknown;
  responseStatus: number | null;
  responseBody: string | null;
  error: string | null;
  attempt: number;
  status: WebhookDeliveryStatus;
  createdAt: string;
};

export type WebhookLogFilters = {
  direction?: WebhookDeliveryDirection | "all";
  status?: WebhookDeliveryStatus | "all";
  webhookId?: string | null;
  eventType?: string | null;
  dateFrom?: string | null;
  dateTo?: string | null;
  limit?: number;
  offset?: number;
};

type LogRow = {
  id: string;
  direction: WebhookDeliveryDirection;
  webhook_id: string | null;
  event_type: string;
  schema_id: string | null;
  record_id: string | null;
  inbound_action: string | null;
  mapped_fields: Record<string, string> | null;
  source: string | null;
  request_payload: unknown;
  response_status: number | null;
  response_body: string | null;
  error: string | null;
  attempt: number;
  status: WebhookDeliveryStatus;
  created_at: string;
};

async function loadWebhookNamesForLogs(
  supabase: SupabaseClient,
  organizationId: string,
  rows: LogRow[],
): Promise<Map<string, string>> {
  const names = new Map<string, string>();
  const outboundIds = [
    ...new Set(
      rows
        .filter((row) => row.direction === "outbound" && row.webhook_id)
        .map((row) => row.webhook_id as string),
    ),
  ];
  const inboundIds = [
    ...new Set(
      rows
        .filter((row) => row.direction === "inbound" && row.webhook_id)
        .map((row) => row.webhook_id as string),
    ),
  ];

  if (outboundIds.length) {
    const { data, error } = await supabase
      .from("workspace_outbound_webhooks")
      .select("id, name")
      .eq("organization_id", organizationId)
      .in("id", outboundIds);

    if (error) {
      console.error("[webhook-logs] outbound names", error);
    } else {
      for (const row of data ?? []) {
        names.set(row.id as string, row.name as string);
      }
    }
  }

  if (inboundIds.length) {
    const { data, error } = await supabase
      .from("workspace_inbound_webhooks")
      .select("id, name")
      .eq("organization_id", organizationId)
      .in("id", inboundIds);

    if (error) {
      console.error("[webhook-logs] inbound names", error);
    } else {
      for (const row of data ?? []) {
        names.set(row.id as string, row.name as string);
      }
    }
  }

  return names;
}

function mapLogRow(row: LogRow, webhookName: string | null = null): WebhookLogListItem {
  return {
    id: row.id,
    direction: row.direction,
    webhookId: row.webhook_id,
    webhookName,
    eventType: row.event_type,
    schemaId: row.schema_id,
    recordId: row.record_id,
    inboundAction: row.inbound_action,
    mappedFields: row.mapped_fields,
    source: row.source,
    requestPayload: row.request_payload,
    responseStatus: row.response_status,
    responseBody: row.response_body,
    error: row.error,
    attempt: row.attempt,
    status: row.status,
    createdAt: row.created_at,
  };
}

export async function listWebhookDeliveryLogs(
  supabase: SupabaseClient,
  organizationId: string,
  filters: WebhookLogFilters = {},
): Promise<{ ok: true; rows: WebhookLogListItem[]; total: number } | { ok: false; error: string }> {
  const limit = Math.min(Math.max(filters.limit ?? 50, 1), 100);
  const offset = Math.max(filters.offset ?? 0, 0);

  let query = supabase
    .from("workspace_webhook_delivery_logs")
    .select("*", { count: "exact" })
    .eq("organization_id", organizationId)
    .order("created_at", { ascending: false })
    .range(offset, offset + limit - 1);

  if (filters.direction && filters.direction !== "all") {
    query = query.eq("direction", filters.direction);
  }

  if (filters.status && filters.status !== "all") {
    query = query.eq("status", filters.status);
  }

  if (filters.webhookId) {
    query = query.eq("webhook_id", filters.webhookId);
  }

  if (filters.eventType) {
    query = query.eq("event_type", filters.eventType);
  }

  if (filters.dateFrom) {
    query = query.gte("created_at", filters.dateFrom);
  }

  if (filters.dateTo) {
    query = query.lte("created_at", filters.dateTo);
  }

  const { data, error, count } = await query;

  if (error) {
    console.error("[webhook-logs] list", error);
    return { ok: false, error: error.message };
  }

  const logRows = (data ?? []) as LogRow[];
  const webhookNames = await loadWebhookNamesForLogs(supabase, organizationId, logRows);

  return {
    ok: true,
    rows: logRows.map((row) =>
      mapLogRow(row, row.webhook_id ? (webhookNames.get(row.webhook_id) ?? null) : null),
    ),
    total: count ?? 0,
  };
}

export async function getWebhookDeliveryLogById(
  supabase: SupabaseClient,
  organizationId: string,
  logId: string,
): Promise<{ ok: true; row: WebhookLogListItem } | { ok: false; error: string }> {
  const { data, error } = await supabase
    .from("workspace_webhook_delivery_logs")
    .select("*")
    .eq("id", logId)
    .eq("organization_id", organizationId)
    .maybeSingle();

  if (error) {
    console.error("[webhook-logs] get", error);
    return { ok: false, error: error.message };
  }

  if (!data) {
    return { ok: false, error: "Log entry not found." };
  }

  const logRow = data as LogRow;
  const webhookNames = await loadWebhookNamesForLogs(supabase, organizationId, [logRow]);

  return {
    ok: true,
    row: mapLogRow(
      logRow,
      logRow.webhook_id ? (webhookNames.get(logRow.webhook_id) ?? null) : null,
    ),
  };
}
