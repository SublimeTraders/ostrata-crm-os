import { resolveReportListFilters } from "@/lib/operations/pilot-report-filters";
import { PILOT_SEARCH_LIMITS } from "@/lib/operations/pilot-search-config";
import { defaultReportColumnApiNames } from "@/lib/operations/parse-report-args";
import {
  buildColumns,
  recordsToRows,
  resolveSchemaField,
} from "@/lib/operations/pilot-report-builder";
import { resolveObjectSchema } from "@/lib/operations/resolve-object-schema";
import { formatFieldValueForDisplay } from "@/lib/operations/record-display";
import type {
  ChartDataPoint,
  DashboardQuerySpec,
  DashboardWidgetResult,
  DashboardWidgetSpec,
  FilterControlSpec,
  PilotDashboardMeta,
  PilotSearchFiltersSpec,
} from "@/lib/operations/types";
import { createClient } from "@/lib/supabase/server";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import { listPilotRecords } from "@/lib/workspace/pilot-records";
import type { PilotRecordListItem } from "@/lib/workspace/pilot-records";
import { requireWorkspaceMembership } from "@/lib/workspace/membership";
import { getWorkspaceDefaultCurrency } from "@/lib/workspace/workspace-settings";

export type BuildPilotDashboardInput = {
  schemas: CustomObjectSchemaListItem[];
  objectName?: string;
  schemaId?: string;
  filters?: PilotSearchFiltersSpec;
  widgets: DashboardWidgetSpec[];
  title?: string;
  userMessage?: string;
};

function buildFilterControls(
  schema: CustomObjectSchemaListItem,
  filters?: PilotSearchFiltersSpec,
): FilterControlSpec[] {
  const controls: FilterControlSpec[] = [
    {
      kind: "date_range",
      field: "created",
      label: "Created",
      value: filters?.created_date_range,
    },
    {
      kind: "date_range",
      field: "updated",
      label: "Updated",
      value: filters?.updated_date_range,
    },
  ];

  for (const field of schema.fields) {
    if (!field.type.startsWith("select:") && !field.selectOptions?.length) {
      continue;
    }
    const options =
      field.selectOptions?.map((o) => ({
        label: o.label,
        apiName: o.apiName,
      })) ??
      field.type
        .slice("select:".length)
        .split("·")
        .map((label) => ({ label: label.trim(), apiName: label.trim() }))
        .filter((o) => o.label);

    if (options.length === 0) continue;

    const existing = filters?.field_filters?.find(
      (f) => f.field.toLowerCase() === field.apiName.toLowerCase(),
    );

    controls.push({
      kind: "picklist",
      field: field.apiName,
      label: field.name,
      options,
      value: existing?.value ?? existing?.values?.[0],
    });
    if (controls.length >= 5) break;
  }

  return controls;
}

function aggregateSeries(
  schema: CustomObjectSchemaListItem,
  records: PilotRecordListItem[],
  widget: DashboardWidgetSpec,
  workspaceDefaultCurrency?: string,
): ChartDataPoint[] {
  const groupField = widget.groupBy
    ? resolveSchemaField(schema, widget.groupBy)
    : schema.fields.find((f) => f.apiName === "stage" || f.apiName === "status");
  if (!groupField) {
    return [{ name: "All", value: records.length }];
  }

  const buckets = new Map<string, { label: string; count: number }>();
  for (const record of records) {
    const label =
      formatFieldValueForDisplay(
        groupField,
        record.customData[groupField.apiName],
        workspaceDefaultCurrency,
      ) || "(blank)";
    const key = label.toLowerCase();
    const existing = buckets.get(key) ?? { label, count: 0 };
    existing.count += 1;
    buckets.set(key, existing);
  }

  return [...buckets.values()]
    .map((bucket) => ({ name: bucket.label, value: bucket.count }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 12);
}

function buildWidgetResults(
  schema: CustomObjectSchemaListItem,
  records: PilotRecordListItem[],
  widgets: DashboardWidgetSpec[],
  workspaceDefaultCurrency?: string,
): DashboardWidgetResult[] {
  return widgets.map((widget) => {
    switch (widget.type) {
      case "metric": {
        return {
          id: widget.id,
          type: widget.type,
          title: widget.title,
          metricValue: String(records.length),
          metricLabel: schema.name,
        };
      }
      case "table": {
        const apiNames = widget.columnApiNames?.length
          ? widget.columnApiNames
          : defaultReportColumnApiNames(schema);
        const columns = buildColumns(schema, apiNames);
        const limit = widget.limit ?? 10;
        const rows = recordsToRows(
          schema,
          records.slice(0, limit),
          columns,
          workspaceDefaultCurrency,
        );
        return {
          id: widget.id,
          type: widget.type,
          title: widget.title,
          tableColumns: columns,
          tableRows: rows,
        };
      }
      case "bar":
      case "line":
      case "pie": {
        return {
          id: widget.id,
          type: widget.type,
          title: widget.title,
          series: aggregateSeries(schema, records, widget, workspaceDefaultCurrency),
        };
      }
      default:
        return {
          id: widget.id,
          type: "metric",
          title: widget.title,
          metricValue: String(records.length),
          metricLabel: schema.name,
        };
    }
  });
}

export function defaultDashboardWidgets(schema: CustomObjectSchemaListItem): DashboardWidgetSpec[] {
  const groupField =
    schema.fields.find((f) => f.apiName === "stage") ??
    schema.fields.find((f) => f.apiName === "status") ??
    schema.fields.find((f) => f.type.startsWith("select:"));

  const widgets: DashboardWidgetSpec[] = [
    {
      id: "metric-total",
      type: "metric",
      title: `Total ${schema.name}`,
      measure: "count",
    },
  ];

  if (groupField) {
    widgets.push({
      id: "chart-breakdown",
      type: "bar",
      title: `${schema.name} by ${groupField.name}`,
      groupBy: groupField.apiName,
      measure: "count",
    });
  }

  widgets.push({
    id: "table-recent",
    type: "table",
    title: `Recent ${schema.name}`,
    limit: 8,
  });

  return widgets;
}

export async function buildPilotDashboard(
  input: BuildPilotDashboardInput,
): Promise<{ ok: true; meta: PilotDashboardMeta; message: string } | { ok: false; error: string }> {
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();

  let schema: CustomObjectSchemaListItem;
  if (input.schemaId) {
    const found = input.schemas.find((s) => s.id === input.schemaId);
    if (!found) {
      return { ok: false, error: "Object type not found." };
    }
    schema = found;
  } else {
    const resolved = resolveObjectSchema(input.schemas, input.objectName?.trim() || null);
    if ("error" in resolved) {
      return { ok: false, error: resolved.error };
    }
    schema = resolved.schema;
  }

  const { listFilters, filterSummary } = resolveReportListFilters(
    schema,
    input.filters,
    input.userMessage,
  );

  const fetchLimit = PILOT_SEARCH_LIMITS.perSchemaFilteredFetch;
  const listResult = await listPilotRecords(supabase, {
    organizationId: membership.organizationId,
    schema,
    limit: fetchLimit,
    filters: listFilters,
  });

  if (!listResult.ok) {
    return { ok: false, error: listResult.error };
  }

  const workspaceDefaultCurrency = await getWorkspaceDefaultCurrency(
    supabase,
    membership.organizationId,
  );

  const records = listResult.records;
  const hasMore = records.length >= fetchLimit;
  const widgets = input.widgets.length > 0 ? input.widgets : defaultDashboardWidgets(schema);
  const title = input.title?.trim() || `${schema.name} dashboard`;

  const query: DashboardQuerySpec = {
    schemaId: schema.id,
    schemaName: schema.name,
    filters: input.filters,
    widgets,
    title,
  };

  const meta: PilotDashboardMeta = {
    type: "dashboard",
    title,
    legacyQuery: query,
    filterControls: buildFilterControls(schema, input.filters),
    widgets: buildWidgetResults(schema, records, widgets, workspaceDefaultCurrency),
    filterSummary: filterSummary || undefined,
    totalRecords: records.length,
    hasMore,
  };

  const filterPart = filterSummary ? ` (${filterSummary})` : "";
  const moreNote = hasMore ? " Based on the first batch of matching records." : "";

  return {
    ok: true,
    meta,
    message: `**${title}** — ${records.length} record${records.length === 1 ? "" : "s"}${filterPart}.${moreNote} Adjust filters on the dashboard to refresh.`,
  };
}

export function applyDashboardFilterOverrides(
  base: PilotSearchFiltersSpec | undefined,
  overrides: {
    created_date_range?: PilotSearchFiltersSpec["created_date_range"];
    updated_date_range?: PilotSearchFiltersSpec["updated_date_range"];
    picklist?: { field: string; value: string | undefined };
  },
): PilotSearchFiltersSpec {
  const next: PilotSearchFiltersSpec = { ...(base ?? {}) };

  if (overrides.created_date_range !== undefined) {
    next.created_date_range = overrides.created_date_range;
  }
  if (overrides.updated_date_range !== undefined) {
    next.updated_date_range = overrides.updated_date_range;
  }
  if (overrides.picklist) {
    const filters = [...(next.field_filters ?? [])].filter(
      (f) => f.field !== overrides.picklist!.field,
    );
    if (overrides.picklist.value) {
      filters.push({ field: overrides.picklist.field, value: overrides.picklist.value });
    }
    next.field_filters = filters.length ? filters : undefined;
  }

  return next;
}
