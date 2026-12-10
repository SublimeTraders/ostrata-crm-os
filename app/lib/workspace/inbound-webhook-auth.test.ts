import { beforeEach, describe, expect, it, vi } from "vitest";

import { hashWebhookToken } from "@/lib/workspace/webhook-crypto";
import { validateInboundWebhookToken } from "@/lib/workspace/inbound-webhooks";

const fromMock = vi.fn();

vi.mock("@/lib/supabase/service-role", () => ({
  createServiceRoleClient: () => ({
    from: fromMock,
  }),
}));

describe("validateInboundWebhookToken", () => {
  const token = "whk_test_inbound_token_value";
  const tokenPrefix = token.slice(0, 12);
  const tokenHash = hashWebhookToken(token);

  beforeEach(() => {
    fromMock.mockReset();
  });

  it("returns webhook config when token hash matches", async () => {
    fromMock.mockReturnValue(
      createMaybeSingleChain({
        id: "in-1",
        organization_id: "org-1",
        name: "Inbound",
        token_hash: tokenHash,
        target_schema_id: "schema-1",
        action: "create",
        match_field_api_name: null,
        field_mapping: { email: "email" },
        permission_profile_id: "profile-1",
        enabled: true,
      }),
    );

    const result = await validateInboundWebhookToken("in-1", token);

    expect(result).toEqual({
      id: "in-1",
      organizationId: "org-1",
      name: "Inbound",
      targetSchemaId: "schema-1",
      action: "create",
      matchFieldApiName: null,
      fieldMapping: { email: "email" },
      permissionProfileId: "profile-1",
    });
    expect(fromMock).toHaveBeenCalledWith("workspace_inbound_webhooks");
  });

  it("rejects invalid token prefix format", async () => {
    const result = await validateInboundWebhookToken("in-1", "bad-token");
    expect(result).toBeNull();
    expect(fromMock).not.toHaveBeenCalled();
  });

  it("rejects when stored hash does not match", async () => {
    fromMock.mockReturnValue(
      createMaybeSingleChain({
        id: "in-1",
        organization_id: "org-1",
        name: "Inbound",
        token_hash: "deadbeef",
        target_schema_id: "schema-1",
        action: "create",
        match_field_api_name: null,
        field_mapping: {},
        permission_profile_id: "profile-1",
        enabled: true,
      }),
    );

    const result = await validateInboundWebhookToken("in-1", token);
    expect(result).toBeNull();
  });

  it("rejects when webhook row is missing", async () => {
    fromMock.mockReturnValue(createMaybeSingleChain(null));

    const result = await validateInboundWebhookToken("missing", token);
    expect(result).toBeNull();
  });

  void tokenPrefix;
});

function createMaybeSingleChain<T>(data: T | null) {
  const chain: Record<string, unknown> = {};
  for (const method of ["select", "eq"]) {
    chain[method] = () => chain;
  }
  chain.maybeSingle = () => Promise.resolve({ data, error: null });
  return chain;
}
