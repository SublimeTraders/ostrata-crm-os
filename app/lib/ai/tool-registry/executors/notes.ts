import { z } from "zod";

import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { assertCanUpdateRecord } from "@/lib/operations/member-record-permissions";
import {
  createRecordNote,
  queryRecordNotes,
  validateNoteScope,
} from "@/lib/operations/record-notes";
import type { ToolExecuteResult, ToolRegistryContext } from "@/lib/ai/tool-registry/types";
import { getMemberPermissionCapabilities } from "@/lib/workspace/member-permissions";

export const queryNotesInputSchema = z.object({
  query: z
    .string()
    .max(80)
    .optional()
    .describe(
      "Optional text to search inside note bodies. Omit when listing all notes on a record — never put the person/company name here.",
    ),
  object_name: z.string().optional().describe("Limit to one object (display or apiName)"),
  record_id: z.string().uuid().optional().describe("Limit to one record UUID"),
  limit: z.number().int().min(1).max(50).optional(),
});

export const createNoteInputSchema = z.object({
  object_name: z
    .string()
    .describe("Object type of the record that owns the note (display name or apiName, e.g. Contacts)"),
  record_id: z
    .string()
    .uuid()
    .describe("UUID of the existing record. Resolve with search_records first — never invent an id."),
  body: z
    .string()
    .min(1)
    .max(32768)
    .describe(
      "Actual timeline note text to save. Write the summary itself — never paste the user's request (e.g. not 'un résumé des echanges dans les mails').",
    ),
});

function resolveSchema(
  ctx: ToolRegistryContext,
  objectName: string | undefined,
) {
  if (!objectName?.trim()) {
    return null;
  }
  const needle = objectName.trim().toLowerCase();
  const schemas = ctx.allSchemas?.length ? ctx.allSchemas : ctx.schemas;
  return (
    schemas.find((item) => item.apiName.toLowerCase() === needle) ??
    schemas.find((item) => item.name.toLowerCase() === needle) ??
    null
  );
}

export async function executeQueryNotes(
  ctx: ToolRegistryContext,
  args: unknown,
): Promise<ToolExecuteResult> {
  const parsed = queryNotesInputSchema.safeParse(args);
  if (!parsed.success) {
    return {
      ok: false,
      result: { error: "Invalid arguments", issues: parsed.error.issues },
      error: "Invalid arguments for query_notes",
    };
  }
  if (!parsed.data.query?.trim() && !parsed.data.record_id) {
    const error =
      ctx.locale === "fr"
        ? "Fournissez record_id pour lister les notes, ou query pour chercher dans le texte."
        : "Provide record_id to list notes, or query to search note text.";
    return { ok: false, result: { error }, error };
  }

  const schema = resolveSchema(ctx, parsed.data.object_name);
  if (parsed.data.object_name && !schema) {
    return { ok: false, result: { error: "Object not found." }, error: "Object not found." };
  }
  if (schema && !ctx.schemas.some((item) => item.id === schema.id)) {
    return { ok: false, result: { error: "Forbidden." }, error: "Forbidden." };
  }

  const service = createServiceRoleClient();
  if (schema && parsed.data.record_id) {
    const scope = await validateNoteScope(
      service,
      ctx.organizationId,
      schema.id,
      parsed.data.record_id,
    );
    if (!scope.ok) {
      return { ok: false, result: { error: scope.error }, error: scope.error };
    }
  }

  const queryText = parsed.data.query?.trim() ?? "";
  let result = await queryRecordNotes(service, {
    organizationId: ctx.organizationId,
    query: queryText,
    schemaId: schema?.id,
    recordId: parsed.data.record_id,
    limit: parsed.data.limit,
  });
  if (!result.ok) {
    return { ok: false, result: { error: result.error }, error: result.error };
  }

  // Listing notes ON a record: if a body-text search of the person's name
  // returned nothing, fall back to all notes on that record_id.
  if (
    result.notes.length === 0 &&
    parsed.data.record_id &&
    queryText
  ) {
    result = await queryRecordNotes(service, {
      organizationId: ctx.organizationId,
      query: "",
      schemaId: schema?.id,
      recordId: parsed.data.record_id,
      limit: parsed.data.limit,
    });
    if (!result.ok) {
      return { ok: false, result: { error: result.error }, error: result.error };
    }
  }

  const visible = result.notes.filter((note) =>
    ctx.schemas.some((item) => item.id === note.schemaId),
  );
  const retryHint =
    visible.length === 0 && queryText && !parsed.data.record_id
      ? ctx.locale === "fr"
        ? " Si vous voulez les notes d'une personne, trouvez l'enregistrement puis appelez query_notes avec record_id (sans query)."
        : " If you meant notes on a person, resolve the record then call query_notes with record_id (omit query)."
      : "";
  const message =
    (ctx.locale === "fr"
      ? `${visible.length} note(s) trouvée(s).`
      : `${visible.length} note(s) found.`) + retryHint;

  return {
    ok: true,
    result: {
      notes: visible.map((note) => ({
        id: note.id,
        record_id: note.recordId,
        schema_id: note.schemaId,
        preview: note.preview,
        body: note.body,
        source: note.source,
        created_by_name: note.isSystem ? "System" : note.createdByName,
        created_at: note.createdAt,
        is_system: note.isSystem,
      })),
      message,
    },
    userMessage: message,
  };
}

export async function executeCreateNote(
  ctx: ToolRegistryContext,
  args: unknown,
): Promise<ToolExecuteResult> {
  const parsed = createNoteInputSchema.safeParse(args);
  if (!parsed.success) {
    return {
      ok: false,
      result: { error: "Invalid arguments", issues: parsed.error.issues },
      error: "Invalid arguments for create_note",
    };
  }
  if (!ctx.canUpdate) {
    const error =
      ctx.locale === "fr"
        ? "Vous n’avez pas la permission de créer des notes."
        : "You do not have permission to create notes.";
    return { ok: false, result: { error }, error };
  }

  const schema = resolveSchema(ctx, parsed.data.object_name);
  if (!schema) {
    return { ok: false, result: { error: "Object not found." }, error: "Object not found." };
  }
  if (!ctx.schemas.some((item) => item.id === schema.id)) {
    return { ok: false, result: { error: "Forbidden." }, error: "Forbidden." };
  }

  const service = createServiceRoleClient();
  const capabilities = await getMemberPermissionCapabilities(
    service,
    ctx.organizationId,
    ctx.userId,
  );
  const denied = assertCanUpdateRecord(capabilities, schema.id, ctx.locale);
  if (denied) {
    return { ok: false, result: { error: denied }, error: denied };
  }
  const scope = await validateNoteScope(
    service,
    ctx.organizationId,
    schema.id,
    parsed.data.record_id,
  );
  if (!scope.ok) {
    return { ok: false, result: { error: scope.error }, error: scope.error };
  }

  const result = await createRecordNote(service, {
    organizationId: ctx.organizationId,
    schemaId: schema.id,
    recordId: parsed.data.record_id,
    body: parsed.data.body,
    createdBy: ctx.userId,
    source: "user",
  });
  if (!result.ok) {
    return { ok: false, result: { error: result.error }, error: result.error };
  }

  const message =
    ctx.locale === "fr" ? "Note créée." : "Note created.";
  return {
    ok: true,
    result: { note_id: result.note.id, message },
    userMessage: message,
  };
}
