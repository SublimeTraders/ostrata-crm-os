import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { sendOutboundWebhookTest } from "@/lib/workspace/webhook-events";
import type { OutboundRow } from "@/lib/workspace/outbound-webhooks";

const fromMock = vi.fn();
const fetchMock = vi.fn();

vi.mock("@/lib/supabase/service-role", () => ({
  createServiceRoleClient: () => ({
    from: fromMock,
  }),
}));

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
  auth_header_value: "secret",
  auth_basic_username: null,
  auth_basic_password: null,
  signing_secret: null,
  created_at: "",
  updated_at: "",
};

describe("sendOutboundWebhookTest", () => {
  beforeEach(() => {
    fetchMock.mockReset();
    fromMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);

    fromMock.mockImplementation((table: string) => {
      if (table === "workspace_outbound_webhooks") {
        return createMaybeSingleChain(baseWebhook);
      }
      return createInsertChain("log-test-1");
    });

    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => '{"ok":true}',
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("creates pending log and delivers test payload", async () => {
    const payload = { type: "webhook.test", workspace_id: "org-1" };
    const result = await sendOutboundWebhookTest({
      organizationId: "org-1",
      webhookId: "wh-1",
      payload,
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.logId).toBe("log-test-1");
    }
    expect(fetchMock).toHaveBeenCalledWith(
      "https://example.com/hook",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify(payload),
      }),
    );
  });

  it("returns error when webhook is missing", async () => {
    fromMock.mockImplementation(() => createMaybeSingleChain(null));

    const result = await sendOutboundWebhookTest({
      organizationId: "org-1",
      webhookId: "missing",
      payload: { type: "webhook.test" },
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBe("Webhook not found.");
    }
  });

  it("returns error when subscriber responds with failure", async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 502,
      text: async () => "bad gateway",
    });

    const result = await sendOutboundWebhookTest({
      organizationId: "org-1",
      webhookId: "wh-1",
      payload: { type: "webhook.test" },
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContain("502");
    }
  });
});

function createMaybeSingleChain<T>(data: T | null) {
  const chain: Record<string, unknown> = {};
  for (const method of ["select", "eq"]) {
    chain[method] = () => chain;
  }
  chain.maybeSingle = () => Promise.resolve({ data, error: null });
  return chain;
}

function createInsertChain(logId: string) {
  const chain: Record<string, unknown> = {};
  chain.insert = () => chain;
  chain.select = () => chain;
  chain.single = () => Promise.resolve({ data: { id: logId }, error: null });
  chain.update = () => chain;
  chain.eq = () => chain;
  chain.then = (onFulfilled: (v: { error: null }) => unknown) =>
    Promise.resolve({ error: null }).then(onFulfilled);
  return chain;
}
