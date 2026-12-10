import { z } from "zod";

import { canUpdateRecord } from "@/lib/api/api-permissions";
import { apiActorUserId } from "@/lib/api/resolve-object-by-api-name";
import {
  apiBadRequest,
  apiForbidden,
  apiInternal,
  apiJson,
  apiNotFound,
} from "@/lib/api/responses";
import type { ApiHandlerContext } from "@/lib/api/with-api-auth";
import { readJsonBody } from "@/lib/api/with-api-auth";
import { loadViewableObject } from "@/lib/api/v1/load-viewable-object";
import {
  createRecordNote,
  deleteRecordNote,
  isRecordNoteSource,
  listRecordNotes,
  validateNoteScope,
  type RecordNoteItem,
  type RecordNoteSource,
} from "@/lib/operations/record-notes";

const createNoteBodySchema = z.object({
  body: z.string(),
  source: z.enum(["user", "system", "mcp", "api"]).optional(),
});

function assertLoaded<T extends { supabase: unknown; schema: unknown }>(
  loaded: T | Response,
): loaded is T {
  return !(loaded instanceof Response);
}

function serializeNote(note: RecordNoteItem) {
  return {
    id: note.id,
    body: note.body,
    preview: note.preview,
    source: note.source,
    createdBy: note.createdBy,
    createdByName: note.createdByName,
    createdAt: note.createdAt,
    isSystem: note.isSystem,
  };
}

async function loadNoteParent(
  ctx: ApiHandlerContext,
  objectApiName: string,
  recordId: string,
) {
  const loaded = await loadViewableObject(ctx, objectApiName);
  if (!assertLoaded(loaded)) {
    return loaded;
  }
  const scope = await validateNoteScope(
    loaded.supabase,
    ctx.auth.orgId,
    loaded.schema.id,
    recordId,
  );
  if (!scope.ok) {
    return apiNotFound(scope.error);
  }
  return loaded;
}

export async function handleListNotes(
  ctx: ApiHandlerContext,
  objectApiName: string,
  recordId: string,
) {
  const loaded = await loadNoteParent(ctx, objectApiName, recordId);
  if (!assertLoaded(loaded)) {
    return loaded;
  }

  const result = await listRecordNotes(loaded.supabase, {
    organizationId: ctx.auth.orgId,
    schemaId: loaded.schema.id,
    recordId,
  });
  if (!result.ok) {
    return apiInternal(result.error);
  }
  return apiJson({ notes: result.notes.map(serializeNote) });
}

export async function handleCreateNote(
  ctx: ApiHandlerContext,
  objectApiName: string,
  recordId: string,
) {
  const loaded = await loadNoteParent(ctx, objectApiName, recordId);
  if (!assertLoaded(loaded)) {
    return loaded;
  }
  if (!canUpdateRecord(ctx.auth.capabilities, loaded.schema.id)) {
    return apiForbidden("This API key cannot create notes on this object.");
  }

  const body = await readJsonBody<unknown>(ctx.request);
  const parsed = createNoteBodySchema.safeParse(body);
  if (!parsed.success) {
    return apiBadRequest(parsed.error.errors[0]?.message ?? "Invalid request body.");
  }

  const source: RecordNoteSource =
    parsed.data.source && isRecordNoteSource(parsed.data.source) ? parsed.data.source : "api";

  const result = await createRecordNote(loaded.supabase, {
    organizationId: ctx.auth.orgId,
    schemaId: loaded.schema.id,
    recordId,
    body: parsed.data.body,
    createdBy: source === "system" ? null : apiActorUserId(ctx.auth),
    source,
  });
  if (!result.ok) {
    return apiBadRequest(result.error);
  }
  return apiJson({ note: serializeNote(result.note) }, { status: 201 });
}

export async function handleDeleteNote(
  ctx: ApiHandlerContext,
  objectApiName: string,
  recordId: string,
  noteId: string,
) {
  const loaded = await loadNoteParent(ctx, objectApiName, recordId);
  if (!assertLoaded(loaded)) {
    return loaded;
  }
  if (!canUpdateRecord(ctx.auth.capabilities, loaded.schema.id)) {
    return apiForbidden("This API key cannot delete notes on this object.");
  }

  const result = await deleteRecordNote(loaded.supabase, {
    organizationId: ctx.auth.orgId,
    schemaId: loaded.schema.id,
    recordId,
    noteId,
  });
  if (!result.ok) {
    if (result.notFound) {
      return apiNotFound(result.error);
    }
    return apiInternal(result.error);
  }
  return apiJson({ deleted: true, noteId });
}
