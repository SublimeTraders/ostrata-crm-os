import { beforeEach, describe, expect, it, vi } from "vitest";

const mockLoadViewableObject = vi.fn();
const mockCanUpdateRecord = vi.fn();
const mockValidateNoteScope = vi.fn();
const mockDeleteRecordNote = vi.fn();

vi.mock("@/lib/api/v1/load-viewable-object", () => ({
  loadViewableObject: (...args: unknown[]) => mockLoadViewableObject(...args),
}));

vi.mock("@/lib/api/api-permissions", () => ({
  canUpdateRecord: (...args: unknown[]) => mockCanUpdateRecord(...args),
}));

vi.mock("@/lib/operations/record-notes", async () => {
  const actual = await vi.importActual<typeof import("@/lib/operations/record-notes")>(
    "@/lib/operations/record-notes",
  );
  return {
    ...actual,
    validateNoteScope: (...args: unknown[]) => mockValidateNoteScope(...args),
    deleteRecordNote: (...args: unknown[]) => mockDeleteRecordNote(...args),
  };
});

import { handleDeleteNote } from "@/lib/api/v1/handlers/notes";

const schema = {
  id: "schema-contacts",
  apiName: "contacts",
  name: "Contacts",
  fields: [],
};

describe("handleDeleteNote", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockLoadViewableObject.mockResolvedValue({
      supabase: { client: "svc" },
      schema,
    });
    mockValidateNoteScope.mockResolvedValue({ ok: true });
    mockCanUpdateRecord.mockReturnValue(true);
    mockDeleteRecordNote.mockResolvedValue({ ok: true });
  });

  it("returns 403 when the key cannot update the parent object", async () => {
    mockCanUpdateRecord.mockReturnValue(false);

    const response = await handleDeleteNote(
      {
        request: new Request("https://app.example.com/api/v1/objects/contacts/records/rec-1/notes/note-1", {
          method: "DELETE",
        }),
        auth: { orgId: "org-1", capabilities: {} },
      } as never,
      "contacts",
      "rec-1",
      "note-1",
    );

    expect(response.status).toBe(403);
    expect(mockDeleteRecordNote).not.toHaveBeenCalled();
  });

  it("deletes only when the note belongs to the URL object and record", async () => {
    const response = await handleDeleteNote(
      {
        request: new Request("https://app.example.com/api/v1/objects/contacts/records/rec-1/notes/note-1", {
          method: "DELETE",
        }),
        auth: { orgId: "org-1", capabilities: {} },
      } as never,
      "contacts",
      "rec-1",
      "note-1",
    );

    expect(mockDeleteRecordNote).toHaveBeenCalledWith(
      { client: "svc" },
      {
        organizationId: "org-1",
        schemaId: "schema-contacts",
        recordId: "rec-1",
        noteId: "note-1",
      },
    );
    expect(response.status).toBe(200);
  });

  it("returns 404 when the note is not on that record", async () => {
    mockDeleteRecordNote.mockResolvedValue({
      ok: false,
      error: "Note not found.",
      notFound: true,
    });

    const response = await handleDeleteNote(
      {
        request: new Request("https://app.example.com/api/v1/objects/contacts/records/rec-1/notes/note-1", {
          method: "DELETE",
        }),
        auth: { orgId: "org-1", capabilities: {} },
      } as never,
      "contacts",
      "rec-1",
      "note-1",
    );

    expect(response.status).toBe(404);
  });
});
