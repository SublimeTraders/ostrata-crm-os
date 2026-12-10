import { parsePilotRecordFilters } from "@/lib/operations/pilot-record-filters";
import { resolveReportListFilters } from "@/lib/operations/pilot-report-filters";
import {
  defaultReportColumnApiNames,
  inferGroupByFromFilterText,
} from "@/lib/operations/parse-report-args";
import {
  filterFieldsForPilotDisplay,
  formatFieldValueForDisplay,
  serializeSchemaFieldsForMeta,
  stringifyFieldValue,
} from "@/lib/operations/record-display";
import { PILOT_SEARCH_LIMITS } from "@/lib/operations/pilot-search-config";
import { resolveObjectSchema } from "@/lib/operations/resolve-object-schema";
import type {
  PilotReportColumn,
  PilotReportMeta,
  PilotReportRow,
  ReportQuerySpec,
} from "@/lib/operations/types";
import { createClient } from "@/lib/supabase/server";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import { isCurrencyFieldType } from "@/lib/workspace/currency-field";
import type { PilotRecordListItem } from "@/lib/workspace/pilot-records";
import { listPilotRecords } from "@/lib/workspace/pilot-records";
import { requireWorkspaceMembership } from "@/lib/workspace/membership";
import { getWorkspaceDefaultCurrency } from "@/lib/workspace/workspace-settings";
import type { SchemaFieldDefinition } from "@/lib/workspace/schema-definition";

import { describePilotFilters } from "./pilot-record-filters";

export type BuildPilotReportInput = {
  schemas: CustomObjectSchemaListItem[];
  objectName?: string;
  schemaId?: string;
  filters?: ReportQuerySpec["filters"];
  columnApiNames?: string[];
  groupBy?: ReportQuerySpec["groupBy"];
  title?: string;
  userMessage?: string;
  /** Slash / deterministic: NL filter text + kv pairs */
  filterText?: string;
  fieldFilters?: Record<string, string>;
};

export function resolveSchemaField(
  schema: CustomObjectSchemaListItem,
  hint: string,
): SchemaFieldDefinition | undefined {
  const t = hint.trim().toLowerCase();
  return schema.fields.find(
    (f) => f.apiName.toLowerCase() === t || f.name.toLowerCase() === t,
  );
}

export function buildColumns(
  schema: CustomObjectSchemaListItem,
  apiNames: string[],
): PilotReportColumn[] {
  const fields = filterFieldsForPilotDisplay(
    schema.name,
    serializeSchemaFieldsForMeta(schema),
    schema.apiName,
  );
  return apiNames
    .map((apiName) => {
      const field = fields.find((f) => f.apiName === apiName) ?? schema.fields.find((f) => f.apiName === apiName);
      if (!field) return null;
      return {
        apiName: field.apiName,
        label: field.name,
        type: field.type,
      };
    })
    .filter((c): c is PilotReportColumn => c != null);
}

function cellValueForField(
  schema: CustomObjectSchemaListItem,
  record: PilotRecordListItem,
  field: SchemaFieldDefinition,
  workspaceDefaultCurrency?: string,
): string {
  if (field.apiName === "name" || field.apiName === "title") {
    return record.name || stringifyFieldValue(record.customData[field.apiName]);
  }
  return formatFieldValueForDisplay(
    field,
    record.customData[field.apiName],
    workspaceDefaultCurrency,
  );
}

export function recordsToRows(
  schema: CustomObjectSchemaListItem,
  records: PilotRecordListItem[],
  columns: PilotReportColumn[],
  workspaceDefaultCurrency?: string,
): PilotReportRow[] {
  return records.map((record) => {
    const cells: Record<string, string> = {};
    for (const col of columns) {
      const field = schema.fields.find((f) => f.apiName === col.apiName);
      if (!field) {
        cells[col.apiName] = "";
        continue;
      }
      cells[col.apiName] = cellValueForField(schema, record, field, workspaceDefaultCurrency);
    }
    return { id: record.id, cells };
  });
}

function buildGroupedReport(
  schema: CustomObjectSchemaListItem,
  records: PilotRecordListItem[],
  groupBy: NonNullable<ReportQuerySpec["groupBy"]>,
  workspaceDefaultCurrency?: string,
): {
  columns: PilotReportColumn[];
  rows: PilotReportRow[];
  summary: { label: string; value: string }[];
} {
  const groupField = resolveSchemaField(schema, groupBy.field);
  if (!groupField) {
    throw new Error(`Unknown group-by field "${groupBy.field}" on ${schema.name}.`);
  }

  const sumField =
    groupBy.measure === "sum" && groupBy.sumField
      ? resolveSchemaField(schema, groupBy.sumField)
      : undefined;

  const buckets = new Map<string, { label: string; count: number; sum: number }>();

  for (const record of records) {
    const raw = record.customData[groupField.apiName];
    const label =
      formatFieldValueForDisplay(groupField, raw, workspaceDefaultCurrency) || "(blank)";
    const key = label.toLowerCase();
    const existing = buckets.get(key) ?? { label, count: 0, sum: 0 };
    existing.count += 1;
    if (sumField && isCurrencyFieldType(sumField.type)) {
      const num = Number.parseFloat(StringifyAmount(record.customData[sumField.apiName]));
      if (!Number.isNaN(num)) {
        existing.sum += num;
      }
    }
    buckets.set(key, existing);
  }

  const measureLabel =
    groupBy.measure === "sum" && sumField
      ? `Sum of ${sumField.name}`
      : "Count";

  const columns: PilotReportColumn[] = [
    { apiName: "__group", label: groupField.name, type: groupField.type },
    { apiName: "__measure", label: measureLabel, type: "number" },
  ];

  const rows: PilotReportRow[] = [...buckets.values()]
    .sort((a, b) => b.count - a.count)
    .map((bucket, index) => ({
      id: `group-${index}`,
      cells: {
        __group: bucket.label,
        __measure:
          groupBy.measure === "sum" && sumField
            ? formatCurrencySum(bucket.sum, sumField, workspaceDefaultCurrency)
            : String(bucket.count),
      },
    }));

  const totalCount = records.length;
  const summary: { label: string; value: string }[] = [
    { label: "Total records", value: String(totalCount) },
    { label: "Groups", value: String(buckets.size) },
  ];

  if (groupBy.measure === "sum" && sumField) {
    const totalSum = [...buckets.values()].reduce((acc, b) => acc + b.sum, 0);
    summary.push({
      label: `Total ${sumField.name}`,
      value: formatCurrencySum(totalSum, sumField, workspaceDefaultCurrency),
    });
  }

  return { columns, rows, summary };
}

function StringifyAmount(value: unknown): string {
  if (value === undefined || value === null) return "";
  return String(value).replace(/[^0-9.-]/g, "");
}

function formatCurrencySum(
  amount: number,
  field: SchemaFieldDefinition,
  workspaceDefaultCurrency?: string,
): string {
  const code = field.currencyCode ?? workspaceDefaultCurrency ?? "USD";
  const decimals = field.currencyDecimals ?? 2;
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: code,
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(amount);
  } catch {
    return amount.toFixed(decimals);
  }
}

export async function buildPilotReport(
  input: BuildPilotReportInput,
): Promise<{ ok: true; meta: PilotReportMeta; message: string } | { ok: false; error: string }> {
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

  let filterSummary = "";
  let listFilters: import("@/lib/operations/pilot-record-filters").ListPilotRecordsQueryFilters | undefined;

  if (input.filters) {
    const resolved = resolveReportListFilters(schema, input.filters, input.userMessage);
    listFilters = resolved.listFilters;
    filterSummary = resolved.filterSummary;
  } else if (input.filterText !== undefined || Object.keys(input.fieldFilters ?? {}).length > 0) {
    const parsed = parsePilotRecordFilters(
      schema,
      input.filterText ?? "",
      input.fieldFilters ?? {},
    );
    filterSummary = describePilotFilters(parsed) ?? "";
    const hasFilters =
      Boolean(parsed.dateRange) ||
      parsed.fields.length > 0 ||
      Boolean(parsed.textSearch?.phrases.length);
    if (hasFilters) {
      listFilters = {
        dateRange: parsed.dateRange,
        fieldFilters: parsed.fields,
        textSearch: parsed.textSearch,
      };
    }
  }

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

  let groupBy = input.groupBy ?? null;
  if (!groupBy && input.filterText) {
    groupBy = inferGroupByFromFilterText(input.filterText, schema);
  }

  const columnApiNames =
    input.columnApiNames?.length
      ? input.columnApiNames
      : groupBy
        ? []
        : defaultReportColumnApiNames(schema);

  const title =
    input.title?.trim() ||
    (groupBy
      ? `${schema.name} by ${resolveSchemaField(schema, groupBy.field)?.name ?? groupBy.field}`
      : `${schema.name} report`);

  if (records.length === 0) {
    const query: ReportQuerySpec = {
      schemaId: schema.id,
      schemaName: schema.name,
      filters: input.filters,
      columnApiNames: columnApiNames.length ? columnApiNames : defaultReportColumnApiNames(schema),
      groupBy: groupBy ?? undefined,
      title,
    };
    const columns = buildColumns(schema, query.columnApiNames);
    return {
      ok: true,
      meta: {
        type: "report",
        title,
        filterSummary: filterSummary || undefined,
        query,
        columns,
        rows: [],
        totalCount: 0,
        hasMore: false,
      },
      message: filterSummary
        ? `No **${schema.name}** records matching ${filterSummary}.`
        : `No **${schema.name}** records for this report.`,
    };
  }

  if (groupBy) {
    const grouped = buildGroupedReport(schema, records, groupBy, workspaceDefaultCurrency);
    const query: ReportQuerySpec = {
      schemaId: schema.id,
      schemaName: schema.name,
      filters: input.filters,
      columnApiNames: ["__group", "__measure"],
      groupBy,
      title,
    };

    const meta: PilotReportMeta = {
      type: "report",
      title,
      filterSummary: filterSummary || undefined,
      query,
      columns: grouped.columns,
      rows: grouped.rows,
      totalCount: records.length,
      hasMore,
      summary: grouped.summary,
      isGrouped: true,
    };

    const filterPart = filterSummary ? ` (${filterSummary})` : "";
    return {
      ok: true,
      meta,
      message: `**${title}** — ${records.length} record${records.length === 1 ? "" : "s"}${filterPart}, grouped into ${grouped.rows.length} row${grouped.rows.length === 1 ? "" : "s"}.${hasMore ? " Showing aggregated data from the first batch of records." : ""}`,
    };
  }

  const columns = buildColumns(schema, columnApiNames);
  const rows = recordsToRows(schema, records, columns, workspaceDefaultCurrency);

  const query: ReportQuerySpec = {
    schemaId: schema.id,
    schemaName: schema.name,
    filters: input.filters,
    columnApiNames,
    title,
  };

  const meta: PilotReportMeta = {
    type: "report",
    title,
    filterSummary: filterSummary || undefined,
    query,
    columns,
    rows,
    totalCount: records.length,
    hasMore,
    summary: [{ label: "Rows", value: String(rows.length) }],
  };

  const filterPart = filterSummary ? ` (${filterSummary})` : "";
  const moreNote = hasMore
    ? ` Showing the first ${rows.length} of at least ${rows.length}+ records.`
    : "";

  return {
    ok: true,
    meta,
    message: `**${title}** — ${rows.length} row${rows.length === 1 ? "" : "s"}${filterPart}.${moreNote}`,
  };
}

export function buildReportQueryFromSlash(
  schema: CustomObjectSchemaListItem,
  parsed: {
    filterText: string;
    fieldFilters: Record<string, string>;
    groupBy: import("@/lib/operations/types").PilotReportGroupBy | null;
    columnApiNames?: string[];
  },
): ReportQuerySpec {
  const structured = parsePilotRecordFilters(schema, parsed.filterText, parsed.fieldFilters);
  const filters: ReportQuerySpec["filters"] = {};
  if (structured.dateRange) {
    const kind = structured.dateRange.kind;
    if (kind === "created_at") {
      filters.created_date_range = inferPresetFromDateRange(structured.dateRange);
    } else {
      filters.updated_date_range = inferPresetFromDateRange(structured.dateRange);
    }
  }
  for (const ff of structured.fields) {
    filters.field_filters = filters.field_filters ?? [];
    filters.field_filters.push({
      field: ff.fieldApiName,
      value: ff.matchValues.join(" or "),
    });
  }
  if (structured.textSearch?.phrases.length) {
    filters.text_search = structured.textSearch.phrases.join(" ");
  }

  return {
    schemaId: schema.id,
    schemaName: schema.name,
    filters: Object.keys(filters).length ? filters : undefined,
    columnApiNames: parsed.columnApiNames ?? defaultReportColumnApiNames(schema),
    groupBy: parsed.groupBy ?? undefined,
  };
}

function inferPresetFromDateRange(
  range: NonNullable<ReturnType<typeof parsePilotRecordFilters>["dateRange"]>,
): import("@/lib/operations/types").PilotDateRangePreset | undefined {
  const label = range.label.toLowerCase();
  if (label.includes("this month")) return "this_month";
  if (label.includes("last month")) return "last_month";
  if (label.includes("this week")) return "this_week";
  if (label.includes("last week")) return "last_week";
  if (label.includes("today")) return "today";
  if (label.includes("yesterday")) return "yesterday";
  return undefined;
}
