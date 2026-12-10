import { isCheckboxFieldType, parseCheckboxValue } from "@/lib/workspace/checkbox-field";
import type { SupabaseClient } from "@supabase/supabase-js";

import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { resolveWorkspaceActorUserId } from "@/lib/workspace/workspace-actor";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import { listCustomObjectSchemasEnsuringDefaults } from "@/lib/workspace/custom-object-schemas";
import { createPilotRecord } from "@/lib/workspace/pilot-records";
import {
  getPublishedWebFormById,
  insertWebFormSubmission,
  type WebFormDetail,
} from "@/lib/workspace/web-forms";
import {
  applyWebFormFieldDefaults,
  DEFAULT_WEB_FORM_SUBMIT_LABEL,
  DEFAULT_WEB_FORM_SUCCESS_MESSAGE,
  type PublicWebFormConfig,
  type WebFormDefinition,
} from "@/lib/workspace/web-form-types";
import { PILOT_RECORD_SAVE_ERROR_CODES } from "@/lib/operations/pilot-record-save-errors";

const HONEYPOT_FIELD = "_ostrata_hp";

export const PUBLIC_DUPLICATE_EMAIL_MESSAGE =
  "This email address is already on file. You can only submit one request per email address.";

function escapeIlikeExact(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_");
}

function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

function toPublicSubmitError(error: string): string {
  if (
    error === PILOT_RECORD_SAVE_ERROR_CODES.duplicateContactEmail ||
    /already uses this email/i.test(error) ||
    /already exists in your workspace/i.test(error) ||
    /already on file/i.test(error)
  ) {
    return PUBLIC_DUPLICATE_EMAIL_MESSAGE;
  }
  return error;
}

function resolveEmailFieldApiName(
  form: WebFormDetail,
  schema: CustomObjectSchemaListItem,
): string | null {
  const schemaFieldByApi = new Map(schema.fields.map((field) => [field.apiName, field]));

  for (const formField of form.definition.fields) {
    if (formField.hidden) {
      continue;
    }

    const schemaField = schemaFieldByApi.get(formField.fieldApiName);
    if (schemaField?.type === "email") {
      return formField.fieldApiName;
    }
  }

  const hasEmailField = form.definition.fields.some(
    (field) => !field.hidden && field.fieldApiName === "email",
  );
  return hasEmailField ? "email" : null;
}

async function hasExistingSubmissionForEmail(
  supabase: SupabaseClient,
  formId: string,
  emailFieldApi: string,
  email: string,
): Promise<boolean> {
  const normalized = normalizeEmail(email);
  if (!normalized) {
    return false;
  }

  const { data, error } = await supabase
    .from("web_form_submissions")
    .select("id, field_values")
    .eq("form_id", formId)
    .filter(`field_values->>${emailFieldApi}`, "ilike", escapeIlikeExact(normalized))
    .limit(5);

  if (error) {
    console.error("[submit-web-form] duplicate submission check", error);
    return false;
  }

  return (data ?? []).some((row) => {
    const fieldValues = row.field_values;
    if (!fieldValues || typeof fieldValues !== "object") {
      return false;
    }
    const stored = (fieldValues as Record<string, unknown>)[emailFieldApi];
    return typeof stored === "string" && normalizeEmail(stored) === normalized;
  });
}

type RateLimitEntry = {
  count: number;
  windowStart: number;
};

// Best-effort per-instance limiter: serverless instances each keep their own
// window, so this caps abuse per instance rather than globally. A durable
// (DB/Redis-backed) limiter would be needed for a hard global cap.
const rateLimitStore = new Map<string, RateLimitEntry>();
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 10;
const RATE_LIMIT_STORE_MAX_ENTRIES = 10_000;

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() ?? "unknown";
  }
  return request.headers.get("x-real-ip")?.trim() ?? "unknown";
}

function pruneRateLimitStore(now: number): void {
  if (rateLimitStore.size < RATE_LIMIT_STORE_MAX_ENTRIES) {
    return;
  }
  for (const [key, entry] of rateLimitStore) {
    if (now - entry.windowStart >= RATE_LIMIT_WINDOW_MS) {
      rateLimitStore.delete(key);
    }
  }
}

export function checkRateLimit(key: string, max: number = RATE_LIMIT_MAX): boolean {
  const now = Date.now();
  pruneRateLimitStore(now);
  const entry = rateLimitStore.get(key);

  if (!entry || now - entry.windowStart >= RATE_LIMIT_WINDOW_MS) {
    rateLimitStore.set(key, { count: 1, windowStart: now });
    return true;
  }

  if (entry.count >= max) {
    return false;
  }

  entry.count += 1;
  return true;
}

function fieldIsRequired(
  formField: WebFormDefinition["fields"][number],
  schemaField: CustomObjectSchemaListItem["fields"][number] | undefined,
): boolean {
  if (formField.required === true) {
    return true;
  }
  return schemaField?.required === true;
}

function getMissingWebFormRequiredLabels(
  form: WebFormDetail,
  schema: CustomObjectSchemaListItem,
  values: Record<string, string>,
): string[] {
  const schemaFieldByApi = new Map(schema.fields.map((field) => [field.apiName, field]));
  const missing: string[] = [];

  for (const formField of form.definition.fields) {
    if (formField.hidden && formField.defaultValue?.trim()) {
      continue;
    }

    const schemaField = schemaFieldByApi.get(formField.fieldApiName);
    if (!fieldIsRequired(formField, schemaField)) {
      continue;
    }

    const value = values[formField.fieldApiName];
    const label = formField.label?.trim() || schemaField?.name || formField.fieldApiName;

    if (schemaField && isCheckboxFieldType(schemaField.type)) {
      if (!parseCheckboxValue(value)) {
        missing.push(label);
      }
      continue;
    }

    if (value === undefined || value.trim() === "") {
      missing.push(label);
    }
  }

  return missing;
}

export function buildPublicWebFormConfig(
  form: WebFormDetail,
  schema: CustomObjectSchemaListItem,
): PublicWebFormConfig {
  const schemaFieldByApi = new Map(schema.fields.map((field) => [field.apiName, field]));

  const fields = form.definition.fields
    .filter((formField) => !formField.hidden)
    .map((formField) => {
      const schemaField = schemaFieldByApi.get(formField.fieldApiName);
      if (!schemaField) {
        return null;
      }

      return {
        id: formField.id,
        fieldApiName: formField.fieldApiName,
        label: formField.label?.trim() || schemaField.name,
        placeholder: formField.placeholder,
        helpText: formField.helpText,
        required: fieldIsRequired(formField, schemaField),
        width: formField.width,
        type: schemaField.type,
        defaultValue: formField.defaultValue?.trim() || undefined,
        selectOptions: schemaField.selectOptions?.map((option) => ({
          label: option.label,
          apiName: option.apiName,
        })),
        currencyCode: schemaField.currencyCode,
        currencyDecimals: schemaField.currencyDecimals,
      };
    })
    .filter((field): field is NonNullable<typeof field> => field !== null);

  return {
    formId: form.id,
    name: form.name,
    headerHtml: form.definition.headerHtml,
    submitLabel: form.definition.submitLabel ?? DEFAULT_WEB_FORM_SUBMIT_LABEL,
    successMessage:
      form.definition.successMessage ?? DEFAULT_WEB_FORM_SUCCESS_MESSAGE,
    fields,
  };
}

export async function loadPublishedPublicFormConfig(
  formId: string,
): Promise<{ ok: true; config: PublicWebFormConfig } | { ok: false; error: "not_found" }> {
  const service = createServiceRoleClient();
  const form = await getPublishedWebFormById(service, formId);
  if (!form) {
    return { ok: false, error: "not_found" };
  }

  const { data: schemas } = await listCustomObjectSchemasEnsuringDefaults(service, form.organizationId);
  const schema = schemas.find((item) => item.id === form.schemaId);
  if (!schema) {
    return { ok: false, error: "not_found" };
  }

  return { ok: true, config: buildPublicWebFormConfig(form, schema) };
}

export type SubmitWebFormInput = {
  formId: string;
  values: Record<string, string>;
  honeypot?: string;
  clientIp: string;
};

export type SubmitWebFormResult =
  | { ok: true; recordId: string; message: string }
  | { ok: false; error: string; status: number };

export async function submitWebForm(input: SubmitWebFormInput): Promise<SubmitWebFormResult> {
  if (input.honeypot?.trim()) {
    return { ok: false, error: "Submission rejected.", status: 400 };
  }

  const rateKey = `${input.formId}:${input.clientIp}`;
  if (!checkRateLimit(rateKey)) {
    return { ok: false, error: "Too many submissions. Please try again later.", status: 429 };
  }

  const service = createServiceRoleClient();
  const form = await getPublishedWebFormById(service, input.formId);
  if (!form) {
    return { ok: false, error: "Form not found.", status: 404 };
  }

  const { data: schemas } = await listCustomObjectSchemasEnsuringDefaults(service, form.organizationId);
  const schema = schemas.find((item) => item.id === form.schemaId);
  if (!schema) {
    return { ok: false, error: "Form configuration is invalid.", status: 404 };
  }

  const visibleApiNames = new Set(
    form.definition.fields.filter((field) => !field.hidden).map((field) => field.fieldApiName),
  );
  const sanitizedValues: Record<string, string> = {};

  for (const [key, value] of Object.entries(input.values)) {
    if (key === HONEYPOT_FIELD) {
      continue;
    }
    if (!visibleApiNames.has(key)) {
      return { ok: false, error: `Unknown field: ${key}`, status: 400 };
    }
    sanitizedValues[key] = typeof value === "string" ? value : String(value ?? "");
  }

  const valuesWithDefaults = applyWebFormFieldDefaults(form.definition, sanitizedValues);

  const missing = getMissingWebFormRequiredLabels(form, schema, valuesWithDefaults);
  if (missing.length > 0) {
    return {
      ok: false,
      error: `Missing required fields: ${missing.join(", ")}`,
      status: 400,
    };
  }

  const actorUserId = await resolveWorkspaceActorUserId(service, form.organizationId);
  if (!actorUserId) {
    return { ok: false, error: "Workspace is not configured for submissions.", status: 500 };
  }

  const emailFieldApi = resolveEmailFieldApiName(form, schema);
  if (emailFieldApi) {
    const submittedEmail = valuesWithDefaults[emailFieldApi];
    if (
      submittedEmail &&
      (await hasExistingSubmissionForEmail(service, form.id, emailFieldApi, submittedEmail))
    ) {
      return { ok: false, error: PUBLIC_DUPLICATE_EMAIL_MESSAGE, status: 400 };
    }
  }

  const createResult = await createPilotRecord(service, {
    organizationId: form.organizationId,
    userId: actorUserId,
    schema,
    values: valuesWithDefaults,
    webhookContext: { source: "web_form", actorUserId },
  });

  if (!createResult.ok) {
    return {
      ok: false,
      error: toPublicSubmitError(createResult.error ?? "Could not create record."),
      status: 400,
    };
  }

  const submissionLog = await insertWebFormSubmission({
    supabase: service,
    formId: form.id,
    organizationId: form.organizationId,
    recordId: createResult.recordId,
    fieldValues: valuesWithDefaults,
  });

  if (!submissionLog.ok) {
    console.error("[submit-web-form] submission log failed", submissionLog.error);
  }

  return {
    ok: true,
    recordId: createResult.recordId,
    message:
      form.definition.successMessage ?? DEFAULT_WEB_FORM_SUCCESS_MESSAGE,
  };
}

export { HONEYPOT_FIELD };
