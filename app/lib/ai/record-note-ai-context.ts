import "server-only";

import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { listRecordNotes } from "@/lib/operations/record-notes";

const NOTE_CONTEXT_CAP = 8;
const NOTE_BODY_CHARS = 600;

export type RecordNoteAiContext = {
  noteCount: number;
  notesPrompt: string;
};

export async function buildRecordNoteAiContext(input: {
  organizationId: string;
  schemaId: string;
  recordId: string;
}): Promise<RecordNoteAiContext> {
  const empty: RecordNoteAiContext = { noteCount: 0, notesPrompt: "" };
  try {
    const service = createServiceRoleClient();
    const result = await listRecordNotes(service, {
      organizationId: input.organizationId,
      schemaId: input.schemaId,
      recordId: input.recordId,
      limit: NOTE_CONTEXT_CAP,
    });
    if (!result.ok || result.notes.length === 0) {
      return empty;
    }

    const lines = result.notes.map((note) => {
      const author = note.isSystem ? "System" : (note.createdByName ?? "User");
      const body =
        note.body.length > NOTE_BODY_CHARS
          ? `${note.body.slice(0, NOTE_BODY_CHARS).trimEnd()}…`
          : note.body;
      return `- ${note.createdAt} · ${author} (${note.source}): ${body.replace(/\n/g, " ")}`;
    });

    return {
      noteCount: result.notes.length,
      notesPrompt: lines.join("\n"),
    };
  } catch (error) {
    console.error("[ai-context] note context unavailable", error);
    return empty;
  }
}
