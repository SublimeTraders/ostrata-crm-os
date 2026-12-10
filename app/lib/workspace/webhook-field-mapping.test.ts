import { describe, expect, it } from "vitest";

import { applyWebhookFieldMapping, resolveMatchFieldValue } from "@/lib/workspace/webhook-field-mapping";
import { matchesOutboundWebhook, type OutboundRow } from "@/lib/workspace/outbound-webhooks";

describe("webhook field mapping", () => {
  it("maps nested json paths to CRM fields", () => {
    const payload = {
      customer: { email: "a@example.com", name: "Ada" },
      amount: 42,
    };

    const mapped = applyWebhookFieldMapping(payload, {
      email: "customer.email",
      name: "customer.name",
      amount: "amount",
    });

    expect(mapped).toEqual({
      email: "a@example.com",
      name: "Ada",
      amount: "42",
    });
  });

  it("resolves match field from mapping", () => {
    const payload = { user: { id: "u1" } };
    const value = resolveMatchFieldValue(payload, { external_id: "user.id" }, "external_id");
    expect(value).toBe("u1");
  });
});

describe("outbound webhook matching", () => {
  const baseRow: OutboundRow = {
    id: "w1",
    organization_id: "org",
    name: "Test",
    url: "https://example.com/hook",
    schema_ids: ["schema-1"],
    events: ["created", "updated"],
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

  it("matches schema and event", () => {
    expect(
      matchesOutboundWebhook(baseRow, {
        schemaId: "schema-1",
        event: "created",
        source: "operations",
      }),
    ).toBe(true);
  });

  it("skips import when toggle is off", () => {
    expect(
      matchesOutboundWebhook(baseRow, {
        schemaId: "schema-1",
        event: "created",
        source: "import",
      }),
    ).toBe(false);
  });

  it("allows import when toggle is on", () => {
    expect(
      matchesOutboundWebhook(
        { ...baseRow, include_import_events: true },
        {
          schemaId: "schema-1",
          event: "created",
          source: "import",
        },
      ),
    ).toBe(true);
  });

  it("rejects disabled webhooks", () => {
    expect(
      matchesOutboundWebhook(
        { ...baseRow, enabled: false },
        { schemaId: "schema-1", event: "created", source: "operations" },
      ),
    ).toBe(false);
  });

  it("rejects unmatched schema ids", () => {
    expect(
      matchesOutboundWebhook(baseRow, {
        schemaId: "other-schema",
        event: "created",
        source: "operations",
      }),
    ).toBe(false);
  });

  it("rejects unmatched events", () => {
    expect(
      matchesOutboundWebhook(baseRow, {
        schemaId: "schema-1",
        event: "deleted",
        source: "operations",
      }),
    ).toBe(false);
  });
});
