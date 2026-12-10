import { beforeEach, describe, expect, it, vi } from "vitest";

const mockGetMemberPermissionCapabilities = vi.fn();
const mockValidateNoteScope = vi.fn();
const mockCreateRecordNote = vi.fn();
const mockQueryRecordNotes = vi.fn();

vi.mock("@/lib/supabase/service-role", () => ({
  createServiceRoleClient: () => ({}),
}));

vi.mock("@/lib/workspace/member-permissions", () => ({
  getMemberPermissionCapabilities: (...args: unknown[]) =>
    mockGetMemberPermissionCapabilities(...args),
}));

vi.mock("@/lib/operations/record-notes", async () => {
  const actual = await vi.importActual<typeof import("@/lib/operations/record-notes")>(
    "@/lib/operations/record-notes",
  );
  return {
    ...actual,
    validateNoteScope: (...args: unknown[]) => mockValidateNoteScope(...args),
    createRecordNote: (...args: unknown[]) => mockCreateRecordNote(...args),
    queryRecordNotes: (...args: unknown[]) => mockQueryRecordNotes(...args),
  };
});

import { executeCreateNote, executeQueryNotes } from "@/lib/ai/tool-registry/executors/notes";
import type { ToolRegistryContext } from "@/lib/ai/tool-registry/types";
import { DEFAULT_MEMBER_CAPABILITIES } from "@/lib/workspace/permission-profiles";

const contacts = {
  id: "schema-contacts",
  name: "Contacts",
  apiName: "contacts",
  createdBy: null,
  updatedBy: null,
  createdAt: null,
  updatedAt: null,
  isDefault: true,
  attachmentsEnabled: true,
  fields: [],
};

const companies = {
  ...contacts,
  id: "schema-companies",
  name: "Companies",
  apiName: "companies",
};

function ctx(overrides: Partial<ToolRegistryContext> = {}): ToolRegistryContext {
  return {
    organizationId: "org-1",
    userId: "user-1",
    schemas: [contacts, companies],
    locale: "en",
    mode: "chat",
    canCreate: true,
    canUpdate: true,
    canDelete: true,
    ...overrides,
  };
}

describe("executeCreateNote permissions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockValidateNoteScope.mockResolvedValue({ ok: true });
    mockCreateRecordNote.mockResolvedValue({
      ok: true,
      note: { id: "n1" },
    });
    mockGetMemberPermissionCapabilities.mockResolvedValue(DEFAULT_MEMBER_CAPABILITIES);
  });

  it("denies create when the target object is view-only", async () => {
    mockGetMemberPermissionCapabilities.mockResolvedValue({
      ...DEFAULT_MEMBER_CAPABILITIES,
      objects: {
        "schema-contacts": { view: true, create: false, update: false, delete: false },
      },
    });

    const result = await executeCreateNote(ctx(), {
      object_name: "contacts",
      record_id: "11111111-1111-4111-8111-111111111111",
      body: "Follow up Friday",
    });

    expect(result.ok).toBe(false);
    expect(String(result.error)).toMatch(/permission to update/i);
    expect(mockCreateRecordNote).not.toHaveBeenCalled();
  });

  it("creates when the member can update that object", async () => {
    const result = await executeCreateNote(ctx(), {
      object_name: "contacts",
      record_id: "11111111-1111-4111-8111-111111111111",
      body: "Follow up Friday",
    });

    expect(result.ok).toBe(true);
    expect(mockCreateRecordNote).toHaveBeenCalledWith(
      {},
      expect.objectContaining({
        schemaId: "schema-contacts",
        recordId: "11111111-1111-4111-8111-111111111111",
        source: "user",
      }),
    );
  });
});

const SAMPLE_NOTE = {
  id: "n1",
  schemaId: "schema-contacts",
  recordId: "11111111-1111-4111-8111-111111111111",
  preview: "10 seats",
  body: "After the meeting today we were discussing the potential onboarding for 10 seats.",
  source: "user",
  createdByName: "andrei",
  createdAt: "2026-08-18T00:00:00Z",
  isSystem: false,
};

describe("executeQueryNotes listing", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockValidateNoteScope.mockResolvedValue({ ok: true });
    mockQueryRecordNotes.mockResolvedValue({ ok: true, notes: [SAMPLE_NOTE] });
  });

  it("lists all notes on a record when query is omitted", async () => {
    const result = await executeQueryNotes(ctx(), {
      object_name: "contacts",
      record_id: "11111111-1111-4111-8111-111111111111",
    });

    expect(result.ok).toBe(true);
    expect(mockQueryRecordNotes).toHaveBeenCalledWith(
      {},
      expect.objectContaining({
        query: "",
        recordId: "11111111-1111-4111-8111-111111111111",
        schemaId: "schema-contacts",
      }),
    );
    expect((result.result as { notes: unknown[] }).notes).toHaveLength(1);
  });

  it("falls back to listing when a body search on that record returns nothing", async () => {
    mockQueryRecordNotes
      .mockResolvedValueOnce({ ok: true, notes: [] })
      .mockResolvedValueOnce({ ok: true, notes: [SAMPLE_NOTE] });

    const result = await executeQueryNotes(ctx(), {
      object_name: "contacts",
      record_id: "11111111-1111-4111-8111-111111111111",
      query: "Sarah Chen",
    });

    expect(result.ok).toBe(true);
    expect(mockQueryRecordNotes).toHaveBeenCalledTimes(2);
    expect(mockQueryRecordNotes.mock.calls[1]?.[1]).toMatchObject({ query: "" });
    expect((result.result as { notes: unknown[] }).notes).toHaveLength(1);
  });

  it("hints to pass record_id when a name-only body search finds nothing", async () => {
    mockQueryRecordNotes.mockResolvedValue({ ok: true, notes: [] });

    const result = await executeQueryNotes(ctx(), { query: "Sarah Chen" });

    expect(result.ok).toBe(true);
    expect(String(result.userMessage)).toMatch(/record_id/i);
  });
});
