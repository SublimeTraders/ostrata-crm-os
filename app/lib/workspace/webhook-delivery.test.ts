import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { OutboundRow } from "@/lib/workspace/outbound-webhooks";
import {
  buildOutboundAuthHeaders,
  deliverOutboundWebhook,
  processPendingOutboundDeliveries,
  purgeOldWebhookDeliveryLogs,
} from "@/lib/workspace/webhook-delivery";
import { signWebhookPayloadHmac } from "@/lib/workspace/webhook-crypto";
import { WEBHOOK_USER_AGENT } from "@/lib/workspace/webhook-types";

const baseWebhook: OutboundRow = {
  id: "wh-1",
  organization_id: "org-1",
  name: "Test",
  url: "https://example.com/hook",
  schema_ids: ["schema-1"],
  events: ["created"],
  include_import_events: false,
  enabled: true,
  auth_mode: "header",
  auth_header_name: "X-OSTRATA-Webhook-Key",
  auth_header_value: "header-secret",
  auth_basic_username: null,
  auth_basic_password: null,
  signing_secret: null,
  created_at: "",
  updated_at: "",
};

const rpcMock = vi.fn();
const fromMock = vi.fn();

vi.mock("@/lib/supabase/service-role", () => ({
  createServiceRoleClient: () => ({
    rpc: rpcMock,
    from: fromMock,
  }),
}));

describe("buildOutboundAuthHeaders", () => {
  const payload = { type: "webhook.test" };
  const rawBody = JSON.stringify(payload);

  it("adds standard headers and header auth secret", () => {
    const headers = buildOutboundAuthHeaders(baseWebhook, rawBody, "webhook.test", "log-1");

    expect(headers["Content-Type"]).toBe("application/json");
    expect(headers["User-Agent"]).toBe(WEBHOOK_USER_AGENT);
    expect(headers["X-OSTRATA-Event"]).toBe("webhook.test");
    expect(headers["X-OSTRATA-Delivery"]).toBe("log-1");
    expect(headers["X-OSTRATA-Webhook-Key"]).toBe("header-secret");
  });

  it("adds Basic auth when configured", () => {
    const headers = buildOutboundAuthHeaders(
      {
        ...baseWebhook,
        auth_mode: "basic",
        auth_basic_username: "n8n",
        auth_basic_password: "secret",
      },
      rawBody,
      "webhook.test",
      "log-1",
    );

    expect(headers.Authorization).toBe(
      `Basic ${Buffer.from("n8n:secret", "utf8").toString("base64")}`,
    );
  });

  it("adds HMAC signature when configured", () => {
    const webhook = {
      ...baseWebhook,
      auth_mode: "hmac" as const,
      signing_secret: "hmac-key",
    };
    const headers = buildOutboundAuthHeaders(webhook, rawBody, "webhook.test", "log-1");

    expect(headers["X-OSTRATA-Signature"]).toBe(
      `sha256=${signWebhookPayloadHmac("hmac-key", rawBody)}`,
    );
  });
});

describe("purgeOldWebhookDeliveryLogs", () => {
  beforeEach(() => {
    rpcMock.mockReset();
    rpcMock.mockResolvedValue({ error: null });
  });

  it("calls purge rpc with 14 day cutoff", async () => {
    await purgeOldWebhookDeliveryLogs();

    expect(rpcMock).toHaveBeenCalledWith("purge_webhook_delivery_logs_older_than", {
      cutoff: "14 days",
    });
  });
});

describe("deliverOutboundWebhook", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    fromMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    fromMock.mockReturnValue(createUpdateChain());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("marks log success on 2xx response", async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => '{"received":true}',
    });

    const result = await deliverOutboundWebhook({
      webhook: baseWebhook,
      payload: { type: "webhook.test" },
      eventType: "webhook.test",
      logId: "log-1",
      organizationId: "org-1",
    });

    expect(result.ok).toBe(true);
    expect(result.status).toBe(200);
    expect(fromMock).toHaveBeenCalledWith("workspace_webhook_delivery_logs");
  });

  it("marks log failed on non-2xx response", async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 500,
      text: async () => "error",
    });

    const result = await deliverOutboundWebhook({
      webhook: baseWebhook,
      payload: { type: "webhook.test" },
      eventType: "webhook.test",
      logId: "log-2",
      organizationId: "org-1",
    });

    expect(result.ok).toBe(false);
    expect(result.status).toBe(500);
  });
});

describe("processPendingOutboundDeliveries", () => {
  const fetchMock = vi.fn();
  let insertedRetry: Record<string, unknown> | null;

  beforeEach(() => {
    rpcMock.mockReset();
    rpcMock.mockResolvedValue({ error: null });
    fromMock.mockReset();
    insertedRetry = null;
    fetchMock.mockResolvedValue({
      ok: false,
      status: 500,
      text: async () => "fail",
    });
    vi.stubGlobal("fetch", fetchMock);

    const pendingLog = {
      id: "log-pending",
      organization_id: "org-1",
      direction: "outbound",
      webhook_id: "wh-1",
      event_type: "record.created",
      schema_id: "schema-1",
      record_id: "rec-1",
      inbound_action: null,
      mapped_fields: null,
      source: "operations",
      request_payload: { type: "record.created" },
      response_status: null,
      response_body: null,
      error: null,
      attempt: 1,
      status: "pending",
      created_at: new Date().toISOString(),
    };

    fromMock.mockImplementation((table: string) => {
      if (table === "workspace_webhook_delivery_logs") {
        return createLogsTableChain(pendingLog, {
          onInsert: (payload) => {
            insertedRetry = payload as Record<string, unknown>;
          },
        });
      }
      if (table === "workspace_outbound_webhooks") {
        return createSelectChain([baseWebhook]);
      }
      return createUpdateChain();
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("queues retry when delivery fails under max attempts", async () => {
    await processPendingOutboundDeliveries(1);

    expect(insertedRetry).toMatchObject({
      organization_id: "org-1",
      direction: "outbound",
      webhook_id: "wh-1",
      event_type: "record.created",
      status: "pending",
      attempt: 2,
    });
  });
});


function createUpdateChain() {
  const chain: Record<string, unknown> = {};
  chain.update = () => chain;
  chain.eq = () => chain;
  chain.then = (onFulfilled: (v: { error: null }) => unknown) =>
    Promise.resolve({ error: null }).then(onFulfilled);
  return chain;
}

function createLogsTableChain<T extends Record<string, unknown>>(
  pendingLog: T,
  options?: { onInsert?: (payload: unknown) => void },
) {
  let updating = false;
  const chain: Record<string, unknown> = {};
  for (const method of ["select", "order", "limit"]) {
    chain[method] = () => chain;
  }
  chain.eq = () => {
    if (updating) {
      return {
        then: (onFulfilled: (v: { error: null }) => unknown) =>
          Promise.resolve({ error: null }).then(onFulfilled),
      };
    }
    return chain;
  };
  chain.insert = (payload: unknown) => {
    options?.onInsert?.(payload);
    return chain;
  };
  chain.update = () => {
    updating = true;
    return chain;
  };
  chain.then = (onFulfilled: (v: { data: T[]; error: null }) => unknown) =>
    Promise.resolve({ data: [pendingLog], error: null }).then(onFulfilled);
  chain.maybeSingle = () => Promise.resolve({ data: pendingLog, error: null });
  chain.single = () => Promise.resolve({ data: { id: "new-log-id" }, error: null });
  return chain;
}

function createSelectChain<T>(data: T[]) {
  const chain: Record<string, unknown> = {};
  for (const method of ["select", "eq", "order", "limit"]) {
    chain[method] = () => chain;
  }
  chain.then = (onFulfilled: (v: { data: T[]; error: null }) => unknown) =>
    Promise.resolve({ data, error: null }).then(onFulfilled);
  chain.maybeSingle = () => Promise.resolve({ data: data[0] ?? null, error: null });
  return chain;
}
