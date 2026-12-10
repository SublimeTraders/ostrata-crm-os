import { resolveReportListFilters } from "@/lib/operations/pilot-report-filters";
import { defaultReportColumnApiNames } from "@/lib/operations/parse-report-args";
import {
  buildColumns,
  recordsToRows,
  resolveSchemaField,
} from "@/lib/operations/pilot-report-builder";
import { formatFieldValueForDisplay } from "@/lib/operations/record-display";
import { PILOT_SEARCH_LIMITS } from "@/lib/operations/pilot-search-config";
import type {
  ChartDataPoint,
  DashboardObjectQuery,
  PilotDashboardDataSet,
  PilotSearchFiltersSpec,
} from "@/lib/operations/types";
import { createClient } from "@/lib/supabase/server";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import { isPicklistFieldType } from "@/lib/workspace/select-field";
import { listPilotRecords } from "@/lib/workspace/pilot-records";
import type { PilotRecordListItem } from "@/lib/workspace/pilot-records";
import { requireWorkspaceMembership } from "@/lib/workspace/membership";
import { getWorkspaceDefaultCurrency } from "@/lib/workspace/workspace-settings";

function schemaKey(schema: CustomObjectSchemaListItem): string {
  return (
    schema.apiName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_|_$/g, "") || schema.name.toLowerCase().replace(/\s+/g, "_")
  );
}

/** Picklist fields to pre-aggregate (type, stage, status, other selects). */
function listBreakdownFields(
  schema: CustomObjectSchemaListItem,
): typeof schema.fields {
  const seen = new Set<string>();
  const out: typeof schema.fields = [];

  const preferApi = ["type", "stage", "status", "industry"];
  for (const api of preferApi) {
    const field = schema.fields.find((f) => f.apiName === api);
    if (field && (isPicklistFieldType(field.type) || field.selectOptions?.length)) {
      if (!seen.has(field.apiName)) {
        seen.add(field.apiName);
        out.push(field);
      }
    }
  }

  for (const field of schema.fields) {
    if (
      (isPicklistFieldType(field.type) || field.selectOptions?.length) &&
      !seen.has(field.apiName)
    ) {
      seen.add(field.apiName);
      out.push(field);
    }
  }

  return out.slice(0, 5);
}

function buildCreatedDateSeries(
  records: PilotRecordListItem[],
): ChartDataPoint[] {
  const buckets = new Map<string, number>();

  for (const record of records) {
    const raw = record.createdAt;
    if (!raw) continue;
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) continue;
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    buckets.set(key, (buckets.get(key) ?? 0) + 1);
  }

  return [...buckets.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, value]) => ({ name, value }))
    .slice(-12);
}

function buildSeries(
  schema: CustomObjectSchemaListItem,
  records: PilotRecordListItem[],
  groupFieldApi: string,
  workspaceDefaultCurrency?: string,
): ChartDataPoint[] {
  const groupField = resolveSchemaField(schema, groupFieldApi);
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
    .map((b) => ({ name: b.label, value: b.count }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 12);
}

function parseNumericValue(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "number" && Number.isFinite(value)) return value;
  const cleaned = String(value).replace(/[^0-9.-]/g, "");
  if (!cleaned) return null;
  const parsed = Number.parseFloat(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

function listNumericFields(
  schema: CustomObjectSchemaListItem,
): typeof schema.fields {
  const numeric = schema.fields.filter(
    (field) => field.type === "number" || field.type === "currency",
  );
  const preferredApiNames = ["employee_count", "amount", "revenue", "value", "score"];
  return [...numeric].sort((a, b) => {
    const ai = preferredApiNames.indexOf(a.apiName);
    const bi = preferredApiNames.indexOf(b.apiName);
    if (ai === -1 && bi === -1) return 0;
    if (ai === -1) return 1;
    if (bi === -1) return -1;
    return ai - bi;
  });
}

function buildNumericByRecordSeries(
  schema: CustomObjectSchemaListItem,
  records: PilotRecordListItem[],
  metricFieldApi: string,
): ChartDataPoint[] {
  const field = resolveSchemaField(schema, metricFieldApi);
  if (!field) return [];

  return records
    .map((record) => ({
      name: record.name || "(unnamed)",
      value: parseNumericValue(record.customData[field.apiName]),
    }))
    .filter((item): item is { name: string; value: number } => item.value !== null)
    .sort((a, b) => b.value - a.value)
    .slice(0, 12)
    .map((item) => ({ name: item.name, value: item.value }));
}

export function buildDatasetsForSchema(
  schema: CustomObjectSchemaListItem,
  records: PilotRecordListItem[],
  workspaceDefaultCurrency?: string,
): Record<string, PilotDashboardDataSet> {
  const prefix = schemaKey(schema);
  const datasets: Record<string, PilotDashboardDataSet> = {};

  datasets[`${prefix}_total`] = {
    key: `${prefix}_total`,
    objectName: schema.name,
    kind: "metric",
    metricValue: String(records.length),
    metricLabel: `Total ${schema.name}`,
  };

  for (const groupField of listBreakdownFields(schema)) {
    const series = buildSeries(
      schema,
      records,
      groupField.apiName,
      workspaceDefaultCurrency,
    );
    datasets[`${prefix}_by_${groupField.apiName}`] = {
      key: `${prefix}_by_${groupField.apiName}`,
      objectName: schema.name,
      kind: "series",
      series,
      seriesLabel: `${schema.name} by ${groupField.name}`,
    };
  }

  for (const metricField of listNumericFields(schema).slice(0, 3)) {
    const series = buildNumericByRecordSeries(schema, records, metricField.apiName);
    if (series.length === 0) continue;
    datasets[`${prefix}_by_name_${metricField.apiName}`] = {
      key: `${prefix}_by_name_${metricField.apiName}`,
      objectName: schema.name,
      kind: "series",
      series,
      seriesLabel: `${metricField.name} by ${schema.name} record`,
    };
  }

  const createdSeries = buildCreatedDateSeries(records);
  if (createdSeries.length > 0) {
    datasets[`${prefix}_by_created_date`] = {
      key: `${prefix}_by_created_date`,
      objectName: schema.name,
      kind: "series",
      series: createdSeries,
      seriesLabel: `${schema.name} by created date (month)`,
    };
  }

  const columnApiNames = defaultReportColumnApiNames(schema);
  const columns = buildColumns(schema, columnApiNames);
  const rows = recordsToRows(
    schema,
    records.slice(0, 10),
    columns,
    workspaceDefaultCurrency,
  );

  datasets[`${prefix}_recent`] = {
    key: `${prefix}_recent`,
    objectName: schema.name,
    kind: "table",
    tableColumns: columns,
    tableRows: rows,
  };

  return datasets;
}

function formatTablePreview(ds: PilotDashboardDataSet): string {
  if (ds.kind !== "table" || !ds.tableRows?.length || !ds.tableColumns?.length) {
    return "";
  }
  const cols = ds.tableColumns.slice(0, 4).map((c) => c.apiName);
  const lines = ds.tableRows.slice(0, 5).map((row) => {
    const cells = cols.map((c) => row.cells[c] ?? "—").join(" | ");
    return `    ${cells}`;
  });
  return ["  sample rows:", ...lines].join("\n");
}

export function formatDashboardDataCatalog(
  datasets: Record<string, PilotDashboardDataSet>,
): string {
  return Object.values(datasets)
    .map((ds) => {
      const parts = [`- **${ds.key}** (${ds.kind})`];
      if (ds.kind === "metric") {
        parts.push(`  value: ${ds.metricValue} (${ds.metricLabel ?? ds.objectName})`);
      }
      if (ds.kind === "series" && ds.series?.length) {
        parts.push(
          `  ${ds.seriesLabel ?? "breakdown"}: ${ds.series.map((p) => `${p.name}=${p.value}`).join(", ")}`,
        );
      }
      if (ds.kind === "table") {
        parts.push(`  ${ds.tableRows?.length ?? 0} rows`);
        parts.push(formatTablePreview(ds));
      }
      return parts.join("\n");
    })
    .join("\n");
}

/** Object definitions + available data keys for the dashboard design model. */
export function formatDashboardSchemasForDesign(
  schemas: CustomObjectSchemaListItem[],
  datasets: Record<string, PilotDashboardDataSet>,
): string {
  const keysByObject = new Map<string, string[]>();
  for (const ds of Object.values(datasets)) {
    const list = keysByObject.get(ds.objectName) ?? [];
    list.push(`\`${ds.key}\` (${ds.kind})`);
    keysByObject.set(ds.objectName, list);
  }

  return schemas
    .map((schema) => {
      const fieldLines = schema.fields.map((field) => {
        let hint = field.type;
        if (isPicklistFieldType(field.type) || field.selectOptions?.length) {
          hint = "picklist — good for bar/pie breakdowns";
        } else if (field.type === "date") {
          hint = "date field on records";
        } else if (field.type === "currency" || field.type === "number") {
          hint = "numeric — suitable for KPIs if aggregated";
        }
        return `  - ${field.name} [\`${field.apiName}\`] (${hint})`;
      });

      const dataKeys = keysByObject.get(schema.name) ?? [];
      const recordCount = datasets[`${schemaKey(schema)}_total`]?.metricValue ?? "0";

      return [
        `## ${schema.name}`,
        `api_name: \`${schema.apiName}\``,
        `records_loaded: ${recordCount}`,
        "",
        "**Fields on this object (for titles / footnotes — bind charts to dataKey only):**",
        ...fieldLines,
        "",
        `**Timeline:** use \`${schemaKey(schema)}_by_created_date\` for charts with created date on the horizontal axis (month buckets).`,
        `**Numeric by record:** for requests like "employee count by company", prefer keys like \`${schemaKey(schema)}_by_name_<numeric_field_api>\` (record name on x-axis, numeric value on y-axis).`,
        "**Preloaded data keys (widget \`dataKey\` must be one of these):**",
        ...(dataKeys.length ? dataKeys.map((k) => `  - ${k}`) : ["  - (no data — object may be empty)"]),
      ].join("\n");
    })
    .join("\n\n");
}

export function formatWorkspaceObjectNameList(
  schemas: CustomObjectSchemaListItem[],
): string {
  return schemas.map((s) => s.name).join(", ");
}

export type BuildDashboardDataResult = {
  datasets: Record<string, PilotDashboardDataSet>;
  queries: DashboardObjectQuery[];
  hasMore: boolean;
  filterSummary: string;
  totalRecords: number;
};

export async function buildDashboardDataForSchemas(
  schemas: CustomObjectSchemaListItem[],
  filtersBySchemaId?: Record<string, PilotSearchFiltersSpec | undefined>,
): Promise<BuildDashboardDataResult> {
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();
  const workspaceDefaultCurrency = await getWorkspaceDefaultCurrency(
    supabase,
    membership.organizationId,
  );

  const allDatasets: Record<string, PilotDashboardDataSet> = {};
  const queries: DashboardObjectQuery[] = [];
  let hasMore = false;
  let totalRecords = 0;
  const filterParts: string[] = [];

  for (const schema of schemas) {
    const filters = filtersBySchemaId?.[schema.id];
    const { listFilters, filterSummary } = resolveReportListFilters(schema, filters);

    if (filterSummary) {
      filterParts.push(`${schema.name}: ${filterSummary}`);
    }

    const fetchLimit = PILOT_SEARCH_LIMITS.perSchemaFilteredFetch;
    const listResult = await listPilotRecords(supabase, {
      organizationId: membership.organizationId,
      schema,
      limit: fetchLimit,
      filters: listFilters,
    });

    if (!listResult.ok) {
      continue;
    }

    if (listResult.records.length >= fetchLimit) {
      hasMore = true;
    }

    totalRecords += listResult.records.length;
    queries.push({
      schemaId: schema.id,
      schemaName: schema.name,
      filters,
    });

    const perSchema = buildDatasetsForSchema(
      schema,
      listResult.records,
      workspaceDefaultCurrency,
    );
    Object.assign(allDatasets, perSchema);
  }

  return {
    datasets: allDatasets,
    queries,
    hasMore,
    filterSummary: filterParts.join(" · "),
    totalRecords,
  };
}
