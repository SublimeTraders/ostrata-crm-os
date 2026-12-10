"use server";

import { revalidatePath } from "next/cache";
import { unstable_noStore } from "next/cache";
import { cache } from "react";

import { getAppLocale } from "@/lib/i18n/locale";
import { createLiveView } from "@/lib/live-views/live-view-service";
import type { CreateLiveViewInput } from "@/lib/live-views/schemas";
import type { FieldFilter } from "@/lib/operations/pilot-record-filters";
import {
  escapeIlikePrefix,
  nextStandardViewCloneTitle,
} from "@/lib/standard-views/clone-title";
import { ensureStandardViewsForOrg } from "@/lib/standard-views/ensure-standard-views";
import {
  resolveEffectiveLayout,
  storedFiltersToFieldFilters,
} from "@/lib/standard-views/resolve-layout";
import {
  countOperationsShortcuts,
  getStandardViewById,
  getStandardViewUserPreferences,
  listStandardViewObjectSettings,
  listStandardViews,
  mapViewRow,
} from "@/lib/standard-views/standard-views-db";
import { ensureUserStandardViewSidebar } from "@/lib/standard-views/user-sidebar-db";
import {
  STANDARD_VIEW_FETCH_CAP,
  STANDARD_VIEWS_OPS_MAX,
  type StandardViewOpsShortcut,
  type StandardViewRecord,
  type StandardViewStoredFilter,
  type StandardViewType,
  type StandardViewUserCategory,
  type StandardViewUserPreferences,
  type StandardViewUserSidebarItem,
} from "@/lib/standard-views/types";
import { DASHBOARDS_OBJECT_API_NAME } from "@/lib/dashboards/types";
import { isDashboardsSchema } from "@/components/dashboards/is-dashboards-schema";
import { createClient } from "@/lib/supabase/server";
import {
  listCustomObjectSchemas,
  listCustomObjectSchemasEnsuringDefaults,
} from "@/lib/workspace/custom-object-schemas";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import { getMemberPermissionCapabilities } from "@/lib/workspace/member-permissions";
import {
  isWorkspaceAdminRole,
  requireWorkspaceMembership,
  type WorkspaceMembership,
} from "@/lib/workspace/membership";
import {
  getFieldPermissionsForSchema,
  getSchemaRecordPermissions,
  sanitizeRecordValues,
} from "@/lib/workspace/permission-resolution";
import {
  countPilotRecords,
  getPilotRecord,
  listPilotRecords,
  updatePilotRecord,
  type PilotRecordDbSortColumn,
  type PilotRecordListItem,
} from "@/lib/workspace/pilot-records";
import { isPicklistFieldType } from "@/lib/workspace/select-field";
import type { SupabaseClient } from "@supabase/supabase-js";

function revalidateStandardViews() {
  revalidatePath("/dashboard/views");
  revalidatePath("/dashboard/operations");
}

async function requireAdminMembership() {
  const membership = await requireWorkspaceMembership();
  if (!isWorkspaceAdminRole(membership.role)) {
    return { ok: false as const, error: "Only workspace admins can manage Standard Views." };
  }
  return { ok: true as const, membership };
}

export type StandardViewsBootstrap = {
  isAdmin: boolean;
  /** Personal sidebar categories (seeded from admin defaults). */
  categories: StandardViewUserCategory[];
  /** Personal sidebar list rows. */
  sidebarItems: StandardViewUserSidebarItem[];
  views: StandardViewRecord[];
  schemas: Array<{ id: string; name: string; apiName: string }>;
};

/**
 * Dedupe within one RSC request — layout + `/standard/[viewId]` both call this,
 * and parallel ensure seeds can race without cache().
 */
const loadStandardViewsBootstrap = cache(async (): Promise<
  | { ok: true; data: StandardViewsBootstrap }
  | { ok: false; error: string }
> => {
  unstable_noStore();
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();

  const schemasResult = await listCustomObjectSchemasEnsuringDefaults(
    supabase,
    membership.organizationId,
  );
  await ensureStandardViewsForOrg(
    membership.organizationId,
    supabase,
    membership.userId,
  );

  const [sidebar, views] = await Promise.all([
    ensureUserStandardViewSidebar(
      supabase,
      membership.organizationId,
      membership.userId,
    ),
    listStandardViews(supabase, membership.organizationId),
  ]);

  if (sidebar.error || views.error || schemasResult.error) {
    return {
      ok: false,
      error: sidebar.error ?? views.error ?? schemasResult.error ?? "Failed to load Standard Views",
    };
  }

  return {
    ok: true,
    data: {
      isAdmin: isWorkspaceAdminRole(membership.role),
      categories: sidebar.categories,
      sidebarItems: sidebar.items,
      views: views.data,
      schemas: (schemasResult.data ?? []).map((s) => ({
        id: s.id,
        name: s.name,
        apiName: s.apiName,
      })),
    },
  };
});

export async function getStandardViewsBootstrapAction(): Promise<
  | { ok: true; data: StandardViewsBootstrap }
  | { ok: false; error: string }
> {
  return loadStandardViewsBootstrap();
}

export async function listOperationsStandardViewShortcutsAction(): Promise<
  | { ok: true; shortcuts: StandardViewOpsShortcut[] }
  | { ok: false; error: string }
> {
  unstable_noStore();
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();

  await ensureStandardViewsForOrg(membership.organizationId, supabase, membership.userId);

  const [viewsResult, settingsResult, schemasResult] = await Promise.all([
    listStandardViews(supabase, membership.organizationId),
    listStandardViewObjectSettings(supabase, membership.organizationId),
    listCustomObjectSchemasEnsuringDefaults(supabase, membership.organizationId),
  ]);

  if (viewsResult.error || settingsResult.error || schemasResult.error) {
    return {
      ok: false,
      error: viewsResult.error ?? settingsResult.error ?? schemasResult.error ?? "Failed",
    };
  }

  const schemaById = new Map((schemasResult.data ?? []).map((s) => [s.id, s]));
  const settingBySchema = new Map(settingsResult.data.map((s) => [s.schemaId, s]));
  const dashboardsSchemaIds = new Set(
    (schemasResult.data ?? [])
      .filter((s) => s.apiName === DASHBOARDS_OBJECT_API_NAME)
      .map((s) => s.id),
  );

  const shortcuts = viewsResult.data
    .filter((v) => v.showInOperations && !dashboardsSchemaIds.has(v.schemaId))
    .sort((a, b) => (a.operationsSortOrder ?? 999) - (b.operationsSortOrder ?? 999))
    .slice(0, STANDARD_VIEWS_OPS_MAX)
    .map((view) => {
      const setting = settingBySchema.get(view.schemaId);
      const schema = schemaById.get(view.schemaId);
      return {
        viewId: view.id,
        schemaId: view.schemaId,
        title: view.title,
        icon: setting?.icon ?? "box",
        color: setting?.color ?? "#64748b",
        schemaApiName: schema?.apiName ?? "",
      };
    });

  return { ok: true, shortcuts };
}

export type StandardViewDetailPayload = {
  view: StandardViewRecord;
  prefs: StandardViewUserPreferences | null;
  layout: ReturnType<typeof resolveEffectiveLayout>;
  schema: CustomObjectSchemaListItem;
  schemas: CustomObjectSchemaListItem[];
  isAdmin: boolean;
  permissions: { canView: boolean; canCreate: boolean; canUpdate: boolean; canDelete: boolean };
  /** Per-field edit flags for list inline edit / kanban (apiName → canEdit). */
  fieldEdit: Record<string, boolean>;
  picklistFields: Array<{ apiName: string; name: string; options: Array<{ label: string; apiName: string }> }>;
};

async function loadStandardViewDetail(
  membership: WorkspaceMembership,
  supabase: SupabaseClient,
  viewId: string,
): Promise<{ ok: true; data: StandardViewDetailPayload } | { ok: false; error: string }> {
  const viewResult = await getStandardViewById(supabase, membership.organizationId, viewId);
  if (viewResult.error || !viewResult.data) {
    return { ok: false, error: viewResult.error ?? "View not found" };
  }

  // Bootstrap already runs ensure/seed; read path uses the plain list for speed.
  const [schemasResult, prefsResult, capabilities] = await Promise.all([
    listCustomObjectSchemas(supabase, membership.organizationId),
    getStandardViewUserPreferences(supabase, membership.userId, viewId),
    getMemberPermissionCapabilities(
      supabase,
      membership.organizationId,
      membership.userId,
    ),
  ]);

  if (schemasResult.error || !schemasResult.data) {
    return { ok: false, error: schemasResult.error ?? "Schemas unavailable" };
  }
  if (prefsResult.error) {
    return { ok: false, error: prefsResult.error };
  }

  const schema = schemasResult.data.find((s) => s.id === viewResult.data!.schemaId);
  if (!schema) {
    return { ok: false, error: "Object schema not found" };
  }

  const layout = resolveEffectiveLayout(viewResult.data, prefsResult.data);
  const permissions = getSchemaRecordPermissions(capabilities, schema.id);
  const fieldPermissions = getFieldPermissionsForSchema(
    capabilities,
    schema.id,
    schema.fields,
  );
  const fieldEdit: Record<string, boolean> = {};
  for (const [apiName, perm] of Object.entries(fieldPermissions)) {
    fieldEdit[apiName] = perm.canEdit;
  }

  const picklistFields = schema.fields
    .filter((f) => isPicklistFieldType(f.type))
    .map((f) => ({
      apiName: f.apiName,
      name: f.name,
      options: (f.selectOptions ?? []).map((o) => ({
        label: o.label,
        apiName: o.apiName,
      })),
    }));

  return {
    ok: true,
    data: {
      view: viewResult.data,
      prefs: prefsResult.data,
      layout,
      schema,
      schemas: schemasResult.data,
      isAdmin: isWorkspaceAdminRole(membership.role),
      permissions,
      fieldEdit,
      picklistFields,
    },
  };
}

export async function getStandardViewDetailAction(
  viewId: string,
): Promise<{ ok: true; data: StandardViewDetailPayload } | { ok: false; error: string }> {
  unstable_noStore();
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();
  return loadStandardViewDetail(membership, supabase, viewId);
}

export async function listStandardViewRecordsAction(input: {
  viewId: string;
  searchQuery?: string;
  page?: number;
  pageSize?: number;
  sortField?: string | null;
  sortDir?: "asc" | "desc";
  /** Return all matched rows (up to fetch cap) — used for kanban. */
  unpaginated?: boolean;
}): Promise<
  | {
      ok: true;
      records: PilotRecordListItem[];
      layout: ReturnType<typeof resolveEffectiveLayout>;
      totalMatched: number;
      truncated: boolean;
      page: number;
      pageSize: number;
      filtersArePersonal: boolean;
    }
  | { ok: false; error: string }
> {
  unstable_noStore();
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();
  const detail = await loadStandardViewDetail(membership, supabase, input.viewId);
  if (!detail.ok) return detail;
  return listRecordsForDetail(detail.data, input, { membership, supabase });
}

/** One round-trip: detail + first page of records (avoids double detail fetch). */
export async function loadStandardViewWorkspaceAction(input: {
  viewId: string;
  searchQuery?: string;
  page?: number;
  pageSize?: number;
  unpaginated?: boolean;
}): Promise<
  | {
      ok: true;
      detail: StandardViewDetailPayload;
      records: PilotRecordListItem[];
      totalMatched: number;
      truncated: boolean;
      page: number;
      pageSize: number;
      filtersArePersonal: boolean;
    }
  | { ok: false; error: string }
> {
  unstable_noStore();
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();

  const { memberHasActiveSeat } = await import("@/lib/workspace/seats");
  const [detail, hasSeat] = await Promise.all([
    loadStandardViewDetail(membership, supabase, input.viewId),
    memberHasActiveSeat(supabase, membership.organizationId, membership.userId),
  ]);
  if (!detail.ok) return detail;

  const listed = await listRecordsForDetail(
    detail.data,
    {
      ...input,
      unpaginated:
        input.unpaginated ??
        (detail.data.layout.viewType === "kanban" &&
          Boolean(detail.data.layout.kanbanFieldApiName)),
    },
    { membership, supabase, hasSeat },
  );
  if (!listed.ok) return listed;
  return {
    ok: true,
    detail: detail.data,
    records: listed.records,
    totalMatched: listed.totalMatched,
    truncated: listed.truncated,
    page: listed.page,
    pageSize: listed.pageSize,
    filtersArePersonal: listed.filtersArePersonal,
  };
}

const DB_SORT_COLUMNS = new Set<PilotRecordDbSortColumn>([
  "name",
  "created_at",
  "updated_at",
]);

function resolveDbSortColumn(
  sortField: string | null | undefined,
): PilotRecordDbSortColumn | null {
  if (!sortField) return "updated_at";
  if (DB_SORT_COLUMNS.has(sortField as PilotRecordDbSortColumn)) {
    return sortField as PilotRecordDbSortColumn;
  }
  return null;
}

async function listRecordsForDetail(
  detail: StandardViewDetailPayload,
  input: {
    searchQuery?: string;
    page?: number;
    pageSize?: number;
    sortField?: string | null;
    sortDir?: "asc" | "desc";
    unpaginated?: boolean;
  },
  ctx: {
    membership: WorkspaceMembership;
    supabase: SupabaseClient;
    hasSeat?: boolean;
  },
): Promise<
  | {
      ok: true;
      records: PilotRecordListItem[];
      layout: ReturnType<typeof resolveEffectiveLayout>;
      totalMatched: number;
      truncated: boolean;
      page: number;
      pageSize: number;
      filtersArePersonal: boolean;
    }
  | { ok: false; error: string }
> {
  const { membership, supabase } = ctx;
  const { schema, layout, permissions, prefs } = detail;
  if (!permissions.canView) {
    return { ok: false, error: "You do not have permission to view these records." };
  }

  const { memberHasActiveSeat, GUEST_RECORD_LIST_LIMIT } = await import(
    "@/lib/workspace/seats"
  );
  const hasSeat =
    ctx.hasSeat ??
    (await memberHasActiveSeat(
      supabase,
      membership.organizationId,
      membership.userId,
    ));
  const isGuest = !hasSeat || membership.role === "guest";
  if (isGuest && !schema.isDefault) {
    return { ok: false, error: "Guests cannot access custom objects." };
  }

  const pageSizeRaw = input.pageSize ?? 25;
  const pageSize = isGuest
    ? Math.min(GUEST_RECORD_LIST_LIMIT, 25)
    : pageSizeRaw === 50 || pageSizeRaw === 100
      ? pageSizeRaw
      : 25;
  const page = Math.max(1, input.page ?? 1);
  const fetchCap = isGuest ? GUEST_RECORD_LIST_LIMIT : STANDARD_VIEW_FETCH_CAP;

  const labelByApi = new Map(schema.fields.map((f) => [f.apiName, f.name]));
  labelByApi.set("created_at", "Creation date");
  labelByApi.set("updated_at", "Last update");
  labelByApi.set("created_by", "Created by");
  labelByApi.set("updated_by", "Last updated by");
  const fieldFilters: FieldFilter[] = storedFiltersToFieldFilters(layout.filters, labelByApi);

  const textPhrases =
    input.searchQuery?.trim()
      ? [input.searchQuery.trim()]
      : [];
  const hasSearch = textPhrases.length > 0;
  const hasFieldFilters = fieldFilters.length > 0;
  const dbSortColumn = resolveDbSortColumn(input.sortField);
  const needsInMemorySort = Boolean(input.sortField) && dbSortColumn === null;
  const usePagedDbPath =
    !isGuest &&
    !input.unpaginated &&
    !hasSearch &&
    !hasFieldFilters &&
    !needsInMemorySort;

  if (usePagedDbPath) {
    const offset = (page - 1) * pageSize;
    const orderBy = !input.sortField
      ? { column: "updated_at" as const, ascending: false }
      : {
          column: dbSortColumn ?? ("updated_at" as const),
          ascending: input.sortDir === "asc",
        };

    const [result, countResult] = await Promise.all([
      listPilotRecords(supabase, {
        organizationId: membership.organizationId,
        schema,
        limit: pageSize,
        offset,
        orderBy,
      }),
      countPilotRecords(supabase, {
        organizationId: membership.organizationId,
        schemaId: schema.id,
      }),
    ]);

    if (!result.ok) {
      return { ok: false, error: result.error };
    }
    if (!countResult.ok) {
      return { ok: false, error: countResult.error };
    }

    return {
      ok: true,
      records: result.records,
      layout,
      totalMatched: countResult.count,
      truncated: false,
      page,
      pageSize,
      filtersArePersonal: prefs?.filters != null,
    };
  }

  const result = await listPilotRecords(supabase, {
    organizationId: membership.organizationId,
    schema,
    limit: fetchCap,
    filters: {
      fieldFilters,
      textSearch:
        textPhrases.length > 0
          ? {
              label: input.searchQuery!.trim(),
              phrases: textPhrases,
              matchScope: "all_fields",
            }
          : undefined,
    },
  });

  if (!result.ok) {
    return { ok: false, error: result.error };
  }

  const matched = [...result.records];
  const truncated = matched.length >= fetchCap;

  if (input.sortField) {
    const dir = input.sortDir === "desc" ? -1 : 1;
    const field = schema.fields.find((f) => f.apiName === input.sortField);
    matched.sort((a, b) => {
      const av = sortValueForRecord(a, input.sortField!, field?.type);
      const bv = sortValueForRecord(b, input.sortField!, field?.type);
      if (av < bv) return -1 * dir;
      if (av > bv) return 1 * dir;
      return 0;
    });
  }

  const totalMatched = matched.length;
  const pageRecords = input.unpaginated
    ? matched
    : matched.slice((page - 1) * pageSize, (page - 1) * pageSize + pageSize);

  return {
    ok: true,
    records: pageRecords,
    layout,
    totalMatched,
    truncated,
    page: input.unpaginated ? 1 : page,
    pageSize: input.unpaginated ? totalMatched || pageSize : pageSize,
    filtersArePersonal: prefs?.filters != null,
  };
}

function sortValueForRecord(
  record: PilotRecordListItem,
  apiName: string,
  fieldType: string | undefined,
): string | number {
  if (apiName === "name") return record.name.toLowerCase();
  if (apiName === "created_at") {
    return record.createdAt ? Date.parse(record.createdAt) || 0 : 0;
  }
  if (apiName === "updated_at") {
    return record.updatedAt ? Date.parse(record.updatedAt) || 0 : 0;
  }
  if (apiName === "created_by") {
    return (record.createdByLabel ?? record.createdBy ?? "").toLowerCase();
  }
  if (apiName === "updated_by") {
    return (record.updatedByLabel ?? record.updatedBy ?? "").toLowerCase();
  }
  const raw = record.customData[apiName];
  if (raw == null || raw === "") return "";
  if (typeof raw === "object" && raw !== null) {
    if ("label" in raw) return String((raw as { label?: unknown }).label ?? "").toLowerCase();
    if ("name" in raw) return String((raw as { name?: unknown }).name ?? "").toLowerCase();
  }
  if (fieldType === "number" || fieldType === "currency" || fieldType === "percent") {
    const n = typeof raw === "number" ? raw : Number.parseFloat(String(raw));
    return Number.isFinite(n) ? n : 0;
  }
  if (fieldType === "checkbox") {
    return raw === true || raw === "true" ? 1 : 0;
  }
  return String(raw).toLowerCase();
}

export async function updateStandardViewRecordFieldAction(input: {
  viewId: string;
  recordId: string;
  /** Sparse field map (supports address/lookup compound keys). */
  values: Record<string, string>;
}): Promise<{ ok: true; record: PilotRecordListItem } | { ok: false; error: string }> {
  unstable_noStore();
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();
  const locale = await getAppLocale();

  const detail = await getStandardViewDetailAction(input.viewId);
  if (!detail.ok) return detail;
  if (!detail.data.permissions.canUpdate) {
    return { ok: false, error: "You do not have permission to update records." };
  }

  if (Object.keys(input.values).length === 0) {
    return { ok: false, error: "No field values provided." };
  }

  const capabilities = await getMemberPermissionCapabilities(
    supabase,
    membership.organizationId,
    membership.userId,
  );
  const values = sanitizeRecordValues(
    detail.data.schema.id,
    detail.data.schema.fields,
    input.values,
    capabilities,
  );
  if (Object.keys(values).length === 0) {
    return { ok: false, error: "You do not have permission to edit these fields." };
  }

  const result = await updatePilotRecord(supabase, {
    organizationId: membership.organizationId,
    userId: membership.userId,
    schema: detail.data.schema,
    recordId: input.recordId,
    values,
    locale,
  });

  if (!result.ok) {
    return { ok: false, error: result.error };
  }

  const refreshed = await getPilotRecord(supabase, {
    organizationId: membership.organizationId,
    schema: detail.data.schema,
    recordId: input.recordId,
  });

  if (!refreshed.ok) {
    return { ok: false, error: refreshed.error };
  }

  return { ok: true, record: refreshed.record };
}

export async function saveStandardViewUserPreferencesAction(input: {
  viewId: string;
  columns?: string[] | null;
  filters?: StandardViewStoredFilter[] | null;
  preferredViewType?: StandardViewType | null;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  unstable_noStore();
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();

  const viewResult = await getStandardViewById(
    supabase,
    membership.organizationId,
    input.viewId,
  );
  if (!viewResult.data) {
    return { ok: false, error: "View not found" };
  }

  const existing = await getStandardViewUserPreferences(
    supabase,
    membership.userId,
    input.viewId,
  );

  const nextColumns =
    input.columns === undefined ? (existing.data?.columns ?? null) : input.columns;
  const nextFilters =
    input.filters === undefined ? (existing.data?.filters ?? null) : input.filters;
  const nextType =
    input.preferredViewType === undefined
      ? (existing.data?.preferredViewType ?? null)
      : input.preferredViewType;

  if (existing.data) {
    const { error } = await supabase
      .from("standard_view_user_preferences")
      .update({
        columns: nextColumns,
        filters: nextFilters,
        preferred_view_type: nextType,
        updated_at: new Date().toISOString(),
      })
      .eq("id", existing.data.id);
    if (error) return { ok: false, error: error.message };
  } else {
    const { error } = await supabase.from("standard_view_user_preferences").insert({
      user_id: membership.userId,
      view_id: input.viewId,
      columns: nextColumns,
      filters: nextFilters,
      preferred_view_type: nextType,
    });
    if (error) return { ok: false, error: error.message };
  }

  return { ok: true };
}

export async function updateStandardViewDefinitionAction(input: {
  viewId: string;
  title?: string;
  columns?: string[];
  filters?: StandardViewStoredFilter[];
  searchFields?: string[];
  viewType?: StandardViewType;
  allowedTypes?: StandardViewType[];
  kanbanFieldApiName?: string | null;
  showInOperations?: boolean;
  operationsSortOrder?: number | null;
}): Promise<{ ok: true; view: StandardViewRecord } | { ok: false; error: string }> {
  unstable_noStore();
  const admin = await requireAdminMembership();
  if (!admin.ok) return admin;
  const { membership } = admin;
  const supabase = await createClient();

  const existing = await getStandardViewById(
    supabase,
    membership.organizationId,
    input.viewId,
  );
  if (!existing.data) {
    return { ok: false, error: "View not found" };
  }

  if (input.showInOperations === true && !existing.data.showInOperations) {
    const schemasResult = await listCustomObjectSchemasEnsuringDefaults(
      supabase,
      membership.organizationId,
    );
    const schema = schemasResult.data?.find((s) => s.id === existing.data!.schemaId);
    if (schema && isDashboardsSchema(schema)) {
      return {
        ok: false,
        error: "Dashboards cannot be pinned to the Operations header.",
      };
    }
    const count = await countOperationsShortcuts(
      supabase,
      membership.organizationId,
      input.viewId,
    );
    if (count >= STANDARD_VIEWS_OPS_MAX) {
      return {
        ok: false,
        error: `Operations header is full (${STANDARD_VIEWS_OPS_MAX}/${STANDARD_VIEWS_OPS_MAX}). Turn one shortcut off first.`,
      };
    }
  }

  const patch: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };
  if (input.title !== undefined) patch.title = input.title.trim();
  if (input.columns !== undefined) patch.columns = input.columns;
  if (input.filters !== undefined) patch.filters = input.filters;
  if (input.searchFields !== undefined) patch.search_fields = input.searchFields;
  if (input.viewType !== undefined) patch.view_type = input.viewType;
  if (input.allowedTypes !== undefined) patch.allowed_types = input.allowedTypes;
  if (input.kanbanFieldApiName !== undefined) {
    patch.kanban_field_api_name = input.kanbanFieldApiName;
  }
  if (input.showInOperations !== undefined) {
    patch.show_in_operations = input.showInOperations;
  }
  if (input.operationsSortOrder !== undefined) {
    patch.operations_sort_order = input.operationsSortOrder;
  }

  const { data, error } = await supabase
    .from("standard_views")
    .update(patch)
    .eq("id", input.viewId)
    .eq("organization_id", membership.organizationId)
    .select("*")
    .single();

  if (error || !data) {
    return { ok: false, error: error?.message ?? "Update failed" };
  }

  revalidateStandardViews();
  return { ok: true, view: mapViewRow(data) };
}

export async function createUserStandardViewCategoryAction(input: {
  name: string;
}): Promise<
  { ok: true; category: StandardViewUserCategory } | { ok: false; error: string }
> {
  unstable_noStore();
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();
  const name = input.name.trim();
  if (!name) return { ok: false, error: "Name is required" };

  const { data: existing } = await supabase
    .from("standard_view_user_categories")
    .select("id")
    .eq("organization_id", membership.organizationId)
    .eq("user_id", membership.userId);
  const sortOrder = existing?.length ?? 0;

  const { data, error } = await supabase
    .from("standard_view_user_categories")
    .insert({
      organization_id: membership.organizationId,
      user_id: membership.userId,
      name,
      sort_order: sortOrder,
      label_color: "#64748b",
    })
    .select("*")
    .single();

  if (error || !data) {
    return { ok: false, error: error?.message ?? "Create failed" };
  }

  revalidateStandardViews();
  return {
    ok: true,
    category: {
      id: data.id,
      organizationId: data.organization_id,
      userId: data.user_id,
      name: data.name,
      sortOrder: data.sort_order,
      labelColor: data.label_color ?? "#64748b",
      createdAt: data.created_at,
      updatedAt: data.updated_at,
    },
  };
}

export async function renameUserStandardViewCategoryAction(input: {
  categoryId: string;
  name: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  unstable_noStore();
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();
  const name = input.name.trim();
  if (!name) return { ok: false, error: "Name is required" };

  const { error } = await supabase
    .from("standard_view_user_categories")
    .update({ name, updated_at: new Date().toISOString() })
    .eq("id", input.categoryId)
    .eq("user_id", membership.userId)
    .eq("organization_id", membership.organizationId);

  if (error) return { ok: false, error: error.message };
  revalidateStandardViews();
  return { ok: true };
}

export async function deleteUserStandardViewCategoryAction(input: {
  categoryId: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  unstable_noStore();
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();

  await supabase
    .from("standard_view_user_sidebar_items")
    .update({ category_id: null, updated_at: new Date().toISOString() })
    .eq("category_id", input.categoryId)
    .eq("user_id", membership.userId);

  const { error } = await supabase
    .from("standard_view_user_categories")
    .delete()
    .eq("id", input.categoryId)
    .eq("user_id", membership.userId)
    .eq("organization_id", membership.organizationId);

  if (error) return { ok: false, error: error.message };
  revalidateStandardViews();
  return { ok: true };
}

export async function updateUserStandardViewCategoryAction(input: {
  categoryId: string;
  labelColor?: string | null;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  unstable_noStore();
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();

  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (input.labelColor !== undefined) patch.label_color = input.labelColor;

  const { error } = await supabase
    .from("standard_view_user_categories")
    .update(patch)
    .eq("id", input.categoryId)
    .eq("user_id", membership.userId)
    .eq("organization_id", membership.organizationId);

  if (error) return { ok: false, error: error.message };
  revalidateStandardViews();
  return { ok: true };
}

export async function updateUserSidebarItemAction(input: {
  itemId: string;
  title?: string;
  icon?: string;
  color?: string;
  categoryId?: string | null;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  unstable_noStore();
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();

  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (input.title !== undefined) {
    const title = input.title.trim();
    if (!title) return { ok: false, error: "Title is required" };
    patch.title = title;
  }
  if (input.icon !== undefined) patch.icon = input.icon;
  if (input.color !== undefined) patch.color = input.color;
  if (input.categoryId !== undefined) patch.category_id = input.categoryId;

  const { error } = await supabase
    .from("standard_view_user_sidebar_items")
    .update(patch)
    .eq("id", input.itemId)
    .eq("user_id", membership.userId)
    .eq("organization_id", membership.organizationId);

  if (error) return { ok: false, error: error.message };
  revalidateStandardViews();
  return { ok: true };
}

export async function reorderUserSidebarAction(input: {
  categories: Array<{ id: string; sortOrder: number }>;
  items: Array<{ id: string; categoryId: string | null; sortOrder: number }>;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  unstable_noStore();
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();
  const now = new Date().toISOString();

  for (const cat of input.categories) {
    const { error } = await supabase
      .from("standard_view_user_categories")
      .update({ sort_order: cat.sortOrder, updated_at: now })
      .eq("id", cat.id)
      .eq("user_id", membership.userId)
      .eq("organization_id", membership.organizationId);
    if (error) return { ok: false, error: error.message };
  }

  for (const item of input.items) {
    const { error } = await supabase
      .from("standard_view_user_sidebar_items")
      .update({
        category_id: item.categoryId,
        sort_order: item.sortOrder,
        updated_at: now,
      })
      .eq("id", item.id)
      .eq("user_id", membership.userId)
      .eq("organization_id", membership.organizationId);
    if (error) return { ok: false, error: error.message };
  }

  revalidateStandardViews();
  return { ok: true };
}

/** Org-level default style used when seeding new member sidebars / admin create. */
export async function updateStandardViewObjectSettingAction(input: {
  schemaId: string;
  categoryId?: string | null;
  icon?: string;
  color?: string;
  sortOrder?: number;
  visible?: boolean;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  unstable_noStore();
  const admin = await requireAdminMembership();
  if (!admin.ok) return admin;
  const { membership } = admin;
  const supabase = await createClient();

  const { data: existing } = await supabase
    .from("standard_view_object_settings")
    .select("id")
    .eq("organization_id", membership.organizationId)
    .eq("schema_id", input.schemaId)
    .maybeSingle();

  const patch: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };
  if (input.categoryId !== undefined) patch.category_id = input.categoryId;
  if (input.icon !== undefined) patch.icon = input.icon;
  if (input.color !== undefined) patch.color = input.color;
  if (input.sortOrder !== undefined) patch.sort_order = input.sortOrder;
  if (input.visible !== undefined) patch.visible = input.visible;

  if (existing) {
    const { error } = await supabase
      .from("standard_view_object_settings")
      .update(patch)
      .eq("id", existing.id);
    if (error) return { ok: false, error: error.message };
  } else {
    const { error } = await supabase.from("standard_view_object_settings").insert({
      organization_id: membership.organizationId,
      schema_id: input.schemaId,
      category_id: input.categoryId ?? null,
      icon: input.icon ?? "box",
      color: input.color ?? "#64748b",
      sort_order: input.sortOrder ?? 0,
      visible: input.visible ?? true,
    });
    if (error) return { ok: false, error: error.message };
  }

  revalidateStandardViews();
  return { ok: true };
}

/** Admin: remove a Standard View (drops it from every member sidebar). */
export async function deleteStandardViewAction(input: {
  viewId: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  unstable_noStore();
  const admin = await requireAdminMembership();
  if (!admin.ok) return admin;
  const { membership } = admin;
  const supabase = await createClient();

  const { data: view, error: loadError } = await supabase
    .from("standard_views")
    .select("id, schema_id")
    .eq("id", input.viewId)
    .eq("organization_id", membership.organizationId)
    .maybeSingle();

  if (loadError) return { ok: false, error: loadError.message };
  if (!view) return { ok: false, error: "View not found" };

  const { error: deleteError } = await supabase
    .from("standard_views")
    .delete()
    .eq("id", view.id)
    .eq("organization_id", membership.organizationId);

  if (deleteError) return { ok: false, error: deleteError.message };

  await supabase
    .from("standard_view_object_settings")
    .delete()
    .eq("organization_id", membership.organizationId)
    .eq("schema_id", view.schema_id);

  revalidateStandardViews();
  return { ok: true };
}

export async function createStandardViewAction(input: {
  schemaId: string;
  title: string;
  viewType: StandardViewType;
  kanbanFieldApiName?: string | null;
  showInOperations?: boolean;
  icon?: string;
  color?: string;
  categoryId?: string | null;
}): Promise<{ ok: true; viewId: string } | { ok: false; error: string }> {
  unstable_noStore();
  const admin = await requireAdminMembership();
  if (!admin.ok) return admin;
  const { membership } = admin;
  const supabase = await createClient();

  const schemasResult = await listCustomObjectSchemasEnsuringDefaults(
    supabase,
    membership.organizationId,
  );
  const schema = schemasResult.data?.find((s) => s.id === input.schemaId);
  if (!schema) return { ok: false, error: "Object not found" };
  if (isDashboardsSchema(schema)) {
    return {
      ok: false,
      error: "Dashboards live under Views → Dashboards, not as a new Standard view.",
    };
  }

  const title = input.title.trim() || schema.name;
  const allowedTypes: StandardViewType[] =
    input.viewType === "kanban" ? ["list", "kanban"] : ["list"];
  const kanbanField =
    input.viewType === "kanban" ? (input.kanbanFieldApiName ?? null) : null;

  if (input.viewType === "kanban" && !kanbanField) {
    return { ok: false, error: "Select a picklist field for kanban columns." };
  }

  const showInOperations = Boolean(input.showInOperations);
  if (showInOperations) {
    const count = await countOperationsShortcuts(supabase, membership.organizationId);
    if (count >= STANDARD_VIEWS_OPS_MAX) {
      return {
        ok: false,
        error: `Operations header is full (${STANDARD_VIEWS_OPS_MAX}/${STANDARD_VIEWS_OPS_MAX}). Turn one shortcut off first.`,
      };
    }
  }

  const defaultColumns = schema.fields.slice(0, 6).map((f) => f.apiName);
  const searchFields = schema.fields
    .filter((f) => f.type === "text_short" || f.type === "email" || f.apiName === "name")
    .slice(0, 3)
    .map((f) => f.apiName);

  const { data: view, error } = await supabase
    .from("standard_views")
    .insert({
      organization_id: membership.organizationId,
      schema_id: input.schemaId,
      title,
      view_type: input.viewType,
      allowed_types: allowedTypes,
      kanban_field_api_name: kanbanField,
      columns: defaultColumns,
      filters: [],
      search_fields: searchFields.length > 0 ? searchFields : defaultColumns.slice(0, 1),
      is_seeded: false,
      show_in_operations: showInOperations,
      operations_sort_order: showInOperations ? 100 : null,
      created_by: membership.userId,
    })
    .select("id")
    .single();

  if (error || !view) {
    return { ok: false, error: error?.message ?? "Create failed" };
  }

  await updateStandardViewObjectSettingAction({
    schemaId: input.schemaId,
    categoryId: input.categoryId,
    icon: input.icon,
    color: input.color,
    visible: true,
  });

  revalidateStandardViews();
  return { ok: true, viewId: view.id };
}

export async function cloneStandardViewToLiveViewAction(
  viewId: string,
): Promise<{ ok: true; liveViewId: string } | { ok: false; error: string }> {
  unstable_noStore();
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();
  const locale = await getAppLocale();

  const detail = await getStandardViewDetailAction(viewId);
  if (!detail.ok) return detail;

  const { view, layout, schema } = detail.data;
  const typeLabel = layout.viewType === "kanban" ? "kanban board" : "list table";
  const columnNames = layout.columns.join(", ");
  const prompt = [
    `Create a Live view for ${schema.name} as a ${typeLabel}.`,
    layout.viewType === "kanban" && layout.kanbanFieldApiName
      ? `Kanban columns based on field ${layout.kanbanFieldApiName}.`
      : null,
    columnNames ? `Show columns: ${columnNames}.` : null,
    `Cloned from Standard View "${view.title}".`,
  ]
    .filter(Boolean)
    .join(" ");

  const baseTitle = view.title.trim() || schema.name;
  const { data: existingCloneTitles } = await supabase
    .from("live_views")
    .select("title")
    .eq("organization_id", membership.organizationId)
    .ilike("title", `${escapeIlikePrefix(baseTitle)} Clone V%`);
  const cloneTitle = nextStandardViewCloneTitle(
    baseTitle,
    (existingCloneTitles ?? []).map((row) => String(row.title ?? "")),
  );

  const { data: org } = await supabase
    .from("organizations")
    .select("ai_model, live_view_model, live_view_model_mode")
    .eq("id", membership.organizationId)
    .maybeSingle();

  const schemasResult = await listCustomObjectSchemasEnsuringDefaults(
    supabase,
    membership.organizationId,
  );
  if (!schemasResult.data) {
    return { ok: false, error: schemasResult.error ?? "Schemas unavailable" };
  }

  const toolInput: CreateLiveViewInput = {
    prompt,
    title: cloneTitle,
    object_names: [schema.name],
  };

  const result = await createLiveView({
    schemas: schemasResult.data,
    toolInput,
    userMessage: prompt,
    organizationId: membership.organizationId,
    userId: membership.userId,
    pilotModel: org?.ai_model ?? null,
    liveViewModel: org?.live_view_model ?? null,
    liveViewModelMode: org?.live_view_model_mode ?? "auto",
    locale,
  });

  if (!result.ok) {
    return { ok: false, error: result.error };
  }

  revalidatePath("/dashboard/views");
  return { ok: true, liveViewId: result.viewId };
}

export async function listSchemaPicklistFieldsAction(
  schemaId: string,
): Promise<
  | { ok: true; fields: Array<{ apiName: string; name: string }> }
  | { ok: false; error: string }
> {
  unstable_noStore();
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();
  const schemasResult = await listCustomObjectSchemasEnsuringDefaults(
    supabase,
    membership.organizationId,
  );
  const schema = schemasResult.data?.find((s) => s.id === schemaId);
  if (!schema) return { ok: false, error: "Object not found" };
  return {
    ok: true,
    fields: schema.fields
      .filter((f) => isPicklistFieldType(f.type))
      .map((f) => ({ apiName: f.apiName, name: f.name })),
  };
}
