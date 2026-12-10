import { beforeEach, describe, expect, it, vi } from "vitest";

const mockCreatePilotRecord = vi.fn();
const mockGetPilotRecord = vi.fn();
const mockListPilotRecords = vi.fn();
const mockGetMcpExecutorContext = vi.fn();
const mockListCustomObjectSchemasEnsuringDefaults = vi.fn();
const mockSearchRecordsAcrossSchemasWithContext = vi.fn();

vi.mock("@/lib/workspace/pilot-records", () => ({
  createPilotRecord: (...args: unknown[]) => mockCreatePilotRecord(...args),
  getPilotRecord: (...args: unknown[]) => mockGetPilotRecord(...args),
  deletePilotRecord: vi.fn(),
  listPilotRecords: (...args: unknown[]) => mockListPilotRecords(...args),
}));

vi.mock("@/lib/workspace/custom-object-schemas", () => ({
  listCustomObjectSchemasEnsuringDefaults: (...args: unknown[]) =>
    mockListCustomObjectSchemasEnsuringDefaults(...args),
}));

vi.mock("@/lib/operations/pilot-cross-schema-search", () => ({
  searchRecordsAcrossSchemasWithContext: (...args: unknown[]) =>
    mockSearchRecordsAcrossSchemasWithContext(...args),
}));

vi.mock("@/lib/mcp/context", () => ({
  getMcpExecutorContext: () => mockGetMcpExecutorContext(),
}));

vi.mock("@/lib/api/resolve-object-by-api-name", () => ({
  resolveObjectByApiName: vi.fn(async () => ({
    schema: {
      id: "schema-1",
      apiName: "contacts",
      fields: [{ name: "Name", apiName: "name", type: "text" }],
    },
  })),
}));

vi.mock("@/lib/api/api-permissions", () => ({
  canCreateRecord: () => true,
  canUpdateRecord: () => true,
  canDeleteRecord: () => true,
  canViewSchema: () => true,
  filterVisibleSchemas: (schemas: unknown[]) => schemas,
  serializeApiObject: (schema: unknown) => schema,
  serializeApiRecord: (record: unknown) => record,
  sanitizeRecordValues: (_schemaId: string, _fields: unknown, values: Record<string, string>) =>
    values,
}));

import { mcpCreateRecord, mcpSearchRecords } from "@/lib/mcp/executors/records";

const contactsSchema = {
  id: "schema-contacts",
  apiName: "contacts",
  name: "Contacts",
  fields: [{ name: "Name", apiName: "name", type: "text" }],
};

const dealsSchema = {
  id: "schema-deals",
  apiName: "deals",
  name: "Deals",
  fields: [{ name: "Name", apiName: "name", type: "text" }],
};

describe("mcpCreateRecord attribution", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetMcpExecutorContext.mockReturnValue({
      supabase: {},
      orgId: "org-1",
      userId: "member-user-42",
      capabilities: {},
    });
    mockCreatePilotRecord.mockResolvedValue({
      ok: true,
      recordId: "rec-1",
      recordName: "Test Contact",
    });
    mockGetPilotRecord.mockResolvedValue({
      ok: true,
      record: {
        id: "rec-1",
        name: "Test Contact",
        custom_data: {},
        created_at: "2026-01-01T00:00:00.000Z",
        updated_at: "2026-01-01T00:00:00.000Z",
      },
    });
  });

  it("passes connection owner userId to createPilotRecord", async () => {
    await mcpCreateRecord("contacts", { name: "Test Contact" });

    expect(mockCreatePilotRecord).toHaveBeenCalledWith(
      {},
      expect.objectContaining({
        organizationId: "org-1",
        userId: "member-user-42",
        webhookContext: { source: "mcp", actorUserId: "member-user-42" },
      }),
    );
  });
});

describe("mcpSearchRecords pagination and query", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetMcpExecutorContext.mockReturnValue({
      supabase: {},
      orgId: "org-1",
      userId: "member-user-42",
      capabilities: {},
    });
    mockListCustomObjectSchemasEnsuringDefaults.mockResolvedValue({
      data: [contactsSchema],
      error: null,
    });
    mockListPilotRecords.mockResolvedValue({
      ok: true,
      records: [{ id: "rec-1", name: "Ada" }],
      hasMore: true,
    });
  });

  it("maps query to text search and passes offset to listPilotRecords", async () => {
    const result = await mcpSearchRecords({
      object_name: "contacts",
      query: "Ada",
      offset: 25,
      limit: 10,
    });

    expect(mockListPilotRecords).toHaveBeenCalledWith(
      {},
      expect.objectContaining({
        organizationId: "org-1",
        schema: contactsSchema,
        limit: 10,
        offset: 25,
        filters: expect.objectContaining({
          textSearch: expect.objectContaining({
            phrases: ["Ada"],
          }),
        }),
      }),
    );

    const payload = JSON.parse(result.content[0]!.text);
    expect(payload).toMatchObject({
      count: 1,
      offset: 25,
      limit: 10,
      hasMore: true,
    });
  });

  it("returns pagination metadata for cross-schema search", async () => {
    mockListCustomObjectSchemasEnsuringDefaults.mockResolvedValue({
      data: [contactsSchema, dealsSchema],
      error: null,
    });

    mockSearchRecordsAcrossSchemasWithContext.mockResolvedValue({
      ok: true,
      count: 2,
      offset: 50,
      limit: 25,
      hasMore: true,
      filterDescription: null,
      meta: {
        records: [
          { id: "rec-1", name: "Ada", schemaId: contactsSchema.id, schemaName: "Contacts" },
        ],
      },
    });

    const result = await mcpSearchRecords({
      object_names: ["contacts", "deals"],
      offset: 50,
      limit: 25,
    });

    expect(mockSearchRecordsAcrossSchemasWithContext).toHaveBeenCalledWith(
      expect.objectContaining({
        limit: 25,
        offset: 50,
      }),
    );

    const payload = JSON.parse(result.content[0]!.text);
    expect(payload).toMatchObject({
      count: 2,
      offset: 50,
      limit: 25,
      hasMore: true,
    });
  });
});
