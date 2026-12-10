import { describe, expect, it } from "vitest";

import {
  deleteRecordNote,
  escapeIlikePattern,
  firstLinePreview,
  mapNoteRow,
  noteIsSystem,
  queryRecordNotes,
  sanitizeNoteBody,
} from "@/lib/operations/record-notes";

describe("record-notes helpers", () => {
  it("takes the first line as preview", () => {
    expect(firstLinePreview("Hello world\nSecond line")).toBe("Hello world");
  });

  it("truncates long first lines", () => {
    const long = "a".repeat(200);
    const preview = firstLinePreview(long);
    expect(preview.endsWith("…")).toBe(true);
    expect(preview.length).toBeLessThanOrEqual(140);
  });

  it("rejects empty note bodies", () => {
    expect(sanitizeNoteBody("   ").ok).toBe(false);
    expect(sanitizeNoteBody("  keep me  ").ok).toBe(true);
  });

  it("escapes ilike wildcards", () => {
    expect(escapeIlikePattern("100%_done")).toBe("100\\%\\_done");
  });

  it("treats system source and missing author as system", () => {
    expect(noteIsSystem("system", "user-1")).toBe(true);
    expect(noteIsSystem("user", null)).toBe(true);
    expect(noteIsSystem("mcp", "user-1")).toBe(false);
  });

  it("maps author name unless system", () => {
    const names = new Map([["u1", "Elena Stan"]]);
    const userNote = mapNoteRow(
      {
        id: "n1",
        organization_id: "o1",
        schema_id: "s1",
        record_id: "r1",
        body: "Line one\nLine two",
        created_by: "u1",
        source: "user",
        created_at: "2026-08-18T00:00:00Z",
      },
      names,
    );
    expect(userNote.preview).toBe("Line one");
    expect(userNote.createdByName).toBe("Elena Stan");
    expect(userNote.isSystem).toBe(false);

    const systemNote = mapNoteRow(
      {
        id: "n2",
        organization_id: "o1",
        schema_id: "s1",
        record_id: "r1",
        body: "Meeting recap",
        created_by: "u1",
        source: "system",
        created_at: "2026-08-18T00:00:00Z",
      },
      names,
    );
    expect(systemNote.isSystem).toBe(true);
    expect(systemNote.createdByName).toBe(null);
  });
});

function mockDeleteClient() {
  const filters: Record<string, string> = {};
  const client = {
    from(table: string) {
      expect(table).toBe("record_notes");
      return this;
    },
    delete() {
      return this;
    },
    eq(column: string, value: string) {
      filters[column] = value;
      return this;
    },
    select() {
      return this;
    },
    async maybeSingle() {
      return { data: { id: filters.id }, error: null };
    },
  };
  return { client, filters };
}

describe("deleteRecordNote parent binding", () => {
  it("always filters by schema_id", async () => {
    const { client, filters } = mockDeleteClient();
    const result = await deleteRecordNote(client as never, {
      organizationId: "org-1",
      noteId: "note-1",
      schemaId: "schema-contacts",
    });
    expect(result).toEqual({ ok: true });
    expect(filters).toMatchObject({
      id: "note-1",
      organization_id: "org-1",
      schema_id: "schema-contacts",
    });
    expect(filters).not.toHaveProperty("record_id");
  });

  it("also filters by record_id when provided", async () => {
    const { client, filters } = mockDeleteClient();
    await deleteRecordNote(client as never, {
      organizationId: "org-1",
      noteId: "note-1",
      schemaId: "schema-contacts",
      recordId: "rec-1",
    });
    expect(filters).toMatchObject({
      schema_id: "schema-contacts",
      record_id: "rec-1",
    });
  });
});

describe("queryRecordNotes", () => {
  it("requires search text or record_id", async () => {
    const result = await queryRecordNotes({} as never, {
      organizationId: "org-1",
      query: "  ",
    });
    expect(result).toEqual({
      ok: false,
      error: "Search text or record_id is required.",
    });
  });
});
