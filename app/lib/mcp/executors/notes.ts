import { canUpdateRecord, canViewSchema } from "@/lib/api/api-permissions";
import { resolveObjectByApiName } from "@/lib/api/resolve-object-by-api-name";
import { getMcpExecutorContext } from "@/lib/mcp/context";
import { mcpErrorResult, mcpTextResult } from "@/lib/mcp/helpers";
import {
  createRecordNote,
  deleteRecordNote,
  isRecordNoteSource,
  listRecordNotes,
  queryRecordNotes,
  validateNoteScope,
  type RecordNoteItem,
  type RecordNoteSource,
} from "@/lib/operations/record-notes";

function serializeNote(note: RecordNoteItem) {
  return {
    id: note.id,
    objectSchemaId: note.schemaId,
    recordId: note.recordId,
    body: note.body,
    preview: note.preview,
    source: note.source,
    createdBy: note.createdBy,
    createdByName: note.createdByName,
    createdAt: note.createdAt,
    isSystem: note.isSystem,
  };
}

export async function mcpListNotes(objectApiName: string, recordId: string) {
  const ctx = getMcpExecutorContext();
  const resolved = await resolveObjectByApiName(ctx.supabase, ctx.orgId, objectApiName);
  if ("error" in resolved) {
    return mcpErrorResult("Object not found.");
  }
  if (!canViewSchema(ctx.capabilities, resolved.schema.id)) {
    return mcpErrorResult("Forbidden.");
  }
  const scope = await validateNoteScope(ctx.supabase, ctx.orgId, resolved.schema.id, recordId);
  if (!scope.ok) {
    return mcpErrorResult(scope.error);
  }
  const result = await listRecordNotes(ctx.supabase, {
    organizationId: ctx.orgId,
    schemaId: resolved.schema.id,
    recordId,
  });
  if (!result.ok) {
    return mcpErrorResult(result.error);
  }
  return mcpTextResult({ notes: result.notes.map(serializeNote) });
}

export async function mcpQueryNotes(input: {
  query?: string;
  objectApiName?: string;
  recordId?: string;
  limit?: number;
}) {
  const ctx = getMcpExecutorContext();
  if (!input.query?.trim() && !input.recordId) {
    return mcpErrorResult("query or recordId is required.");
  }
  let schemaId: string | undefined;
  if (input.objectApiName) {
    const resolved = await resolveObjectByApiName(ctx.supabase, ctx.orgId, input.objectApiName);
    if ("error" in resolved) {
      return mcpErrorResult("Object not found.");
    }
    if (!canViewSchema(ctx.capabilities, resolved.schema.id)) {
      return mcpErrorResult("Forbidden.");
    }
    schemaId = resolved.schema.id;
  }
  if (input.recordId && schemaId) {
    const scope = await validateNoteScope(ctx.supabase, ctx.orgId, schemaId, input.recordId);
    if (!scope.ok) {
      return mcpErrorResult(scope.error);
    }
  }

  let result = await queryRecordNotes(ctx.supabase, {
    organizationId: ctx.orgId,
    query: input.query,
    schemaId,
    recordId: input.recordId,
    limit: input.limit,
  });
  if (!result.ok) {
    return mcpErrorResult(result.error);
  }
  if (result.notes.length === 0 && input.recordId && input.query?.trim()) {
    result = await queryRecordNotes(ctx.supabase, {
      organizationId: ctx.orgId,
      query: "",
      schemaId,
      recordId: input.recordId,
      limit: input.limit,
    });
    if (!result.ok) {
      return mcpErrorResult(result.error);
    }
  }

  const visible = result.notes.filter((note) => canViewSchema(ctx.capabilities, note.schemaId));
  return mcpTextResult({ notes: visible.map(serializeNote) });
}

export async function mcpCreateNote(input: {
  objectApiName: string;
  recordId: string;
  body: string;
  source?: string;
}) {
  const ctx = getMcpExecutorContext();
  const resolved = await resolveObjectByApiName(ctx.supabase, ctx.orgId, input.objectApiName);
  if ("error" in resolved) {
    return mcpErrorResult("Object not found.");
  }
  if (!canUpdateRecord(ctx.capabilities, resolved.schema.id)) {
    return mcpErrorResult("You do not have permission to create notes on this object.");
  }
  const scope = await validateNoteScope(
    ctx.supabase,
    ctx.orgId,
    resolved.schema.id,
    input.recordId,
  );
  if (!scope.ok) {
    return mcpErrorResult(scope.error);
  }

  const source: RecordNoteSource = isRecordNoteSource(input.source) ? input.source : "mcp";
  const result = await createRecordNote(ctx.supabase, {
    organizationId: ctx.orgId,
    schemaId: resolved.schema.id,
    recordId: input.recordId,
    body: input.body,
    createdBy: source === "system" ? null : ctx.userId,
    source,
  });
  if (!result.ok) {
    return mcpErrorResult(result.error);
  }
  return mcpTextResult({ note: serializeNote(result.note) });
}

export async function mcpDeleteNote(input: { noteId: string; objectApiName?: string }) {
  const ctx = getMcpExecutorContext();
  const { data: row, error } = await ctx.supabase
    .from("record_notes")
    .select("id,schema_id,record_id")
    .eq("organization_id", ctx.orgId)
    .eq("id", input.noteId)
    .maybeSingle();

  if (error || !row) {
    return mcpErrorResult("Note not found.");
  }
  if (input.objectApiName) {
    const resolved = await resolveObjectByApiName(
      ctx.supabase,
      ctx.orgId,
      input.objectApiName,
    );
    if ("error" in resolved || resolved.schema.id !== row.schema_id) {
      return mcpErrorResult("Note not found.");
    }
  }
  if (!canUpdateRecord(ctx.capabilities, row.schema_id as string)) {
    return mcpErrorResult("Forbidden.");
  }

  const result = await deleteRecordNote(ctx.supabase, {
    organizationId: ctx.orgId,
    schemaId: row.schema_id as string,
    recordId: row.record_id as string,
    noteId: input.noteId,
  });
  if (!result.ok) {
    return mcpErrorResult(result.error);
  }
  return mcpTextResult({ deleted: true, noteId: input.noteId });
}
