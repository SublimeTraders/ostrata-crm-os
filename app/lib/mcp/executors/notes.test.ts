import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockGetMcpExecutorContext,
  mockCreateRecordNote,
  mockValidateNoteScope,
  mockDeleteRecordNote,
  mockCanUpdateRecord,
  mockResolveObjectByApiName,
} = vi.hoisted(() => ({
  mockGetMcpExecutorContext: vi.fn(),
  mockCreateRecordNote: vi.fn(),
  mockValidateNoteScope: vi.fn(),
  mockDeleteRecordNote: vi.fn(),
  mockCanUpdateRecord: vi.fn(() => true),
  mockResolveObjectByApiName: vi.fn(async () => ({
    schema: {
      id: "schema-1",
      apiName: "contacts",
    },
  })),
}));

vi.mock("@/lib/mcp/context", () => ({
  getMcpExecutorContext: () => mockGetMcpExecutorContext(),
}));

vi.mock("@/lib/api/resolve-object-by-api-name", () => ({
  resolveObjectByApiName: mockResolveObjectByApiName,
}));

vi.mock("@/lib/api/api-permissions", () => ({
  canUpdateRecord: mockCanUpdateRecord,
  canViewSchema: () => true,
}));

vi.mock("@/lib/operations/record-notes", async () => {
  const actual = await vi.importActual<typeof import("@/lib/operations/record-notes")>(
    "@/lib/operations/record-notes",
  );
  return {
    ...actual,
    createRecordNote: mockCreateRecordNote,
    deleteRecordNote: mockDeleteRecordNote,
    validateNoteScope: mockValidateNoteScope,
  };
});

import { mcpCreateNote, mcpDeleteNote } from "@/lib/mcp/executors/notes";

describe("mcpCreateNote attribution", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetMcpExecutorContext.mockReturnValue({
      supabase: {},
      orgId: "org-1",
      userId: "member-user-42",
      capabilities: {},
    });
    mockValidateNoteScope.mockResolvedValue({ ok: true });
    mockCanUpdateRecord.mockReturnValue(true);
    mockCreateRecordNote.mockResolvedValue({
      ok: true,
      note: {
        id: "n1",
        schemaId: "schema-1",
        recordId: "rec-1",
        body: "Follow up Friday",
        preview: "Follow up Friday",
        source: "mcp",
        createdBy: "member-user-42",
        createdByName: "Elena",
        createdAt: "2026-08-18T00:00:00Z",
        isSystem: false,
      },
    });
  });

  it("uses connection owner and source mcp by default", async () => {
    await mcpCreateNote({
      objectApiName: "contacts",
      recordId: "rec-1",
      body: "Follow up Friday",
    });

    expect(mockCreateRecordNote).toHaveBeenCalledWith(
      {},
      expect.objectContaining({
        organizationId: "org-1",
        schemaId: "schema-1",
        recordId: "rec-1",
        createdBy: "member-user-42",
        source: "mcp",
      }),
    );
  });

  it("nulls createdBy when source is system", async () => {
    mockCreateRecordNote.mockResolvedValue({
      ok: true,
      note: {
        id: "n2",
        schemaId: "schema-1",
        recordId: "rec-1",
        body: "Meeting recap",
        preview: "Meeting recap",
        source: "system",
        createdBy: null,
        createdByName: null,
        createdAt: "2026-08-18T00:00:00Z",
        isSystem: true,
      },
    });

    await mcpCreateNote({
      objectApiName: "contacts",
      recordId: "rec-1",
      body: "Meeting recap",
      source: "system",
    });

    expect(mockCreateRecordNote).toHaveBeenCalledWith(
      {},
      expect.objectContaining({
        createdBy: null,
        source: "system",
      }),
    );
  });
});

function noteLookupClient(row: { id: string; schema_id: string; record_id: string } | null) {
  return {
    from() {
      return this;
    },
    select() {
      return this;
    },
    eq() {
      return this;
    },
    maybeSingle: async () => ({ data: row, error: null }),
  };
}

describe("mcpDeleteNote parent binding", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCanUpdateRecord.mockReturnValue(true);
    mockDeleteRecordNote.mockResolvedValue({ ok: true });
    mockResolveObjectByApiName.mockResolvedValue({
      schema: { id: "schema-1", apiName: "contacts" },
    });
    mockGetMcpExecutorContext.mockReturnValue({
      supabase: noteLookupClient({
        id: "n1",
        schema_id: "schema-1",
        record_id: "rec-1",
      }),
      orgId: "org-1",
      userId: "member-user-42",
      capabilities: {},
    });
  });

  it("deletes using schema_id and record_id from the loaded note", async () => {
    await mcpDeleteNote({ noteId: "n1" });
    expect(mockDeleteRecordNote).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        organizationId: "org-1",
        schemaId: "schema-1",
        recordId: "rec-1",
        noteId: "n1",
      }),
    );
  });

  it("404s when objectApiName does not match the note's object", async () => {
    mockResolveObjectByApiName.mockResolvedValue({
      schema: { id: "schema-other", apiName: "companies" },
    });
    const result = await mcpDeleteNote({
      noteId: "n1",
      objectApiName: "companies",
    });
    expect(result).toMatchObject({ isError: true });
    expect(mockDeleteRecordNote).not.toHaveBeenCalled();
  });
});
