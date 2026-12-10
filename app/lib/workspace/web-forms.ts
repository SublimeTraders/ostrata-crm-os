import type { SupabaseClient } from "@supabase/supabase-js";

import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import { listCustomObjectSchemasEnsuringDefaults } from "@/lib/workspace/custom-object-schemas";
import { WEB_FORM_EXCLUDED_FIELD_TYPES } from "@/lib/workspace/web-form-types";
import {
  DEFAULT_WEB_FORM_DEFINITION,
  parseWebFormDefinition,
  serializeWebFormDefinition,
  type WebFormDefinition,
  type WebFormStatus,
} from "@/lib/workspace/web-form-types";

export type WebFormListItem = {
  id: string;
  name: string;
  status: WebFormStatus;
  schemaId: string;
  schemaName: string;
  submissionCount: number;
  publishedAt: string | null;
  updatedAt: string;
  createdAt: string;
};

export type WebFormDetail = {
  id: string;
  organizationId: string;
  name: string;
  status: WebFormStatus;
  schemaId: string;
  schemaName: string;
  /** Draft copy edited in the builder. */
  definition: WebFormDefinition;
  /** Live snapshot served to visitors when published; null before first publish. */
  publishedDefinition: WebFormDefinition | null;
  publishedAt: string | null;
  updatedAt: string;
  createdAt: string;
};

export type WebFormSubmissionListItem = {
  id: string;
  recordId: string;
  recordName: string;
  submittedAt: string;
  fieldValues: Record<string, string>;
};

type WebFormRow = {
  id: string;
  organization_id: string;
  schema_id: string;
  name: string;
  status: string;
  definition: unknown;
  published_definition?: unknown;
  published_at: string | null;
  updated_at: string;
  created_at: string;
  custom_object_schemas?: { name: string } | { name: string }[] | null;
};

function mapWebFormRow(row: WebFormRow): WebFormDetail {
  const publishedDefinitionRaw = row.published_definition;
  return {
    id: row.id,
    organizationId: row.organization_id,
    name: row.name,
    status: parseStatus(row.status),
    schemaId: row.schema_id,
    schemaName: schemaNameFromJoin(row.custom_object_schemas),
    definition: parseWebFormDefinition(row.definition),
    publishedDefinition:
      publishedDefinitionRaw != null ? parseWebFormDefinition(publishedDefinitionRaw) : null,
    publishedAt: row.published_at,
    updatedAt: row.updated_at,
    createdAt: row.created_at,
  };
}

/** Definition served on public embed and hosted pages. */
export function getLiveWebFormDefinition(form: WebFormDetail): WebFormDefinition {
  if (form.status === "published" && form.publishedDefinition) {
    return form.publishedDefinition;
  }
  return form.definition;
}

function schemaNameFromJoin(join: WebFormRow["custom_object_schemas"]): string {
  if (!join) return "—";
  if (Array.isArray(join)) {
    return join[0]?.name ?? "—";
  }
  return join.name;
}

function parseStatus(value: string): WebFormStatus {
  return value === "published" ? "published" : "draft";
}

const WEB_FORM_ROW_SELECT =
  "id, organization_id, schema_id, name, status, definition, published_definition, published_at, updated_at, created_at, custom_object_schemas ( name )";

const WEB_FORM_ROW_SELECT_LEGACY =
  "id, organization_id, schema_id, name, status, definition, published_at, updated_at, created_at, custom_object_schemas ( name )";

type SupabaseErrorLike = { code?: string; message?: string };

function isMissingColumnError(error: SupabaseErrorLike, column: string): boolean {
  if (error.code === "42703") {
    return true;
  }

  const message = error.message?.toLowerCase() ?? "";
  return message.includes(column.toLowerCase()) && message.includes("does not exist");
}

async function queryWebFormRow(
  supabase: SupabaseClient,
  filters: { formId: string; organizationId?: string; publishedOnly?: boolean },
): Promise<{ data: WebFormRow | null; error: SupabaseErrorLike | null }> {
  const run = (select: string) => {
    let query = supabase.from("web_forms").select(select).eq("id", filters.formId);
    if (filters.organizationId) {
      query = query.eq("organization_id", filters.organizationId);
    }
    if (filters.publishedOnly) {
      query = query.eq("status", "published");
    }
    return query.maybeSingle();
  };

  let result = await run(WEB_FORM_ROW_SELECT);

  if (result.error && isMissingColumnError(result.error, "published_definition")) {
    console.warn(
      "[web-forms] published_definition column missing — run migration 20260610100000_web_forms_published_definition.sql",
    );
    result = await run(WEB_FORM_ROW_SELECT_LEGACY);
  }

  return {
    data: (result.data as WebFormRow | null) ?? null,
    error: result.error,
  };
}

async function updateWebFormRow(
  supabase: SupabaseClient,
  formId: string,
  organizationId: string,
  patch: Record<string, unknown>,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { published_definition: publishedDefinition, ...patchWithoutPublished } = patch;

  let { error } = await supabase
    .from("web_forms")
    .update(patch)
    .eq("id", formId)
    .eq("organization_id", organizationId);

  if (
    error &&
    publishedDefinition !== undefined &&
    isMissingColumnError(error, "published_definition")
  ) {
    console.warn(
      "[web-forms] published_definition column missing — publish uses definition only until migration runs",
    );
    ({ error } = await supabase
      .from("web_forms")
      .update(patchWithoutPublished)
      .eq("id", formId)
      .eq("organization_id", organizationId));
  }

  if (error) {
    return { ok: false, error: error.message ?? "Could not update form." };
  }

  return { ok: true };
}

async function countSubmissionsByForm(
  supabase: SupabaseClient,
  organizationId: string,
): Promise<Map<string, number>> {
  const { data, error } = await supabase
    .from("web_form_submissions")
    .select("form_id")
    .eq("organization_id", organizationId);

  if (error) {
    console.error("[web-forms] submission counts", error);
    return new Map();
  }

  const counts = new Map<string, number>();
  for (const row of data ?? []) {
    const formId = row.form_id as string;
    counts.set(formId, (counts.get(formId) ?? 0) + 1);
  }
  return counts;
}

export async function listWebFormsForOrg(
  supabase: SupabaseClient,
  organizationId: string,
): Promise<WebFormListItem[]> {
  const [formsResult, submissionCounts] = await Promise.all([
    supabase
      .from("web_forms")
      .select(
        "id, organization_id, schema_id, name, status, definition, published_at, updated_at, created_at, custom_object_schemas ( name )",
      )
      .eq("organization_id", organizationId)
      .order("updated_at", { ascending: false }),
    countSubmissionsByForm(supabase, organizationId),
  ]);

  if (formsResult.error) {
    throw formsResult.error;
  }

  return ((formsResult.data ?? []) as WebFormRow[]).map((row) => ({
    id: row.id,
    name: row.name,
    status: parseStatus(row.status),
    schemaId: row.schema_id,
    schemaName: schemaNameFromJoin(row.custom_object_schemas),
    submissionCount: submissionCounts.get(row.id) ?? 0,
    publishedAt: row.published_at,
    updatedAt: row.updated_at,
    createdAt: row.created_at,
  }));
}

export async function getWebFormDetail(
  supabase: SupabaseClient,
  organizationId: string,
  formId: string,
): Promise<WebFormDetail | null> {
  const { data, error } = await queryWebFormRow(supabase, { formId, organizationId });

  if (error) {
    throw error;
  }

  if (!data) {
    return null;
  }

  return mapWebFormRow(data);
}

export async function createWebForm(input: {
  supabase: SupabaseClient;
  organizationId: string;
  userId: string;
  name: string;
  schemaId: string;
  definition?: WebFormDefinition;
}): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const trimmedName = input.name.trim();
  if (!trimmedName) {
    return { ok: false, error: "Name is required." };
  }

  const { data: schemaRow, error: schemaError } = await input.supabase
    .from("custom_object_schemas")
    .select("id")
    .eq("id", input.schemaId)
    .eq("org_id", input.organizationId)
    .maybeSingle();

  if (schemaError) {
    console.error("[web-forms] create schema lookup", schemaError);
    return { ok: false, error: "Could not verify target object." };
  }

  if (!schemaRow) {
    return { ok: false, error: "Target object not found in this workspace." };
  }

  const { data, error } = await input.supabase
    .from("web_forms")
    .insert({
      organization_id: input.organizationId,
      schema_id: input.schemaId,
      name: trimmedName,
      status: "draft",
      definition: serializeWebFormDefinition(
        input.definition ?? DEFAULT_WEB_FORM_DEFINITION,
      ),
      created_by: input.userId,
      updated_by: input.userId,
    })
    .select("id")
    .single();

  if (error) {
    console.error("[web-forms] create", error);
    return { ok: false, error: "Could not create form." };
  }

  return { ok: true, id: data.id as string };
}

export async function updateWebFormDefinition(input: {
  supabase: SupabaseClient;
  organizationId: string;
  userId: string;
  formId: string;
  name?: string;
  definition?: WebFormDefinition;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const patch: Record<string, unknown> = {
    updated_by: input.userId,
    updated_at: new Date().toISOString(),
  };

  if (input.name !== undefined) {
    const trimmed = input.name.trim();
    if (!trimmed) {
      return { ok: false, error: "Name is required." };
    }
    patch.name = trimmed;
  }

  if (input.definition !== undefined) {
    patch.definition = serializeWebFormDefinition(input.definition);
  }

  const { error } = await input.supabase
    .from("web_forms")
    .update(patch)
    .eq("id", input.formId)
    .eq("organization_id", input.organizationId);

  if (error) {
    console.error("[web-forms] update definition", error);
    return { ok: false, error: "Could not save form." };
  }

  return { ok: true };
}

export async function publishWebForm(input: {
  supabase: SupabaseClient;
  organizationId: string;
  userId: string;
  formId: string;
  publish: boolean;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const form = await getWebFormDetail(input.supabase, input.organizationId, input.formId);
  if (!form) {
    return { ok: false, error: "Form not found." };
  }

  if (input.publish && form.definition.fields.length === 0) {
    return { ok: false, error: "Add at least one field before publishing." };
  }

  const now = new Date().toISOString();
  const updateResult = await updateWebFormRow(
    input.supabase,
    input.formId,
    input.organizationId,
    {
      status: input.publish ? "published" : "draft",
      published_at: input.publish ? now : null,
      published_definition: input.publish
        ? serializeWebFormDefinition(form.definition)
        : null,
      updated_by: input.userId,
      updated_at: now,
    },
  );

  if (!updateResult.ok) {
    console.error("[web-forms] publish", updateResult.error);
    return { ok: false, error: "Could not update publish status." };
  }

  return { ok: true };
}

export async function publishWebFormChanges(input: {
  supabase: SupabaseClient;
  organizationId: string;
  userId: string;
  formId: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const form = await getWebFormDetail(input.supabase, input.organizationId, input.formId);
  if (!form) {
    return { ok: false, error: "Form not found." };
  }

  if (form.status !== "published") {
    return { ok: false, error: "Publish the form before pushing changes live." };
  }

  if (form.definition.fields.length === 0) {
    return { ok: false, error: "Add at least one field before publishing changes." };
  }

  const now = new Date().toISOString();
  const updateResult = await updateWebFormRow(
    input.supabase,
    input.formId,
    input.organizationId,
    {
      published_definition: serializeWebFormDefinition(form.definition),
      updated_by: input.userId,
      updated_at: now,
    },
  );

  if (!updateResult.ok) {
    console.error("[web-forms] publish changes", updateResult.error);
    return { ok: false, error: "Could not publish changes." };
  }

  return { ok: true };
}

export async function deleteWebForm(input: {
  supabase: SupabaseClient;
  organizationId: string;
  formId: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const { error } = await input.supabase
    .from("web_forms")
    .delete()
    .eq("id", input.formId)
    .eq("organization_id", input.organizationId);

  if (error) {
    console.error("[web-forms] delete", error);
    return { ok: false, error: "Could not delete form." };
  }

  return { ok: true };
}

export async function listWebFormSubmissions(
  supabase: SupabaseClient,
  organizationId: string,
  formId: string,
  limit = 50,
): Promise<WebFormSubmissionListItem[]> {
  const { data, error } = await supabase
    .from("web_form_submissions")
    .select("id, record_id, submitted_at, field_values, custom_records ( name )")
    .eq("organization_id", organizationId)
    .eq("form_id", formId)
    .order("submitted_at", { ascending: false })
    .limit(limit);

  if (error) {
    throw error;
  }

  return (data ?? []).map((row) => {
    const recordJoin = row.custom_records as { name: string } | { name: string }[] | null;
    const recordName = Array.isArray(recordJoin)
      ? (recordJoin[0]?.name ?? "—")
      : (recordJoin?.name ?? "—");
    const fieldValues =
      row.field_values && typeof row.field_values === "object"
        ? (row.field_values as Record<string, string>)
        : {};

    return {
      id: row.id as string,
      recordId: row.record_id as string,
      recordName,
      submittedAt: row.submitted_at as string,
      fieldValues,
    };
  });
}

export function getFormEligibleFields(schema: CustomObjectSchemaListItem) {
  return schema.fields.filter((field) => !WEB_FORM_EXCLUDED_FIELD_TYPES.has(field.type));
}

export async function loadWebFormBuilderContext(
  supabase: SupabaseClient,
  organizationId: string,
  formId: string,
): Promise<
  | { ok: true; form: WebFormDetail; schema: CustomObjectSchemaListItem }
  | { ok: false; error: "not_found" | "schema_missing" }
> {
  const form = await getWebFormDetail(supabase, organizationId, formId);
  if (!form) {
    return { ok: false, error: "not_found" };
  }

  const { data: schemas } = await listCustomObjectSchemasEnsuringDefaults(supabase, organizationId);
  const schema = schemas.find((item) => item.id === form.schemaId);
  if (!schema) {
    return { ok: false, error: "schema_missing" };
  }

  return { ok: true, form, schema };
}

export async function getPublishedWebFormById(
  supabase: SupabaseClient,
  formId: string,
): Promise<WebFormDetail | null> {
  const { data, error } = await queryWebFormRow(supabase, { formId, publishedOnly: true });

  if (error) {
    throw error;
  }

  if (!data) {
    return null;
  }

  const mapped = mapWebFormRow(data);
  return {
    ...mapped,
    status: "published",
    definition: getLiveWebFormDefinition(mapped),
  };
}

export async function insertWebFormSubmission(input: {
  supabase: SupabaseClient;
  formId: string;
  organizationId: string;
  recordId: string;
  fieldValues: Record<string, string>;
}): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const { data, error } = await input.supabase
    .from("web_form_submissions")
    .insert({
      form_id: input.formId,
      organization_id: input.organizationId,
      record_id: input.recordId,
      field_values: input.fieldValues,
    })
    .select("id")
    .single();

  if (error) {
    console.error("[web-forms] insert submission", error);
    return { ok: false, error: "Could not log submission." };
  }

  return { ok: true, id: data.id as string };
}
