"use server";

import { unstable_noStore } from "next/cache";
import { randomUUID } from "node:crypto";

import { loadPilotAccessContext } from "@/lib/operations/pilot-access-context";
import { pilotMustSignInToDeleteRecords } from "@/lib/ai/pilot-ui-messages";
import { getAppLocale } from "@/lib/i18n/locale";
import { createClient } from "@/lib/supabase/server";
import type { PilotRecordPermissions } from "@/lib/operations/types";
import type { ListPilotRecordsQueryFilters } from "@/lib/operations/pilot-record-filters";
import { buildDashboardDataForSchemas } from "@/lib/operations/pilot-dashboard-data";
import { buildPilotDashboard } from "@/lib/operations/pilot-dashboard-builder";
import { buildRecordListMeta, serializeRecordForMeta } from "@/lib/operations/record-display";
import {
  applyPermissionsToListMeta,
  applyPermissionsToRecordCard,
  assertCanCreateRecord,
  assertCanDeleteRecord,
  assertCanUpdateRecord,
  assertCanViewSchema,
} from "@/lib/operations/member-record-permissions";
import type {
  DashboardMultiQuerySpec,
  DashboardQuerySpec,
  FilterControlSpec,
  PilotDashboardDesign,
  PilotDashboardMeta,
  PilotRecordCard,
  PilotRecordListMeta,
} from "@/lib/operations/types";
import {
  createPilotRecord,
  deletePilotRecord,
  getPilotRecord,
  listPilotRecords,
  syncQuoteTotalForQuoteItemValues,
  loadPilotSchemas,
  searchLookupRecords,
} from "@/lib/workspace/pilot-records";
import { assertCanViewLookupTarget } from "@/lib/workspace/lookup-view-permission";
import { listRelatedRecords } from "@/lib/workspace/related-records";
import { resolveRelatedRecordRelations } from "@/lib/operations/pilot-record-relations";
import type { RelatedRecordRelationSummary } from "@/lib/operations/pilot-record-relations";
import {
  resolveQuoteAddressFromDeal,
  resolveQuoteFieldsFromCompany,
  resolveQuoteFieldsFromContact,
} from "@/lib/operations/quote-address-from-company";
import { resolveLineItemUnitPriceFromProduct } from "@/lib/operations/resolve-line-item-unit-price-from-product";
import { isQuoteItemsSchemaName } from "@/lib/operations/quote-totals";
import { getEffectiveSchemaPermissions } from "@/lib/operations/member-record-permissions";
import {
  runPilotCreateFromArgs,
  type PilotHandlerResult,
} from "@/lib/operations/pilot-message-handler";
import { getMemberPermissionCapabilities } from "@/lib/workspace/member-permissions";
import { requireWorkspaceMembership } from "@/lib/workspace/membership";
import {
  canViewSchema,
  filterVisibleSchemas,
  sanitizeRecordValues,
} from "@/lib/workspace/permission-resolution";
import { getWorkspaceDefaultCurrency } from "@/lib/workspace/workspace-settings";
import {
  listCustomObjectSchemas,
  type CustomObjectSchemaListItem,
} from "@/lib/workspace/custom-object-schemas";
import type { PermissionCapabilities } from "@/lib/workspace/permission-profiles";
import {
  buildRecordAttachmentStoragePath,
  detectAttachmentKind,
  RECORD_ATTACHMENTS_BUCKET,
  RECORD_ATTACHMENT_MAX_BYTES,
  type RecordAttachmentItem,
} from "@/lib/operations/record-attachments";
import {
  requireRecordAttachmentActor,
  validateAttachmentScope,
} from "@/lib/operations/record-attachments";
import {
  createRecordNote,
  deleteRecordNote,
  listRecordNotes,
  requireRecordNoteActor,
  validateNoteScope,
  type RecordNoteItem,
} from "@/lib/operations/record-notes";

export type PilotSchemasResult =
  | { ok: true; schemas: CustomObjectSchemaListItem[] }
  | { ok: false; error: string };

async function loadCapabilities(
  supabase: Awaited<ReturnType<typeof createClient>>,
  organizationId: string,
  userId: string,
): Promise<PermissionCapabilities> {
  return getMemberPermissionCapabilities(supabase, organizationId, userId);
}

export async function getPilotSchemasAction(): Promise<PilotSchemasResult> {
  unstable_noStore();
  const access = await loadPilotAccessContext();
  if (!access.ok) {
    return { ok: false, error: access.error };
  }
  return { ok: true, schemas: access.context.visibleSchemas };
}

export type PilotAccessContextResult =
  | {
      ok: true;
      schemas: CustomObjectSchemaListItem[];
      recordPermissions: PilotRecordPermissions;
    }
  | { ok: false; error: string };

export async function getPilotAccessContextAction(): Promise<PilotAccessContextResult> {
  unstable_noStore();
  const access = await loadPilotAccessContext();
  if (!access.ok) {
    return { ok: false, error: access.error };
  }
  return {
    ok: true,
    schemas: access.context.visibleSchemas,
    recordPermissions: access.context.recordPermissions,
  };
}

export type PilotLookupCreateTurnResult =
  | { ok: true; result: PilotHandlerResult }
  | { ok: false; error: string };

/** Starts a normal in-chat create review for a lookup target object. */
export async function startPilotLookupCreateAction(input: {
  targetSchemaId: string;
}): Promise<PilotLookupCreateTurnResult> {
  unstable_noStore();

  const access = await loadPilotAccessContext();
  if (!access.ok) {
    return { ok: false, error: access.error };
  }

  const { visibleSchemas, allSchemas, recordPermissions } = access.context;
  const schema = visibleSchemas.find((item) => item.id === input.targetSchemaId);
  if (!schema) {
    const inAll = allSchemas.find((item) => item.id === input.targetSchemaId);
    if (inAll) {
      return {
        ok: false,
        error:
          "You do not have permission to access that object. Contact your workspace admin for more information.",
      };
    }
    return { ok: false, error: "That object type is not available in this workspace." };
  }

  const perms = getEffectiveSchemaPermissions(recordPermissions, schema.id);
  if (!perms.canCreate) {
    return {
      ok: false,
      error:
        "You do not have permission to create records for this object. Contact your workspace admin for access.",
    };
  }

  const result = await runPilotCreateFromArgs(
    visibleSchemas,
    allSchemas,
    schema.name,
    null,
  );

  return { ok: true, result };
}

export async function createPilotRecordAction(input: {
  schemaId: string;
  values: Record<string, string>;
  /**
   * When true, sync Events to Google Calendar immediately after insert.
   * Pilot create-review keeps this false so calendar is created on Confirm save only.
   */
  syncEventCalendarOnCreate?: boolean;
}) {
  // requireWorkspaceMembership already validated the session via auth.getUser().
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();
  const userId = membership.userId;

  // Schema maintenance (ensuring defaults) already ran when the workspace
  // loaded — use the plain schema list and parallel fetches so the create
  // form opens fast.
  const [locale, capabilities, schemasResult] = await Promise.all([
    getAppLocale(),
    loadCapabilities(supabase, membership.organizationId, userId),
    listCustomObjectSchemas(supabase, membership.organizationId),
  ]);

  const createDenied = assertCanCreateRecord(capabilities, input.schemaId);
  if (createDenied) {
    return { ok: false as const, error: createDenied };
  }

  if (schemasResult.error) {
    return { ok: false as const, error: schemasResult.error };
  }

  const schema = schemasResult.data.find((s) => s.id === input.schemaId);
  if (!schema) {
    return { ok: false as const, error: "Object type not found." };
  }

  const values = sanitizeRecordValues(
    schema.id,
    schema.fields,
    input.values,
    capabilities,
  );

  const result = await createPilotRecord(supabase, {
    organizationId: membership.organizationId,
    userId,
    schema,
    values,
    locale,
    webhookContext: { source: "operations", actorUserId: userId },
  });

  if (!result.ok) {
    return result;
  }

  if (schema.name !== "Events" || input.syncEventCalendarOnCreate !== true) {
    return result;
  }

  const { applyEventCalendarSyncAfterCreate } = await import(
    "@/lib/integrations/google/event-calendar-sync"
  );

  return applyEventCalendarSyncAfterCreate(
    supabase,
    {
      organizationId: membership.organizationId,
      userId,
      schema,
      recordId: result.recordId,
      recordName: result.recordName,
    },
    result,
  );
}

/**
 * Quote prefill helpers read records from named source schemas; deny when the
 * member's profile hides any of those objects (membership alone isn't enough).
 */
async function denyUnlessCanViewSchemasByName(
  supabase: Awaited<ReturnType<typeof createClient>>,
  organizationId: string,
  userId: string,
  schemas: CustomObjectSchemaListItem[],
  schemaNames: string[],
): Promise<string | null> {
  const capabilities = await loadCapabilities(supabase, organizationId, userId);
  for (const name of schemaNames) {
    const schema = schemas.find((item) => item.name === name);
    if (!schema) continue;
    const denied = assertCanViewSchema(capabilities, schema.id);
    if (denied) return denied;
  }
  return null;
}

export async function resolveQuoteAddressFromDealAction(input: {
  dealRecordId: string;
  values: Record<string, string>;
  overwrite?: boolean;
}) {
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();

  const { schemas, error: schemaError } = await loadPilotSchemas(
    supabase,
    membership.organizationId,
  );

  if (schemaError) {
    return { ok: false as const, error: schemaError };
  }

  const capabilities = await loadCapabilities(
    supabase,
    membership.organizationId,
    membership.userId,
  );

  const dealsSchema = schemas.find((item) => item.name === "Deals");
  const dealsDenied = dealsSchema
    ? assertCanViewSchema(capabilities, dealsSchema.id)
    : null;
  if (dealsDenied) {
    return { ok: false as const, error: dealsDenied };
  }

  // The address is copied from the deal's linked Company record. Without
  // Companies view access there is nothing readable to prefill — return the
  // values unchanged (same as a deal with no linked company) instead of erroring.
  const companiesSchema = schemas.find((item) => item.name === "Companies");
  if (companiesSchema && assertCanViewSchema(capabilities, companiesSchema.id)) {
    return { ok: true as const, values: input.values };
  }

  return resolveQuoteAddressFromDeal(supabase, {
    organizationId: membership.organizationId,
    schemas,
    dealRecordId: input.dealRecordId,
    values: input.values,
    overwrite: input.overwrite,
  });
}

export async function resolveQuoteFieldsFromContactAction(input: {
  contactRecordId: string;
  values: Record<string, string>;
  overwrite?: boolean;
}) {
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();

  const { schemas, error: schemaError } = await loadPilotSchemas(
    supabase,
    membership.organizationId,
  );

  if (schemaError) {
    return { ok: false as const, error: schemaError };
  }

  const denied = await denyUnlessCanViewSchemasByName(
    supabase,
    membership.organizationId,
    membership.userId,
    schemas,
    ["Contacts"],
  );
  if (denied) {
    return { ok: false as const, error: denied };
  }

  return resolveQuoteFieldsFromContact(supabase, {
    organizationId: membership.organizationId,
    schemas,
    contactRecordId: input.contactRecordId,
    values: input.values,
    overwrite: input.overwrite,
  });
}

export async function resolveQuoteFieldsFromCompanyAction(input: {
  companyRecordId: string;
  values: Record<string, string>;
  overwrite?: boolean;
}) {
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();

  const { schemas, error: schemaError } = await loadPilotSchemas(
    supabase,
    membership.organizationId,
  );

  if (schemaError) {
    return { ok: false as const, error: schemaError };
  }

  const denied = await denyUnlessCanViewSchemasByName(
    supabase,
    membership.organizationId,
    membership.userId,
    schemas,
    ["Companies"],
  );
  if (denied) {
    return { ok: false as const, error: denied };
  }

  return resolveQuoteFieldsFromCompany(supabase, {
    organizationId: membership.organizationId,
    schemas,
    companyRecordId: input.companyRecordId,
    values: input.values,
    overwrite: input.overwrite,
  });
}

export async function resolveLineItemUnitPriceFromProductAction(input: {
  lineItemSchemaId: string;
  productRecordId: string;
  values: Record<string, string>;
  overwrite?: boolean;
}) {
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();

  const { schemas, error: schemaError } = await loadPilotSchemas(
    supabase,
    membership.organizationId,
  );

  if (schemaError) {
    return { ok: false as const, error: schemaError };
  }

  const lineItemSchema = schemas.find((schema) => schema.id === input.lineItemSchemaId);
  if (!lineItemSchema) {
    return { ok: false as const, error: "Line item object not found." };
  }

  const denied = await denyUnlessCanViewSchemasByName(
    supabase,
    membership.organizationId,
    membership.userId,
    schemas,
    ["Products"],
  );
  if (denied) {
    return { ok: false as const, error: denied };
  }

  return resolveLineItemUnitPriceFromProduct(supabase, {
    organizationId: membership.organizationId,
    schemas,
    lineItemSchema,
    productRecordId: input.productRecordId,
    values: input.values,
    overwrite: input.overwrite,
  });
}

export async function listPilotRecordsAction(input: {
  schemaId: string;
  filters?: ListPilotRecordsQueryFilters;
}) {
  unstable_noStore();
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();
  const capabilities = await loadCapabilities(
    supabase,
    membership.organizationId,
    membership.userId,
  );

  const viewDenied = assertCanViewSchema(capabilities, input.schemaId);
  if (viewDenied) {
    return { ok: false as const, error: viewDenied };
  }

  const { schemas, error: schemaError } = await loadPilotSchemas(
    supabase,
    membership.organizationId,
  );

  if (schemaError) {
    return { ok: false as const, error: schemaError };
  }

  const schema = schemas.find((item) => item.id === input.schemaId);
  if (!schema) {
    return { ok: false as const, error: "Object type not found." };
  }

  const result = await listPilotRecords(supabase, {
    organizationId: membership.organizationId,
    schema,
    limit: 25,
    filters: input.filters,
  });

  if (!result.ok) {
    return result;
  }

  const workspaceDefaultCurrency = await getWorkspaceDefaultCurrency(
    supabase,
    membership.organizationId,
  );

  const meta = buildRecordListMeta(schema, result.records, { workspaceDefaultCurrency });
  return {
    ok: true as const,
    meta: applyPermissionsToListMeta(meta, schemas, capabilities),
    records: result.records,
  };
}

export async function getPilotRecordListMetaAction(input: {
  schemaId: string;
  recordId: string;
}): Promise<
  | { ok: true; meta: PilotRecordListMeta }
  | { ok: false; error: string }
> {
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();
  const capabilities = await loadCapabilities(
    supabase,
    membership.organizationId,
    membership.userId,
  );

  const viewDenied = assertCanViewSchema(capabilities, input.schemaId);
  if (viewDenied) {
    return { ok: false, error: viewDenied };
  }

  const { schemas, error: schemaError } = await loadPilotSchemas(
    supabase,
    membership.organizationId,
  );

  if (schemaError) {
    return { ok: false, error: schemaError };
  }

  const schema = schemas.find((item) => item.id === input.schemaId);
  if (!schema) {
    return { ok: false, error: "Object type not found." };
  }

  const recordResult = await getPilotRecord(supabase, {
    organizationId: membership.organizationId,
    schema,
    recordId: input.recordId,
  });

  if (!recordResult.ok) {
    return { ok: false, error: recordResult.error };
  }

  const workspaceDefaultCurrency = await getWorkspaceDefaultCurrency(
    supabase,
    membership.organizationId,
  );

  const meta = buildRecordListMeta(schema, [recordResult.record], { workspaceDefaultCurrency });
  return {
    ok: true,
    meta: applyPermissionsToListMeta(meta, schemas, capabilities),
  };
}

export async function searchLookupRecordsAction(input: {
  targetSchemaId: string;
  query?: string;
  limit?: number;
  offset?: number;
  fieldApiName?: string;
}) {
  unstable_noStore();
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();
  const targetSchemaId = input.targetSchemaId.trim();
  if (!targetSchemaId) {
    return { ok: false as const, error: "Lookup target object not found." };
  }

  // The view-permission check runs in parallel with the search so lookups stay
  // fast; results are only returned when the member may view the target object
  // (Users/owner/assignee lookups are exempt — they resolve from members).
  const [viewDenied, result] = await Promise.all([
    getAppLocale().then((locale) =>
      assertCanViewLookupTarget(supabase, {
        organizationId: membership.organizationId,
        userId: membership.userId,
        targetSchemaId,
        fieldApiName: input.fieldApiName,
        locale,
      }),
    ),
    searchLookupRecords(supabase, {
      organizationId: membership.organizationId,
      targetSchemaId,
      query: input.query,
      limit: input.limit,
      offset: input.offset,
      fieldApiName: input.fieldApiName,
    }),
  ]);

  if (viewDenied) {
    return { ok: false as const, error: viewDenied };
  }

  return result;
}

export async function updatePilotRecordAction(input: {
  schemaId: string;
  recordId: string;
  values: Record<string, string>;
}) {
  const locale = await getAppLocale();
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false as const, error: "You must be signed in to update records." };
  }

  const capabilities = await loadCapabilities(
    supabase,
    membership.organizationId,
    user.id,
  );

  const updateDenied = assertCanUpdateRecord(capabilities, input.schemaId);
  if (updateDenied) {
    return { ok: false as const, error: updateDenied };
  }

  const { schemas, error: schemaError } = await loadPilotSchemas(
    supabase,
    membership.organizationId,
  );

  if (schemaError) {
    return { ok: false as const, error: schemaError };
  }

  const schema = schemas.find((s) => s.id === input.schemaId);
  if (!schema) {
    return { ok: false as const, error: "Object type not found." };
  }

  const values = sanitizeRecordValues(
    schema.id,
    schema.fields,
    input.values,
    capabilities,
  );

  const { updatePilotRecordWithEventCalendarSync } = await import(
    "@/lib/integrations/google/event-calendar-sync"
  );

  const result = await updatePilotRecordWithEventCalendarSync(supabase, {
    organizationId: membership.organizationId,
    userId: user.id,
    schema,
    recordId: input.recordId,
    values,
    locale,
    webhookContext: { source: "operations", actorUserId: user.id },
  });

  // If a task reminder was just set/changed and is already due, notify without waiting for poll/cron.
  if (result.ok) {
    const apiName = schema.apiName?.trim().toLowerCase() ?? "";
    const schemaName = schema.name?.trim().toLowerCase() ?? "";
    const isTasks =
      apiName === "tasks" ||
      schemaName === "tasks" ||
      schemaName === "taches" ||
      schemaName === "tâches";
    const reminderTouched =
      values.set_reminder !== undefined || values.reminder_at !== undefined;
    if (isTasks && reminderTouched) {
      const assigneeRaw = result.record.customData?.assignee;
      const assigneeId =
        typeof assigneeRaw === "string" && assigneeRaw.trim()
          ? assigneeRaw.trim()
          : user.id;
      try {
        const { processDueTaskRemindersForAssignee } = await import(
          "@/lib/notifications/task-reminders"
        );
        const { createServiceRoleClient } = await import("@/lib/supabase/service-role");
        await processDueTaskRemindersForAssignee(createServiceRoleClient(), assigneeId, {
          locale,
        });
      } catch (err) {
        console.error("[operations] process due task reminders after save", err);
      }
    }
  }

  return result;
}

export async function discardPilotRecordAction(input: {
  schemaId: string;
  recordId: string;
}) {
  const locale = await getAppLocale();
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false as const, error: pilotMustSignInToDeleteRecords(locale) };
  }

  const capabilities = await loadCapabilities(
    supabase,
    membership.organizationId,
    user.id,
  );

  const deleteDenied = assertCanDeleteRecord(capabilities, input.schemaId, locale);
  if (deleteDenied) {
    return { ok: false as const, error: deleteDenied };
  }

  const { schemas, error: schemaError } = await loadPilotSchemas(
    supabase,
    membership.organizationId,
  );

  if (schemaError) {
    return { ok: false as const, error: schemaError };
  }

  const schema = schemas.find((item) => item.id === input.schemaId);
  let quoteIdToSync: string | null = null;

  if (schema && isQuoteItemsSchemaName(schema.name)) {
    const existing = await getPilotRecord(supabase, {
      organizationId: membership.organizationId,
      schema,
      recordId: input.recordId,
    });
    if (existing.ok) {
      quoteIdToSync = String(existing.record.customData.quote ?? "").trim() || null;
    }
  }

  // Events: best-effort Google Calendar cleanup with a hard timeout so a hung
  // Calendar API call cannot strand the delete server action / UI.
  if (schema?.name === "Events") {
    const { deleteGoogleCalendarEventForPilotRecord } = await import(
      "@/lib/integrations/google/event-calendar-sync"
    );
    const CALENDAR_DELETE_TIMEOUT_MS = 5_000;
    try {
      const calendarDelete = await Promise.race([
        deleteGoogleCalendarEventForPilotRecord(supabase, {
          organizationId: membership.organizationId,
          schema,
          recordId: input.recordId,
          actingUserId: user.id,
        }),
        new Promise<{ ok: false; error: string }>((resolve) => {
          setTimeout(
            () =>
              resolve({
                ok: false,
                error: "Google Calendar delete timed out",
              }),
            CALENDAR_DELETE_TIMEOUT_MS,
          );
        }),
      ]);
      if (!calendarDelete.ok) {
        console.error(
          "[discardPilotRecordAction] Google Calendar delete",
          calendarDelete.error,
        );
      }
    } catch (err) {
      console.error("[discardPilotRecordAction] Google Calendar delete", err);
    }
  }

  const deleted = await deletePilotRecord(supabase, {
    organizationId: membership.organizationId,
    schemaId: input.schemaId,
    recordId: input.recordId,
    schema: schema ?? undefined,
    webhookContext: { source: "operations", actorUserId: user.id },
    actorUserId: user.id,
  });

  if (!deleted.ok || !quoteIdToSync) {
    return deleted;
  }

  const sync = await syncQuoteTotalForQuoteItemValues(supabase, {
    organizationId: membership.organizationId,
    userId: user.id,
    quoteRecordId: quoteIdToSync,
    schemas,
  });

  if (!sync.ok) {
    return { ok: false as const, error: sync.error };
  }

  return deleted;
}

export async function refreshQuoteTotalAction(input: { quoteRecordId: string }) {
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false as const, error: "You must be signed in." };
  }

  const { schemas, error: schemaError } = await loadPilotSchemas(
    supabase,
    membership.organizationId,
  );

  if (schemaError) {
    return { ok: false as const, error: schemaError };
  }

  const quotesSchema = schemas.find((schema) => schema.name === "Quotes");
  if (!quotesSchema) {
    return { ok: false as const, error: "Quotes object not found." };
  }

  const capabilities = await loadCapabilities(
    supabase,
    membership.organizationId,
    membership.userId,
  );
  const updateDenied = assertCanUpdateRecord(capabilities, quotesSchema.id);
  if (updateDenied) {
    return { ok: false as const, error: updateDenied };
  }

  const sync = await syncQuoteTotalForQuoteItemValues(supabase, {
    organizationId: membership.organizationId,
    userId: user.id,
    quoteRecordId: input.quoteRecordId,
    schemas,
  });

  if (!sync.ok) {
    return { ok: false as const, error: sync.error };
  }

  const loaded = await getPilotRecord(supabase, {
    organizationId: membership.organizationId,
    schema: quotesSchema,
    recordId: input.quoteRecordId,
  });

  if (!loaded.ok) {
    return { ok: false as const, error: loaded.error };
  }

  const workspaceDefaultCurrency = await getWorkspaceDefaultCurrency(
    supabase,
    membership.organizationId,
  );

  return {
    ok: true as const,
    record: serializeRecordForMeta(quotesSchema, loaded.record, workspaceDefaultCurrency),
  };
}

export async function refreshPilotDashboardAction(
  input:
    | {
        design: PilotDashboardDesign;
        query: DashboardMultiQuerySpec;
      }
    | {
        legacyQuery: DashboardQuerySpec;
        filterControls: FilterControlSpec[];
      },
): Promise<
  { ok: true; meta: PilotDashboardMeta } | { ok: false; error: string }
> {
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();
  const capabilities = await loadCapabilities(
    supabase,
    membership.organizationId,
    membership.userId,
  );

  const { schemas, error: schemaError } = await loadPilotSchemas(
    supabase,
    membership.organizationId,
  );

  if (schemaError) {
    return { ok: false, error: schemaError };
  }

  const visibleSchemas = filterVisibleSchemas(schemas, capabilities);

  if ("legacyQuery" in input) {
    const schema = visibleSchemas.find((s) => s.id === input.legacyQuery.schemaId);
    if (!schema) {
      return { ok: false, error: "Object type not found." };
    }
    return buildPilotDashboard({
      schemas: visibleSchemas,
      schemaId: schema.id,
      filters: input.legacyQuery.filters,
      widgets: input.legacyQuery.widgets,
      title: input.legacyQuery.title,
    });
  }

  const targetSchemas = input.query.objects
    .map((obj) => visibleSchemas.find((s) => s.id === obj.schemaId))
    .filter((s): s is NonNullable<typeof s> => Boolean(s));

  if (targetSchemas.length === 0) {
    return { ok: false, error: "Dashboard objects are no longer available." };
  }

  const filtersBySchemaId: Record<string, import("@/lib/operations/types").PilotSearchFiltersSpec | undefined> = {};
  for (const obj of input.query.objects) {
    if (canViewSchema(capabilities, obj.schemaId)) {
      filtersBySchemaId[obj.schemaId] = obj.filters;
    }
  }

  const data = await buildDashboardDataForSchemas(targetSchemas, filtersBySchemaId);

  const meta: PilotDashboardMeta = {
    type: "dashboard",
    title: input.design.title,
    design: input.design,
    datasets: data.datasets,
    query: input.query,
    filterSummary: data.filterSummary || undefined,
    totalRecords: data.totalRecords,
    hasMore: data.hasMore,
  };

  return { ok: true, meta };
}

export type { RelatedRecordRelationSummary } from "@/lib/operations/pilot-record-relations";

export async function getRelatedRecordRelationsAction(input: {
  schemaId: string;
  recordId: string;
}): Promise<
  | { ok: true; relations: RelatedRecordRelationSummary[] }
  | { ok: false; error: string }
> {
  unstable_noStore();
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();
  const capabilities = await loadCapabilities(
    supabase,
    membership.organizationId,
    membership.userId,
  );

  const viewDenied = assertCanViewSchema(capabilities, input.schemaId);
  if (viewDenied) {
    return { ok: false, error: viewDenied };
  }

  const relations = await resolveRelatedRecordRelations(
    membership.organizationId,
    membership.userId,
    input.schemaId,
    input.recordId,
  );

  return { ok: true, relations };
}

export async function getRelatedRecordsPanelAction(input: {
  parentSchemaId: string;
  parentRecordId: string;
  childSchemaId: string;
  fieldApiName: string;
}): Promise<
  | {
      ok: true;
      childSchemaName: string;
      fieldLabel: string;
      records: PilotRecordCard[];
    }
  | { ok: false; error: string }
> {
  unstable_noStore();
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();
  const [capabilities, { schemas, error: schemaError }] = await Promise.all([
    loadCapabilities(supabase, membership.organizationId, membership.userId),
    loadPilotSchemas(supabase, membership.organizationId),
  ]);

  const parentDenied = assertCanViewSchema(capabilities, input.parentSchemaId);
  if (parentDenied) {
    return { ok: false, error: parentDenied };
  }

  const childDenied = assertCanViewSchema(capabilities, input.childSchemaId);
  if (childDenied) {
    return { ok: false, error: childDenied };
  }

  if (schemaError) {
    return { ok: false, error: schemaError };
  }

  const childSchema = schemas.find((item) => item.id === input.childSchemaId);
  if (!childSchema) {
    return { ok: false, error: "Related object type not found." };
  }

  const field = childSchema.fields.find((item) => item.apiName === input.fieldApiName);
  if (!field || field.type !== "lookup") {
    return { ok: false, error: "Related field not found." };
  }

  const [listResult, workspaceDefaultCurrency] = await Promise.all([
    listRelatedRecords(supabase, {
      organizationId: membership.organizationId,
      parentRecordId: input.parentRecordId,
      childSchema,
      fieldApiName: input.fieldApiName,
      limit: 100,
    }),
    getWorkspaceDefaultCurrency(supabase, membership.organizationId),
  ]);

  if (!listResult.ok) {
    return { ok: false, error: listResult.error };
  }

  const records = listResult.records.map((record) =>
    applyPermissionsToRecordCard(
      serializeRecordForMeta(childSchema, record, workspaceDefaultCurrency),
      childSchema,
      capabilities,
    ),
  );

  return {
    ok: true,
    childSchemaName: childSchema.name,
    fieldLabel: field.name,
    records,
  };
}

function mapAttachmentRow(row: {
  id: string;
  organization_id: string;
  schema_id: string;
  record_id: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  storage_path: string;
  uploaded_by: string;
  created_at: string;
}): RecordAttachmentItem {
  return {
    id: row.id,
    organizationId: row.organization_id,
    schemaId: row.schema_id,
    recordId: row.record_id,
    fileName: row.file_name,
    mimeType: row.mime_type,
    sizeBytes: row.size_bytes,
    storagePath: row.storage_path,
    uploadedBy: row.uploaded_by,
    createdAt: row.created_at,
    kind: detectAttachmentKind(row.mime_type, row.file_name),
  };
}

export async function listRecordAttachmentsAction(input: {
  schemaId: string;
  recordId: string;
}): Promise<{ ok: true; attachments: RecordAttachmentItem[] } | { ok: false; error: string }> {
  const actor = await requireRecordAttachmentActor();
  if (!actor) {
    return { ok: false, error: "You must be signed in to view attachments." };
  }

  const [capabilities, scope] = await Promise.all([
    loadCapabilities(actor.userClient, actor.membership.organizationId, actor.user.id),
    validateAttachmentScope(
      actor.service,
      actor.membership.organizationId,
      input.schemaId,
      input.recordId,
    ),
  ]);
  const denied = assertCanViewSchema(capabilities, input.schemaId);
  if (denied) return { ok: false, error: denied };
  if (!scope.ok) return scope;
  const { data, error } = await actor.service
    .from("record_attachments")
    .select("*")
    .eq("organization_id", actor.membership.organizationId)
    .eq("schema_id", input.schemaId)
    .eq("record_id", input.recordId)
    .order("created_at", { ascending: false });
  if (error) {
    console.error("[operations] listRecordAttachmentsAction", error);
    return { ok: false, error: "Could not load attachments." };
  }
  return { ok: true, attachments: (data ?? []).map(mapAttachmentRow) };
}

export async function getRecordAttachmentCountAction(input: {
  schemaId: string;
  recordId: string;
}): Promise<{ ok: true; count: number } | { ok: false; error: string }> {
  const actor = await requireRecordAttachmentActor();
  if (!actor) {
    return { ok: false, error: "You must be signed in to view attachments." };
  }

  const [capabilities, scope] = await Promise.all([
    loadCapabilities(actor.userClient, actor.membership.organizationId, actor.user.id),
    validateAttachmentScope(
      actor.service,
      actor.membership.organizationId,
      input.schemaId,
      input.recordId,
    ),
  ]);
  const denied = assertCanViewSchema(capabilities, input.schemaId);
  if (denied) return { ok: false, error: denied };
  if (!scope.ok) return scope;

  const { count, error } = await actor.service
    .from("record_attachments")
    .select("id", { count: "exact", head: true })
    .eq("organization_id", actor.membership.organizationId)
    .eq("schema_id", input.schemaId)
    .eq("record_id", input.recordId);

  if (error) {
    console.error("[operations] getRecordAttachmentCountAction", error);
    return { ok: false, error: "Could not load attachments." };
  }

  return { ok: true, count: count ?? 0 };
}

export async function uploadRecordAttachmentAction(
  formData: FormData,
): Promise<{ ok: true; attachment: RecordAttachmentItem } | { ok: false; error: string }> {
  const actor = await requireRecordAttachmentActor();
  if (!actor) {
    return { ok: false, error: "You must be signed in to upload files." };
  }

  const schemaId = String(formData.get("schemaId") ?? "");
  const recordId = String(formData.get("recordId") ?? "");
  const file = formData.get("file");
  if (!(file instanceof File) || file.size <= 0) {
    return { ok: false, error: "Select a file to upload." };
  }
  if (file.size > RECORD_ATTACHMENT_MAX_BYTES) {
    return { ok: false, error: "File exceeds 10MB max size." };
  }
  const capabilities = await loadCapabilities(
    actor.userClient,
    actor.membership.organizationId,
    actor.user.id,
  );
  const denied = assertCanUpdateRecord(capabilities, schemaId);
  if (denied) return { ok: false, error: denied };
  const scope = await validateAttachmentScope(
    actor.service,
    actor.membership.organizationId,
    schemaId,
    recordId,
  );
  if (!scope.ok) return scope;

  const attachmentId = randomUUID();
  const storagePath = buildRecordAttachmentStoragePath({
    organizationId: actor.membership.organizationId,
    schemaId,
    recordId,
    attachmentId,
    fileName: file.name,
  });
  const bytes = Buffer.from(await file.arrayBuffer());
  const mimeType = file.type || "application/octet-stream";
  const uploaded = await actor.service.storage
    .from(RECORD_ATTACHMENTS_BUCKET)
    .upload(storagePath, bytes, { upsert: false, contentType: mimeType });
  if (uploaded.error) {
    console.error("[operations] uploadRecordAttachmentAction storage", uploaded.error);
    return { ok: false, error: "Upload failed." };
  }

  const { data, error } = await actor.service
    .from("record_attachments")
    .insert({
      id: attachmentId,
      organization_id: actor.membership.organizationId,
      schema_id: schemaId,
      record_id: recordId,
      file_name: file.name,
      mime_type: mimeType,
      size_bytes: file.size,
      storage_path: storagePath,
      uploaded_by: actor.user.id,
    })
    .select("*")
    .single();
  if (error || !data) {
    console.error("[operations] uploadRecordAttachmentAction insert", error);
    await actor.service.storage.from(RECORD_ATTACHMENTS_BUCKET).remove([storagePath]);
    return { ok: false, error: "Could not save attachment metadata." };
  }
  return { ok: true, attachment: mapAttachmentRow(data) };
}

export async function deleteRecordAttachmentAction(input: {
  id: string;
  schemaId: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const actor = await requireRecordAttachmentActor();
  if (!actor) {
    return { ok: false, error: "You must be signed in to delete attachments." };
  }

  const capabilities = await loadCapabilities(
    actor.userClient,
    actor.membership.organizationId,
    actor.user.id,
  );
  const denied = assertCanUpdateRecord(capabilities, input.schemaId);
  if (denied) return { ok: false, error: denied };
  const { data: row } = await actor.service
    .from("record_attachments")
    .select("id,storage_path")
    .eq("organization_id", actor.membership.organizationId)
    .eq("schema_id", input.schemaId)
    .eq("id", input.id)
    .maybeSingle();
  if (!row) return { ok: false, error: "Attachment not found." };
  const { error } = await actor.service
    .from("record_attachments")
    .delete()
    .eq("organization_id", actor.membership.organizationId)
    .eq("schema_id", input.schemaId)
    .eq("id", input.id);
  if (error) return { ok: false, error: "Could not delete attachment." };
  await actor.service.storage.from(RECORD_ATTACHMENTS_BUCKET).remove([row.storage_path]);
  return { ok: true };
}

export async function getRecordAttachmentViewUrlAction(input: {
  id: string;
  /** When true, browser will download instead of displaying inline. */
  download?: boolean;
}): Promise<{ ok: true; url: string; fileName: string; kind: string } | { ok: false; error: string }> {
  const actor = await requireRecordAttachmentActor();
  if (!actor) {
    return { ok: false, error: "You must be signed in to view attachments." };
  }

  const { data: row } = await actor.service
    .from("record_attachments")
    .select("id,organization_id,schema_id,file_name,mime_type,storage_path")
    .eq("organization_id", actor.membership.organizationId)
    .eq("id", input.id)
    .maybeSingle();
  if (!row) return { ok: false, error: "Attachment not found." };

  const capabilities = await loadCapabilities(
    actor.userClient,
    actor.membership.organizationId,
    actor.user.id,
  );
  const denied = assertCanViewSchema(capabilities, row.schema_id);
  if (denied) return { ok: false, error: denied };

  const signed = await actor.service.storage
    .from(RECORD_ATTACHMENTS_BUCKET)
    .createSignedUrl(
      row.storage_path,
      60 * 10,
      input.download ? { download: row.file_name } : undefined,
    );
  if (signed.error || !signed.data?.signedUrl) {
    return { ok: false, error: "Could not create file URL." };
  }
  return {
    ok: true,
    url: signed.data.signedUrl,
    fileName: row.file_name,
    kind: detectAttachmentKind(row.mime_type, row.file_name),
  };
}

export async function regenerateAiFieldAction(input: {
  schemaId: string;
  recordId: string;
  fieldApiName: string;
  threadId?: string;
}) {
  const locale = await getAppLocale();
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false as const, error: "You must be signed in to regenerate AI fields." };
  }

  const capabilities = await loadCapabilities(
    supabase,
    membership.organizationId,
    user.id,
  );

  const updateDenied = assertCanUpdateRecord(capabilities, input.schemaId);
  if (updateDenied) {
    return { ok: false as const, error: updateDenied };
  }

  const { schemas, error: schemaError } = await loadPilotSchemas(
    supabase,
    membership.organizationId,
  );

  if (schemaError) {
    return { ok: false as const, error: schemaError };
  }

  const schema = schemas.find((item) => item.id === input.schemaId);
  if (!schema) {
    return { ok: false as const, error: "Object type not found." };
  }

  const field = schema.fields.find((item) => item.apiName === input.fieldApiName);
  if (!field || (field.type !== "ai_long_text" && field.type !== "ai_score")) {
    return { ok: false as const, error: "AI field not found." };
  }

  const { executeAiFieldRefreshRequest } = await import("@/lib/ai/run-ai-field-refresh-request");
  const { createServiceRoleClient } = await import("@/lib/supabase/service-role");

  const result = await executeAiFieldRefreshRequest({
    supabase: createServiceRoleClient(),
    organizationId: membership.organizationId,
    userId: user.id,
    schema,
    schemas,
    recordId: input.recordId,
    locale,
    fieldApiNames: [input.fieldApiName],
    includeActorGmail: true,
    threadId: input.threadId,
  });

  if (!result.ok) {
    return { ok: false as const, error: result.error };
  }

  if (!result.refreshOk) {
    return { ok: false as const, error: result.error, record: result.record };
  }

  return { ok: true as const, record: result.record };
}

export async function listRecordNotesAction(input: {
  schemaId: string;
  recordId: string;
}): Promise<{ ok: true; notes: RecordNoteItem[] } | { ok: false; error: string }> {
  const actor = await requireRecordNoteActor();
  if (!actor) {
    return { ok: false, error: "You must be signed in to view notes." };
  }

  const [capabilities, scope] = await Promise.all([
    loadCapabilities(actor.userClient, actor.membership.organizationId, actor.user.id),
    validateNoteScope(
      actor.service,
      actor.membership.organizationId,
      input.schemaId,
      input.recordId,
    ),
  ]);
  const denied = assertCanViewSchema(capabilities, input.schemaId);
  if (denied) return { ok: false, error: denied };
  if (!scope.ok) return scope;

  return listRecordNotes(actor.service, {
    organizationId: actor.membership.organizationId,
    schemaId: input.schemaId,
    recordId: input.recordId,
  });
}

export async function createRecordNoteAction(input: {
  schemaId: string;
  recordId: string;
  body: string;
}): Promise<{ ok: true; note: RecordNoteItem } | { ok: false; error: string }> {
  const actor = await requireRecordNoteActor();
  if (!actor) {
    return { ok: false, error: "You must be signed in to create notes." };
  }

  const [capabilities, scope] = await Promise.all([
    loadCapabilities(actor.userClient, actor.membership.organizationId, actor.user.id),
    validateNoteScope(
      actor.service,
      actor.membership.organizationId,
      input.schemaId,
      input.recordId,
    ),
  ]);
  const denied = assertCanUpdateRecord(capabilities, input.schemaId);
  if (denied) return { ok: false, error: denied };
  if (!scope.ok) return scope;

  return createRecordNote(actor.service, {
    organizationId: actor.membership.organizationId,
    schemaId: input.schemaId,
    recordId: input.recordId,
    body: input.body,
    createdBy: actor.user.id,
    source: "user",
  });
}

export async function deleteRecordNoteAction(input: {
  schemaId: string;
  recordId: string;
  noteId: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const actor = await requireRecordNoteActor();
  if (!actor) {
    return { ok: false, error: "You must be signed in to delete notes." };
  }

  const capabilities = await loadCapabilities(
    actor.userClient,
    actor.membership.organizationId,
    actor.user.id,
  );
  const denied = assertCanUpdateRecord(capabilities, input.schemaId);
  if (denied) return { ok: false, error: denied };

  const result = await deleteRecordNote(actor.service, {
    organizationId: actor.membership.organizationId,
    schemaId: input.schemaId,
    recordId: input.recordId,
    noteId: input.noteId,
  });
  if (!result.ok) {
    return { ok: false, error: result.error };
  }
  return { ok: true };
}
