import { beforeEach, describe, expect, it, vi } from "vitest";

import { FULL_PERMISSION_CAPABILITIES } from "@/lib/workspace/permission-profiles";
import { processInboundWebhookRequest } from "@/lib/workspace/process-inbound-webhook";
import type { ValidatedInboundWebhook } from "@/lib/workspace/inbound-webhooks";

const fromMock = vi.fn();
const createPilotRecordMock = vi.fn();
const updatePilotRecordMock = vi.fn();
const loadPilotSchemasMock = vi.fn();
const resolveWorkspaceActorUserIdMock = vi.fn();

vi.mock("@/lib/supabase/service-role", () => ({
  createServiceRoleClient: () => ({
    from: fromMock,
  }),
}));

vi.mock("@/lib/workspace/pilot-records", () => ({
  createPilotRecord: (...args: unknown[]) => createPilotRecordMock(...args),
  updatePilotRecord: (...args: unknown[]) => updatePilotRecordMock(...args),
  loadPilotSchemas: (...args: unknown[]) => loadPilotSchemasMock(...args),
}));

vi.mock("@/lib/workspace/workspace-actor", () => ({
  resolveWorkspaceActorUserId: (...args: unknown[]) => resolveWorkspaceActorUserIdMock(...args),
}));

const webhook: ValidatedInboundWebhook = {
  id: "in-1",
  organizationId: "org-1",
  name: "Inbound create",
  targetSchemaId: "schema-1",
  action: "create",
  matchFieldApiName: null,
  fieldMapping: {
    email: "customer.email",
    name: "customer.name",
  },
  permissionProfileId: "profile-1",
};

const schema = {
  id: "schema-1",
  name: "contacts",
  fields: [
    { id: "f1", apiName: "email", label: "Email", type: "email" as const },
    { id: "f2", apiName: "name", label: "Name", type: "text" as const },
  ],
};

describe("processInboundWebhookRequest", () => {
  beforeEach(() => {
    fromMock.mockReset();
    createPilotRecordMock.mockReset();
    updatePilotRecordMock.mockReset();
    loadPilotSchemasMock.mockReset();
    resolveWorkspaceActorUserIdMock.mockReset();

    resolveWorkspaceActorUserIdMock.mockResolvedValue("actor-1");
    loadPilotSchemasMock.mockResolvedValue({ schemas: [schema] });

    fromMock.mockImplementation((table: string) => {
      if (table === "permission_profiles") {
        return createMaybeSingleChain({
          permissions: FULL_PERMISSION_CAPABILITIES,
        });
      }
      return createInsertChain("log-inbound-1");
    });

    createPilotRecordMock.mockResolvedValue({
      ok: true,
      recordId: "rec-new",
    });
  });

  it("creates record from mapped inbound payload", async () => {
    const result = await processInboundWebhookRequest({
      webhook,
      payload: {
        customer: { email: "ada@example.com", name: "Ada" },
      },
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.status).toBe(201);
      expect(result.body).toEqual({ record_id: "rec-new", action: "created" });
    }

    expect(createPilotRecordMock).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        organizationId: "org-1",
        userId: "actor-1",
        schema,
        webhookContext: { source: "inbound", actorUserId: "actor-1" },
      }),
    );
  });

  it("fails when permission profile is missing", async () => {
    fromMock.mockImplementation((table: string) => {
      if (table === "permission_profiles") {
        return createMaybeSingleChain(null);
      }
      return createInsertChain("log-inbound-2");
    });

    const result = await processInboundWebhookRequest({
      webhook,
      payload: { customer: { email: "ada@example.com" } },
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.status).toBe(500);
      expect(result.error).toContain("Permission profile");
    }
  });

  it("fails update action when no matching record exists", async () => {
    fromMock.mockImplementation((table: string) => {
      if (table === "permission_profiles") {
        return createMaybeSingleChain({ permissions: FULL_PERMISSION_CAPABILITIES });
      }
      if (table === "custom_records") {
        return createSelectChain([]);
      }
      return createInsertChain("log-inbound-3");
    });

    const result = await processInboundWebhookRequest({
      webhook: {
        ...webhook,
        action: "update",
        matchFieldApiName: "email",
      },
      payload: { customer: { email: "missing@example.com", name: "Nobody" } },
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.status).toBe(400);
      expect(result.error).toContain("No matching record");
    }
  });
});

function createMaybeSingleChain<T>(data: T | null) {
  const chain: Record<string, unknown> = {};
  for (const method of ["select", "eq", "contains", "limit"]) {
    chain[method] = () => chain;
  }
  chain.maybeSingle = () => Promise.resolve({ data, error: null });
  chain.then = (onFulfilled: (v: { data: T[]; error: null }) => unknown) =>
    Promise.resolve({ data: data ? [data] : [], error: null }).then(onFulfilled);
  return chain;
}

function createSelectChain<T>(data: T[]) {
  const chain: Record<string, unknown> = {};
  for (const method of ["select", "eq", "contains", "limit"]) {
    chain[method] = () => chain;
  }
  chain.then = (onFulfilled: (v: { data: T[]; error: null }) => unknown) =>
    Promise.resolve({ data, error: null }).then(onFulfilled);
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
