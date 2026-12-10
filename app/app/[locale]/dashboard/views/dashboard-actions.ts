"use server";

import { revalidatePath } from "next/cache";
import { unstable_noStore } from "next/cache";

import { getChartWidgetData } from "@/lib/dashboards/chart-data";
import { CHART_SCAN_CAP } from "@/lib/dashboards/constants";
import { createDashboardWithLayout } from "@/lib/dashboards/create-dashboard";
import {
  evaluateFilterGroup,
  getRecordFieldRaw,
} from "@/lib/dashboards/filters";
import {
  getPageLayoutById,
  savePageLayoutTree,
  softDeletePageLayout,
  type SavePageLayoutTreePayload,
} from "@/lib/dashboards/page-layouts-db";
import {
  DASHBOARDS_OBJECT_API_NAME,
  PAGE_LAYOUT_ID_FIELD,
  type ChartConfiguration,
  type DashboardFilterGroup,
  type PageLayout,
} from "@/lib/dashboards/types";
import type { PilotRecordListItem } from "@/lib/workspace/pilot-records";
import { createClient } from "@/lib/supabase/server";
import { listCustomObjectSchemasEnsuringDefaults } from "@/lib/workspace/custom-object-schemas";
import { getMemberPermissionCapabilities } from "@/lib/workspace/member-permissions";
import { requireWorkspaceMembership } from "@/lib/workspace/membership";
import {
  canAccessDashboardFeature,
  type DashboardFeatureAction,
} from "@/lib/workspace/permission-profiles";
import { getSelectOptionsForField } from "@/lib/workspace/select-field";
import {
  deletePilotRecord,
  getPilotRecord,
  listPilotRecords,
  updatePilotRecord,
} from "@/lib/workspace/pilot-records";

type ChartSourceFieldPayload = {
  apiName: string;
  name: string;
  type: string;
  selectOptions?: Array<{ apiName: string; label: string }>;
};

async function requireDashboardFeature(
  action: DashboardFeatureAction,
): Promise<
  | {
      ok: true;
      membership: Awaited<ReturnType<typeof requireWorkspaceMembership>>;
      supabase: Awaited<ReturnType<typeof createClient>>;
    }
  | { ok: false; error: string }
> {
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();
  const capabilities = await getMemberPermissionCapabilities(
    supabase,
    membership.organizationId,
    membership.userId,
  );
  if (!canAccessDashboardFeature(capabilities, action)) {
    return {
      ok: false,
      error: "You do not have permission to use dashboards.",
    };
  }
  return { ok: true, membership, supabase };
}

function mapChartSourceField(field: {
  apiName: string;
  name: string;
  type: string;
  selectOptions?: Array<{ apiName: string; label: string }>;
}): ChartSourceFieldPayload {
  const selectOptions = getSelectOptionsForField(field).map((option) => ({
    apiName: option.apiName,
    label: option.label,
  }));
  return {
    apiName: field.apiName,
    name: field.name,
    type: field.type,
    ...(selectOptions.length > 0 ? { selectOptions } : {}),
  };
}

function revalidateDashboards() {
  revalidatePath("/dashboard/views");
  revalidatePath("/dashboard/views/standard");
  revalidatePath("/dashboard/views/dashboards");
}

function pageLayoutIdFromRecord(
  customData: Record<string, unknown> | undefined,
): string | null {
  const raw = customData?.[PAGE_LAYOUT_ID_FIELD];
  return typeof raw === "string" && raw.trim() ? raw.trim() : null;
}

export async function createDashboardAction(input?: {
  title?: string;
}): Promise<
  | { ok: true; recordId: string; layoutId: string; layout: PageLayout }
  | { ok: false; error: string }
> {
  unstable_noStore();
  const access = await requireDashboardFeature("create");
  if (!access.ok) return access;
  const { membership, supabase } = access;
  const schemasResult = await listCustomObjectSchemasEnsuringDefaults(
    supabase,
    membership.organizationId,
  );
  if (schemasResult.error) {
    return { ok: false, error: schemasResult.error };
  }
  const schemas = schemasResult.data;

  const result = await createDashboardWithLayout({
    client: supabase,
    orgId: membership.organizationId,
    userId: membership.userId,
    schemas,
    title: input?.title,
  });

  if (result.ok) revalidateDashboards();
  return result;
}

export async function loadDashboardBuilderAction(input: {
  recordId: string;
}): Promise<
  | {
      ok: true;
      recordId: string;
      title: string;
      layout: PageLayout;
      schemas: Array<{ id: string; name: string; apiName: string }>;
    }
  | { ok: false; error: string }
> {
  unstable_noStore();
  const access = await requireDashboardFeature("read");
  if (!access.ok) return access;
  const { membership, supabase } = access;
  const schemasResult = await listCustomObjectSchemasEnsuringDefaults(
    supabase,
    membership.organizationId,
  );
  if (schemasResult.error) {
    return { ok: false, error: schemasResult.error };
  }
  const schemas = schemasResult.data;
  const dashSchema = schemas.find((s) => s.apiName === DASHBOARDS_OBJECT_API_NAME);
  if (!dashSchema) {
    return { ok: false, error: "Dashboards object is not available in this workspace." };
  }

  const record = await getPilotRecord(supabase, {
    organizationId: membership.organizationId,
    schema: dashSchema,
    recordId: input.recordId,
  });
  if (!record.ok) return { ok: false, error: record.error };

  const layoutId = pageLayoutIdFromRecord(record.record.customData);
  if (!layoutId) {
    return { ok: false, error: "This dashboard has no page layout." };
  }

  const layout = await getPageLayoutById(
    supabase,
    membership.organizationId,
    layoutId,
  );
  if (!layout.ok) return layout;

  return {
    ok: true,
    recordId: record.record.id,
    title: record.record.name,
    layout: layout.layout,
    schemas: schemas.map((s) => ({
      id: s.id,
      name: s.name,
      apiName: s.apiName,
    })),
  };
}

export async function saveDashboardBuilderAction(input: {
  recordId: string;
  title: string;
  layout: SavePageLayoutTreePayload & { id: string };
}): Promise<{ ok: true } | { ok: false; error: string }> {
  unstable_noStore();
  const access = await requireDashboardFeature("edit");
  if (!access.ok) return access;
  const { membership, supabase } = access;
  const schemasResult = await listCustomObjectSchemasEnsuringDefaults(
    supabase,
    membership.organizationId,
  );
  if (schemasResult.error) {
    return { ok: false, error: schemasResult.error };
  }
  const schemas = schemasResult.data;
  const dashSchema = schemas.find((s) => s.apiName === DASHBOARDS_OBJECT_API_NAME);
  if (!dashSchema) {
    return { ok: false, error: "Dashboards object is not available in this workspace." };
  }

  const title = input.title.trim().slice(0, 200) || "Untitled";
  const saveLayout = await savePageLayoutTree(
    supabase,
    membership.organizationId,
    input.layout.id,
    { name: title, tabs: input.layout.tabs },
  );
  if (!saveLayout.ok) return saveLayout;

  const updated = await updatePilotRecord(supabase, {
    organizationId: membership.organizationId,
    userId: membership.userId,
    schema: dashSchema,
    recordId: input.recordId,
    values: {
      name: title,
      [PAGE_LAYOUT_ID_FIELD]: input.layout.id,
    },
  });
  if (!updated.ok) return { ok: false, error: updated.error };

  revalidateDashboards();
  return { ok: true };
}

export async function deleteDashboardAction(input: {
  recordId: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  unstable_noStore();
  const access = await requireDashboardFeature("delete");
  if (!access.ok) return access;
  const { membership, supabase } = access;
  const schemasResult = await listCustomObjectSchemasEnsuringDefaults(
    supabase,
    membership.organizationId,
  );
  if (schemasResult.error) {
    return { ok: false, error: schemasResult.error };
  }
  const schemas = schemasResult.data;
  const dashSchema = schemas.find((s) => s.apiName === DASHBOARDS_OBJECT_API_NAME);
  if (!dashSchema) {
    return { ok: false, error: "Dashboards object is not available in this workspace." };
  }

  const record = await getPilotRecord(supabase, {
    organizationId: membership.organizationId,
    schema: dashSchema,
    recordId: input.recordId,
  });
  if (!record.ok) return { ok: false, error: record.error };

  const layoutId = pageLayoutIdFromRecord(record.record.customData);
  const deleted = await deletePilotRecord(supabase, {
    organizationId: membership.organizationId,
    schemaId: dashSchema.id,
    recordId: input.recordId,
    schema: dashSchema,
    actorUserId: membership.userId,
  });
  if (!deleted.ok) return { ok: false, error: deleted.error };

  if (layoutId) {
    await softDeletePageLayout(supabase, membership.organizationId, layoutId);
  }

  revalidateDashboards();
  return { ok: true };
}

export async function renameDashboardAction(input: {
  recordId: string;
  title: string;
}): Promise<{ ok: true; title: string } | { ok: false; error: string }> {
  unstable_noStore();
  const access = await requireDashboardFeature("edit");
  if (!access.ok) return access;
  const { membership, supabase } = access;
  const schemasResult = await listCustomObjectSchemasEnsuringDefaults(
    supabase,
    membership.organizationId,
  );
  if (schemasResult.error) {
    return { ok: false, error: schemasResult.error };
  }
  const schemas = schemasResult.data;
  const dashSchema = schemas.find((s) => s.apiName === DASHBOARDS_OBJECT_API_NAME);
  if (!dashSchema) {
    return { ok: false, error: "Dashboards object is not available in this workspace." };
  }

  const record = await getPilotRecord(supabase, {
    organizationId: membership.organizationId,
    schema: dashSchema,
    recordId: input.recordId,
  });
  if (!record.ok) return { ok: false, error: record.error };

  const title = input.title.trim().slice(0, 200) || "Untitled";
  const layoutId = pageLayoutIdFromRecord(record.record.customData);

  if (layoutId) {
    const now = new Date().toISOString();
    const { error: layoutError } = await supabase
      .from("page_layouts")
      .update({ name: title, updated_at: now })
      .eq("id", layoutId)
      .eq("organization_id", membership.organizationId)
      .is("deleted_at", null);
    if (layoutError) {
      return { ok: false, error: layoutError.message };
    }
  }

  const updated = await updatePilotRecord(supabase, {
    organizationId: membership.organizationId,
    userId: membership.userId,
    schema: dashSchema,
    recordId: input.recordId,
    values: {
      name: title,
      ...(layoutId ? { [PAGE_LAYOUT_ID_FIELD]: layoutId } : {}),
    },
  });
  if (!updated.ok) return { ok: false, error: updated.error };

  revalidateDashboards();
  return { ok: true, title };
}

export async function fetchChartWidgetDataAction(input: {
  configuration: ChartConfiguration;
}): Promise<
  | { ok: true; data: ReturnType<typeof getChartWidgetData> }
  | { ok: false; error: string }
> {
  unstable_noStore();
  const access = await requireDashboardFeature("read");
  if (!access.ok) return access;
  const { membership, supabase } = access;
  const schemasResult = await listCustomObjectSchemasEnsuringDefaults(
    supabase,
    membership.organizationId,
  );
  if (schemasResult.error) {
    return { ok: false, error: schemasResult.error };
  }
  const schemas = schemasResult.data;
  const schema = schemas.find((s) => s.id === input.configuration.sourceSchemaId);
  if (!schema) {
    return { ok: false, error: "Chart source object was not found." };
  }

  const listed = await listPilotRecords(supabase, {
    organizationId: membership.organizationId,
    schema,
    limit: CHART_SCAN_CAP,
  });
  if (!listed.ok) return { ok: false, error: listed.error };

  const filtered = input.configuration.filterGroup
    ? evaluateFilterGroup(
        listed.records,
        schema,
        input.configuration.filterGroup,
      )
    : listed.records;

  const data = getChartWidgetData({
    schema,
    records: filtered,
    config: input.configuration,
  });

  return { ok: true, data };
}

export async function listSchemasForChartSourceAction(): Promise<
  | {
      ok: true;
      schemas: Array<{
        id: string;
        name: string;
        apiName: string;
        fields: ChartSourceFieldPayload[];
      }>;
    }
  | { ok: false; error: string }
> {
  unstable_noStore();
  const access = await requireDashboardFeature("read");
  if (!access.ok) return access;
  const { membership, supabase } = access;
  const schemasResult = await listCustomObjectSchemasEnsuringDefaults(
    supabase,
    membership.organizationId,
  );
  if (schemasResult.error) {
    return { ok: false, error: schemasResult.error };
  }
  const schemas = schemasResult.data;

  return {
    ok: true,
    schemas: schemas
      .filter((s) => s.apiName !== DASHBOARDS_OBJECT_API_NAME)
      .map((s) => ({
        id: s.id,
        name: s.name,
        apiName: s.apiName,
        fields: s.fields.map((f) => mapChartSourceField(f)),
      })),
  };
}

export async function listStandardViewsForWidgetAction(): Promise<
  | { ok: true; views: Array<{ id: string; title: string }> }
  | { ok: false; error: string }
> {
  unstable_noStore();
  const access = await requireDashboardFeature("read");
  if (!access.ok) return access;
  const { membership, supabase } = access;
  const { listStandardViews } = await import(
    "@/lib/standard-views/standard-views-db"
  );
  const listed = await listStandardViews(supabase, membership.organizationId);
  if (listed.error) {
    return { ok: false, error: listed.error };
  }
  return {
    ok: true,
    views: listed.data.map((v) => ({ id: v.id, title: v.title })),
  };
}

const VIEW_WIDGET_LIMIT_DEFAULT = 25;
const VIEW_WIDGET_LIMIT_MAX = 50;

function clampViewWidgetLimit(limit: number | null | undefined): number {
  const raw = typeof limit === "number" && Number.isFinite(limit) ? limit : VIEW_WIDGET_LIMIT_DEFAULT;
  return Math.min(VIEW_WIDGET_LIMIT_MAX, Math.max(1, Math.round(raw)));
}

function compareViewWidgetSortValues(a: unknown, b: unknown): number {
  const aEmpty = a === undefined || a === null || a === "";
  const bEmpty = b === undefined || b === null || b === "";
  if (aEmpty && bEmpty) return 0;
  if (aEmpty) return 1;
  if (bEmpty) return -1;
  if (typeof a === "number" && typeof b === "number") {
    return a - b;
  }
  const as = String(a).toLowerCase();
  const bs = String(b).toLowerCase();
  if (as < bs) return -1;
  if (as > bs) return 1;
  return 0;
}

function sortViewWidgetRecords(
  records: PilotRecordListItem[],
  sortField: string | null | undefined,
  sortDir: "asc" | "desc" | null | undefined,
): PilotRecordListItem[] {
  if (!sortField?.trim()) {
    return records;
  }
  const dir = sortDir === "desc" ? -1 : 1;
  return [...records].sort((left, right) => {
    const av = getRecordFieldRaw(left, sortField);
    const bv = getRecordFieldRaw(right, sortField);
    return compareViewWidgetSortValues(av, bv) * dir;
  });
}

function viewWidgetFieldList(
  schemaFields: ChartSourceFieldPayload[],
): ChartSourceFieldPayload[] {
  const seen = new Set<string>();
  const out: ChartSourceFieldPayload[] = [];
  for (const field of [
    { apiName: "name", name: "Name", type: "text_short" },
    ...schemaFields.filter((f) => f.apiName !== PAGE_LAYOUT_ID_FIELD),
  ]) {
    if (seen.has(field.apiName)) continue;
    seen.add(field.apiName);
    out.push(field);
  }
  return out;
}

/** Schema + default columns for view-widget settings (no record scan). */
export async function loadViewWidgetMetaAction(input: {
  viewId: string;
}): Promise<
  | {
      ok: true;
      title: string;
      schemaId: string;
      schemaName: string;
      defaultColumns: string[];
      fields: ChartSourceFieldPayload[];
    }
  | { ok: false; error: string }
> {
  unstable_noStore();
  const access = await requireDashboardFeature("read");
  if (!access.ok) return access;
  if (!input.viewId.trim()) {
    return { ok: false, error: "View is required." };
  }

  const { getStandardViewDetailAction } = await import(
    "@/app/[locale]/dashboard/views/standard-actions"
  );
  const detail = await getStandardViewDetailAction(input.viewId);
  if (!detail.ok) {
    return { ok: false, error: detail.error };
  }

  return {
    ok: true,
    title: detail.data.view.title,
    schemaId: detail.data.schema.id,
    schemaName: detail.data.schema.name,
    defaultColumns: detail.data.layout.columns.filter(
      (c) => c !== PAGE_LAYOUT_ID_FIELD,
    ),
    fields: viewWidgetFieldList(
      detail.data.schema.fields.map((f) => mapChartSourceField(f)),
    ),
  };
}

/** Compact list payload for embedding a Standard View inside a dashboard widget. */
export async function loadViewWidgetDataAction(input: {
  viewId: string;
  columns?: string[] | null;
  filterGroup?: DashboardFilterGroup | null;
  sortField?: string | null;
  sortDir?: "asc" | "desc";
  limit?: number;
}): Promise<
  | {
      ok: true;
      title: string;
      schemaId: string;
      columns: string[];
      defaultColumns: string[];
      fields: ChartSourceFieldPayload[];
      records: Array<{
        id: string;
        name: string;
        customData: Record<string, unknown>;
        createdAt: string | null;
        updatedAt: string | null;
        createdBy: string | null;
        updatedBy: string | null;
        createdByLabel?: string;
        updatedByLabel?: string;
      }>;
    }
  | { ok: false; error: string }
> {
  unstable_noStore();
  const access = await requireDashboardFeature("read");
  if (!access.ok) return access;
  if (!input.viewId.trim()) {
    return { ok: false, error: "View is required." };
  }

  const limit = clampViewWidgetLimit(input.limit);
  const { loadStandardViewWorkspaceAction } = await import(
    "@/app/[locale]/dashboard/views/standard-actions"
  );
  const loaded = await loadStandardViewWorkspaceAction({
    viewId: input.viewId,
    page: 1,
    unpaginated: true,
  });
  if (!loaded.ok) {
    return { ok: false, error: loaded.error };
  }

  const schema = loaded.detail.schema;
  const defaultColumns = loaded.detail.layout.columns.filter(
    (c) => c !== PAGE_LAYOUT_ID_FIELD,
  );
  const columns =
    input.columns && input.columns.length > 0
      ? input.columns.filter((c) => c !== PAGE_LAYOUT_ID_FIELD)
      : defaultColumns;

  let records = loaded.records;
  if (input.filterGroup?.rules.length) {
    records = evaluateFilterGroup(records, schema, input.filterGroup);
  }
  records = sortViewWidgetRecords(records, input.sortField, input.sortDir);
  records = records.slice(0, limit);

  return {
    ok: true,
    title: loaded.detail.view.title,
    schemaId: schema.id,
    columns,
    defaultColumns,
    fields: viewWidgetFieldList(
      schema.fields.map((f) => mapChartSourceField(f)),
    ),
    records,
  };
}
