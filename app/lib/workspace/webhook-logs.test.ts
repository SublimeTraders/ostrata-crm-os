import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";

import { listWebhookDeliveryLogs } from "@/lib/workspace/webhook-logs";

type LogRow = {
  id: string;
  direction: "outbound" | "inbound";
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
  status: "pending" | "success" | "failed";
  created_at: string;
};

const sampleRows: LogRow[] = [
  {
    id: "log-out",
    direction: "outbound",
    webhook_id: "wh-1",
    event_type: "record.created",
    schema_id: "schema-1",
    record_id: "rec-1",
    inbound_action: null,
    mapped_fields: null,
    source: "operations",
    request_payload: {},
    response_status: 200,
    response_body: "ok",
    error: null,
    attempt: 1,
    status: "success",
    created_at: "2026-06-20T10:00:00.000Z",
  },
  {
    id: "log-in",
    direction: "inbound",
    webhook_id: "wh-in",
    event_type: "inbound.received",
    schema_id: "schema-1",
    record_id: "rec-2",
    inbound_action: "created",
    mapped_fields: { email: "a@example.com" },
    source: "inbound",
    request_payload: { email: "a@example.com" },
    response_status: 201,
    response_body: '{"record_id":"rec-2"}',
    error: null,
    attempt: 1,
    status: "success",
    created_at: "2026-06-21T10:00:00.000Z",
  },
];

const webhookNames: Record<string, string> = {
  "wh-1": "Outbound hook",
  "wh-in": "Inbound hook",
};

function createFilteredSupabase(rows: LogRow[]) {
  const filters: Record<string, string> = {};
  let rangeFrom = 0;
  let rangeTo = 49;

  const logsChain: Record<string, unknown> = {};
  logsChain.select = () => logsChain;
  logsChain.eq = (_col: string, value: string) => {
    filters[_col] = value;
    return logsChain;
  };
  logsChain.gte = (_col: string, value: string) => {
    filters[`${_col}_gte`] = value;
    return logsChain;
  };
  logsChain.lte = (_col: string, value: string) => {
    filters[`${_col}_lte`] = value;
    return logsChain;
  };
  logsChain.order = () => logsChain;
  logsChain.range = (from: number, to: number) => {
    rangeFrom = from;
    rangeTo = to;
    return logsChain;
  };
  logsChain.then = (onFulfilled: (v: { data: LogRow[]; error: null; count: number }) => unknown) => {
    let filtered = [...rows];

    if (filters.organization_id) {
      filtered = filtered.filter(() => true);
    }
    if (filters.direction) {
      filtered = filtered.filter((row) => row.direction === filters.direction);
    }
    if (filters.status) {
      filtered = filtered.filter((row) => row.status === filters.status);
    }
    if (filters.webhook_id) {
      filtered = filtered.filter((row) => row.webhook_id === filters.webhook_id);
    }
    if (filters.event_type) {
      filtered = filtered.filter((row) => row.event_type === filters.event_type);
    }
    if (filters.created_at_gte) {
      filtered = filtered.filter((row) => row.created_at >= filters.created_at_gte);
    }
    if (filters.created_at_lte) {
      filtered = filtered.filter((row) => row.created_at <= filters.created_at_lte);
    }

    const paged = filtered.slice(rangeFrom, rangeTo + 1);
    return Promise.resolve({ data: paged, error: null, count: filtered.length }).then(onFulfilled);
  };

  const namesChain: Record<string, unknown> = {};
  let nameIds: string[] = [];
  namesChain.select = () => namesChain;
  namesChain.eq = () => namesChain;
  namesChain.in = (_col: string, ids: string[]) => {
    nameIds = ids;
    return namesChain;
  };
  namesChain.then = (onFulfilled: (v: { data: { id: string; name: string }[]; error: null }) => unknown) =>
    Promise.resolve({
      data: nameIds.map((id) => ({ id, name: webhookNames[id] ?? "Unknown" })),
      error: null,
    }).then(onFulfilled);

  return {
    from: vi.fn((table: string) => {
      if (
        table === "workspace_outbound_webhooks" ||
        table === "workspace_inbound_webhooks"
      ) {
        return namesChain;
      }
      return logsChain;
    }),
    _filters: filters,
  } as unknown as SupabaseClient & { _filters: Record<string, string> };
}

describe("listWebhookDeliveryLogs", () => {
  it("returns all rows without direction filter", async () => {
    const supabase = createFilteredSupabase(sampleRows);
    const result = await listWebhookDeliveryLogs(supabase, "org-1");

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.rows).toHaveLength(2);
      expect(result.total).toBe(2);
      expect(result.rows.find((row) => row.id === "log-out")?.webhookName).toBe(
        "Outbound hook",
      );
      expect(result.rows.find((row) => row.id === "log-in")?.webhookName).toBe(
        "Inbound hook",
      );
    }
  });

  it("filters by inbound direction", async () => {
    const supabase = createFilteredSupabase(sampleRows);
    const result = await listWebhookDeliveryLogs(supabase, "org-1", {
      direction: "inbound",
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.rows).toHaveLength(1);
      expect(result.rows[0]?.direction).toBe("inbound");
    }
  });

  it("filters by status and webhook id", async () => {
    const supabase = createFilteredSupabase(sampleRows);
    const result = await listWebhookDeliveryLogs(supabase, "org-1", {
      direction: "outbound",
      status: "success",
      webhookId: "wh-1",
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.rows).toHaveLength(1);
      expect(result.rows[0]?.webhookId).toBe("wh-1");
    }
  });

  it("filters by date range and event type", async () => {
    const supabase = createFilteredSupabase(sampleRows);
    const result = await listWebhookDeliveryLogs(supabase, "org-1", {
      dateFrom: "2026-06-21T00:00:00.000Z",
      dateTo: "2026-06-22T00:00:00.000Z",
      eventType: "inbound.received",
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.rows).toHaveLength(1);
      expect(result.rows[0]?.eventType).toBe("inbound.received");
    }
  });
});
