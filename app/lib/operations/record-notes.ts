import type { SupabaseClient } from "@supabase/supabase-js";

import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { requireWorkspaceMembership } from "@/lib/workspace/membership";

export const RECORD_NOTE_MAX_CHARS = 32_768;
export const RECORD_NOTE_QUERY_MAX = 80;
export const RECORD_NOTE_LIST_MAX = 100;
export const RECORD_NOTE_SOURCES = ["user", "system", "mcp", "api"] as const;

export type RecordNoteSource = (typeof RECORD_NOTE_SOURCES)[number];

export type RecordNoteItem = {
  id: string;
  organizationId: string;
  schemaId: string;
  recordId: string;
  body: string;
  preview: string;
  createdBy: string | null;
  createdByName: string | null;
  source: RecordNoteSource;
  createdAt: string;
  isSystem: boolean;
};

export type RecordNoteActor = {
  membership: Awaited<ReturnType<typeof requireWorkspaceMembership>>;
  user: { id: string };
  userClient: Awaited<ReturnType<typeof createClient>>;
  service: ReturnType<typeof createServiceRoleClient>;
};

type NoteRow = {
  id: string;
  organization_id: string;
  schema_id: string;
  record_id: string;
  body: string;
  created_by: string | null;
  source: string;
  created_at: string;
};

export function isRecordNoteSource(value: unknown): value is RecordNoteSource {
  return typeof value === "string" && (RECORD_NOTE_SOURCES as readonly string[]).includes(value);
}

export function firstLinePreview(body: string): string {
  const first = body.split(/\r?\n/, 1)[0]?.trim() ?? "";
  if (first.length <= 140) {
    return first;
  }
  return `${first.slice(0, 137).trimEnd()}…`;
}

export function sanitizeNoteBody(raw: unknown): { ok: true; body: string } | { ok: false; error: string } {
  if (typeof raw !== "string") {
    return { ok: false, error: "Note text is required." };
  }
  const body = raw.replace(/\r\n/g, "\n").trim();
  if (!body) {
    return { ok: false, error: "Note text is required." };
  }
  if (body.length > RECORD_NOTE_MAX_CHARS) {
    return { ok: false, error: `Note cannot exceed ${RECORD_NOTE_MAX_CHARS} characters.` };
  }
  return { ok: true, body };
}

export function escapeIlikePattern(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_");
}

export function noteIsSystem(source: RecordNoteSource, createdBy: string | null): boolean {
  return source === "system" || !createdBy;
}

export function mapNoteRow(
  row: NoteRow,
  names: Map<string, string> = new Map(),
): RecordNoteItem {
  const source = isRecordNoteSource(row.source) ? row.source : "user";
  const createdBy = row.created_by;
  const isSystem = noteIsSystem(source, createdBy);
  return {
    id: row.id,
    organizationId: row.organization_id,
    schemaId: row.schema_id,
    recordId: row.record_id,
    body: row.body,
    preview: firstLinePreview(row.body),
    createdBy,
    createdByName: isSystem || !createdBy ? null : (names.get(createdBy) ?? null),
    source,
    createdAt: row.created_at,
    isSystem,
  };
}

export async function requireRecordNoteActor(): Promise<RecordNoteActor | null> {
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user || user.id !== membership.userId) {
    return null;
  }

  return {
    membership,
    user,
    userClient: supabase,
    service: createServiceRoleClient(),
  };
}

export async function validateNoteScope(
  supabase: SupabaseClient,
  organizationId: string,
  schemaId: string,
  recordId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const [{ data: schema }, { data: record }] = await Promise.all([
    supabase
      .from("custom_object_schemas")
      .select("id")
      .eq("org_id", organizationId)
      .eq("id", schemaId)
      .maybeSingle(),
    supabase
      .from("custom_records")
      .select("id")
      .eq("org_id", organizationId)
      .eq("schema_id", schemaId)
      .eq("id", recordId)
      .maybeSingle(),
  ]);
  if (!schema) return { ok: false, error: "Object type not found." };
  if (!record) return { ok: false, error: "Record not found." };
  return { ok: true };
}

export async function loadNoteAuthorNames(
  supabase: SupabaseClient,
  organizationId: string,
  userIds: Array<string | null | undefined>,
): Promise<Map<string, string>> {
  const names = new Map<string, string>();
  const unique = [...new Set(userIds.filter((id): id is string => Boolean(id)))];
  if (!unique.length) {
    return names;
  }

  const { data, error } = await supabase
    .from("organization_members")
    .select("user_id, first_name, last_name, username")
    .eq("organization_id", organizationId)
    .in("user_id", unique);

  if (error) {
    console.error("[record-notes] member names", error);
    return names;
  }

  for (const row of data ?? []) {
    const first = (row.first_name as string | null)?.trim() ?? "";
    const last = (row.last_name as string | null)?.trim() ?? "";
    const full = `${first} ${last}`.trim();
    const username = (row.username as string | null)?.trim() ?? "";
    names.set(row.user_id as string, full || username || "Member");
  }

  return names;
}

export async function listRecordNotes(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    schemaId: string;
    recordId: string;
    limit?: number;
  },
): Promise<{ ok: true; notes: RecordNoteItem[] } | { ok: false; error: string }> {
  const limit = Math.min(Math.max(input.limit ?? 50, 1), RECORD_NOTE_LIST_MAX);
  const { data, error } = await supabase
    .from("record_notes")
    .select("id,organization_id,schema_id,record_id,body,created_by,source,created_at")
    .eq("organization_id", input.organizationId)
    .eq("schema_id", input.schemaId)
    .eq("record_id", input.recordId)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    console.error("[record-notes] list", error);
    return { ok: false, error: "Could not load notes." };
  }

  const rows = (data ?? []) as NoteRow[];
  const names = await loadNoteAuthorNames(
    supabase,
    input.organizationId,
    rows.map((row) => row.created_by),
  );
  return { ok: true, notes: rows.map((row) => mapNoteRow(row, names)) };
}

export async function createRecordNote(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    schemaId: string;
    recordId: string;
    body: string;
    createdBy: string | null;
    source: RecordNoteSource;
  },
): Promise<{ ok: true; note: RecordNoteItem } | { ok: false; error: string }> {
  const sanitized = sanitizeNoteBody(input.body);
  if (!sanitized.ok) {
    return sanitized;
  }

  const { data, error } = await supabase
    .from("record_notes")
    .insert({
      organization_id: input.organizationId,
      schema_id: input.schemaId,
      record_id: input.recordId,
      body: sanitized.body,
      created_by: input.source === "system" ? null : input.createdBy,
      source: input.source,
    })
    .select("id,organization_id,schema_id,record_id,body,created_by,source,created_at")
    .single();

  if (error || !data) {
    console.error("[record-notes] create", error);
    return { ok: false, error: "Could not create note." };
  }

  const names = await loadNoteAuthorNames(supabase, input.organizationId, [data.created_by]);
  return { ok: true, note: mapNoteRow(data as NoteRow, names) };
}

export async function savePilotRecordNote(input: {
  organizationId: string;
  userId: string;
  schemaId: string;
  recordId: string;
  body: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const service = createServiceRoleClient();
  const scope = await validateNoteScope(
    service,
    input.organizationId,
    input.schemaId,
    input.recordId,
  );
  if (!scope.ok) {
    return scope;
  }
  const created = await createRecordNote(service, {
    organizationId: input.organizationId,
    schemaId: input.schemaId,
    recordId: input.recordId,
    body: input.body,
    createdBy: input.userId,
    source: "user",
  });
  if (!created.ok) {
    return created;
  }
  return { ok: true };
}

export async function deleteRecordNote(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    noteId: string;
    schemaId: string;
    recordId?: string;
  },
): Promise<{ ok: true } | { ok: false; error: string; notFound?: boolean }> {
  let query = supabase
    .from("record_notes")
    .delete()
    .eq("id", input.noteId)
    .eq("organization_id", input.organizationId)
    .eq("schema_id", input.schemaId);
  if (input.recordId) {
    query = query.eq("record_id", input.recordId);
  }
  const { data, error } = await query.select("id").maybeSingle();

  if (error) {
    console.error("[record-notes] delete", error);
    return { ok: false, error: "Could not delete note." };
  }
  if (!data) {
    return { ok: false, error: "Note not found.", notFound: true };
  }
  return { ok: true };
}

export async function queryRecordNotes(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    query?: string;
    schemaId?: string;
    recordId?: string;
    limit?: number;
  },
): Promise<{ ok: true; notes: RecordNoteItem[] } | { ok: false; error: string }> {
  const q = input.query?.trim() ?? "";
  if (!q && !input.recordId) {
    return { ok: false, error: "Search text or record_id is required." };
  }
  if (q.length > RECORD_NOTE_QUERY_MAX) {
    return { ok: false, error: `Search text cannot exceed ${RECORD_NOTE_QUERY_MAX} characters.` };
  }

  const limit = Math.min(Math.max(input.limit ?? 20, 1), RECORD_NOTE_LIST_MAX);
  let request = supabase
    .from("record_notes")
    .select("id,organization_id,schema_id,record_id,body,created_by,source,created_at")
    .eq("organization_id", input.organizationId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (q) {
    request = request.ilike("body", `%${escapeIlikePattern(q)}%`);
  }

  if (input.schemaId) {
    request = request.eq("schema_id", input.schemaId);
  }
  if (input.recordId) {
    request = request.eq("record_id", input.recordId);
  }

  const { data, error } = await request;
  if (error) {
    console.error("[record-notes] query", error);
    return { ok: false, error: "Could not search notes." };
  }

  const rows = (data ?? []) as NoteRow[];
  const names = await loadNoteAuthorNames(
    supabase,
    input.organizationId,
    rows.map((row) => row.created_by),
  );
  return { ok: true, notes: rows.map((row) => mapNoteRow(row, names)) };
}

export async function getRecordNote(
  supabase: SupabaseClient,
  input: { organizationId: string; noteId: string },
): Promise<{ ok: true; note: RecordNoteItem } | { ok: false; error: string }> {
  const { data, error } = await supabase
    .from("record_notes")
    .select("id,organization_id,schema_id,record_id,body,created_by,source,created_at")
    .eq("organization_id", input.organizationId)
    .eq("id", input.noteId)
    .maybeSingle();

  if (error) {
    console.error("[record-notes] get", error);
    return { ok: false, error: "Could not load note." };
  }
  if (!data) {
    return { ok: false, error: "Note not found." };
  }

  const names = await loadNoteAuthorNames(supabase, input.organizationId, [data.created_by]);
  return { ok: true, note: mapNoteRow(data as NoteRow, names) };
}
