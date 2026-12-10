import {
  BAR_MAX_BARS,
  CHART_SCAN_CAP,
  EMPTY_CATEGORY_KEY,
  EMPTY_CATEGORY_LABEL,
  LINE_MAX_POINTS,
  PIE_MAX_SLICES,
  SECONDARY_MAX_GROUPS,
} from "@/lib/dashboards/constants";
import {
  DEFAULT_DATE_GRANULARITY,
  isDateLikeFieldType,
} from "@/lib/dashboards/chart-aggregate";
import {
  getRecordFieldRaw,
  isFieldValueEmpty,
  resolveDashboardFieldType,
} from "@/lib/dashboards/filters";
import type {
  AggregateOp,
  AxisSort,
  ChartConfiguration,
  ChartSeriesGroup,
  ChartSeriesPoint,
  ChartWidgetData,
  DateGranularity,
} from "@/lib/dashboards/types";
import { lookupDisplayKey } from "@/lib/operations/record-display";
import { normalizeRecordDateValue } from "@/lib/operations/pilot-date-field-filter";
import { parseCheckboxValue } from "@/lib/workspace/checkbox-field";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import type { PilotRecordListItem } from "@/lib/workspace/pilot-records";
import { isPicklistFieldType } from "@/lib/workspace/select-field";

function stringifyRaw(value: unknown): string {
  if (value === undefined || value === null) {
    return "";
  }
  if (typeof value === "string") {
    return value;
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  if (Array.isArray(value)) {
    return value.map(stringifyRaw).filter(Boolean).join(", ");
  }
  return String(value);
}

function parseNumeric(raw: string): number | null {
  const cleaned = raw.replace(/[$,%\s]/g, "").trim();
  if (!cleaned) {
    return null;
  }
  const n = Number.parseFloat(cleaned);
  return Number.isFinite(n) ? n : null;
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function parseDateParts(raw: unknown): {
  year: number;
  month: number;
  day: number;
  date: Date;
} | null {
  const text = stringifyRaw(raw).trim();
  if (!text) {
    return null;
  }
  const iso = normalizeRecordDateValue(text);
  if (iso) {
    const [y, m, d] = iso.split("-").map(Number);
    const date = new Date(y!, m! - 1, d!);
    if (Number.isNaN(date.getTime())) {
      return null;
    }
    return { year: y!, month: m!, day: d!, date };
  }
  const parsed = new Date(text);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  return {
    year: parsed.getFullYear(),
    month: parsed.getMonth() + 1,
    day: parsed.getDate(),
    date: parsed,
  };
}

function mondayIso(year: number, month: number, day: number): string {
  const date = new Date(year, month - 1, day);
  const diff = (date.getDay() + 6) % 7;
  date.setDate(date.getDate() - diff);
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

const DOW_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH_LABELS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

/** Display date like "Jan 15, 2026" (matches dashboard chart axis style). */
export function formatChartDayLabel(
  year: number,
  month: number,
  day: number,
): string {
  return `${MONTH_LABELS[month - 1]} ${day}, ${year}`;
}

/** Pretty-print chart category labels that are still ISO / week keys. */
export function formatChartCategoryLabel(label: unknown): string {
  const text = String(label ?? "").trim();
  if (!text) return "";

  const weekMatch = /^Week of (\d{4})-(\d{2})-(\d{2})$/i.exec(text);
  if (weekMatch) {
    return `Week of ${formatChartDayLabel(
      Number(weekMatch[1]),
      Number(weekMatch[2]),
      Number(weekMatch[3]),
    )}`;
  }

  if (/^\d{4}-\d{2}-\d{2}T/.test(text)) {
    const date = new Date(text);
    if (!Number.isNaN(date.getTime())) {
      return formatChartDayLabel(
        date.getFullYear(),
        date.getMonth() + 1,
        date.getDate(),
      );
    }
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    const [y, m, d] = text.split("-").map(Number);
    if (y && m && d) {
      return formatChartDayLabel(y, m, d);
    }
  }

  const monthKey = /^(\d{4})-(\d{2})$/.exec(text);
  if (monthKey) {
    const year = Number(monthKey[1]);
    const month = Number(monthKey[2]);
    if (year && month >= 1 && month <= 12) {
      return `${MONTH_LABELS[month - 1]} ${year}`;
    }
  }

  return text;
}

export function bucketDateValue(
  raw: unknown,
  granularity: DateGranularity,
): { key: string; label: string; sortValue: number } | null {
  const parts = parseDateParts(raw);
  if (!parts) {
    return null;
  }
  const { year, month, day, date } = parts;
  const quarter = Math.floor((month - 1) / 3) + 1;

  switch (granularity) {
    case "day": {
      const key = `${year}-${pad2(month)}-${pad2(day)}`;
      return {
        key,
        label: formatChartDayLabel(year, month, day),
        sortValue: date.getTime(),
      };
    }
    case "week": {
      const key = mondayIso(year, month, day);
      const [wy, wm, wd] = key.split("-").map(Number);
      return {
        key,
        label: `Week of ${formatChartDayLabel(wy!, wm!, wd!)}`,
        sortValue: new Date(key).getTime(),
      };
    }
    case "month": {
      const key = `${year}-${pad2(month)}`;
      return {
        key,
        label: `${MONTH_LABELS[month - 1]} ${year}`,
        sortValue: year * 100 + month,
      };
    }
    case "quarter": {
      const key = `${year}-Q${quarter}`;
      return { key, label: key, sortValue: year * 10 + quarter };
    }
    case "year": {
      const key = String(year);
      return { key, label: key, sortValue: year };
    }
    case "day_of_week": {
      const dow = date.getDay();
      return {
        key: String(dow),
        label: DOW_LABELS[dow]!,
        sortValue: dow,
      };
    }
    case "month_of_year": {
      return {
        key: String(month),
        label: MONTH_LABELS[month - 1]!,
        sortValue: month,
      };
    }
    case "quarter_of_year": {
      return {
        key: String(quarter),
        label: `Q${quarter}`,
        sortValue: quarter,
      };
    }
    default:
      return null;
  }
}

function categoryForField(
  record: PilotRecordListItem,
  schema: CustomObjectSchemaListItem,
  fieldApiName: string,
  granularity?: DateGranularity | null,
): { key: string; label: string; sortValue: number | string } {
  const field = schema.fields.find((f) => f.apiName === fieldApiName);
  const fieldType = resolveDashboardFieldType(schema, fieldApiName);
  const raw = getRecordFieldRaw(record, fieldApiName);

  if (isFieldValueEmpty(raw)) {
    return {
      key: EMPTY_CATEGORY_KEY,
      label: EMPTY_CATEGORY_LABEL,
      sortValue: Number.POSITIVE_INFINITY,
    };
  }

  if (isDateLikeFieldType(fieldType)) {
    const effectiveGranularity = granularity ?? DEFAULT_DATE_GRANULARITY;
    const bucket = bucketDateValue(raw, effectiveGranularity);
    if (bucket) {
      return bucket;
    }
  }

  if (fieldType === "lookup") {
    const id = stringifyRaw(raw);
    const display =
      stringifyRaw(record.customData[lookupDisplayKey(fieldApiName)]) || id;
    return { key: id || EMPTY_CATEGORY_KEY, label: display, sortValue: display.toLowerCase() };
  }

  if (field && isPicklistFieldType(fieldType)) {
    const value = stringifyRaw(raw);
    const option = field.selectOptions?.find(
      (opt) =>
        opt.apiName.toLowerCase() === value.toLowerCase() ||
        opt.label.toLowerCase() === value.toLowerCase(),
    );
    const position = field.selectOptions?.findIndex(
      (opt) => opt.apiName === option?.apiName,
    );
    return {
      key: option?.apiName ?? value,
      label: option?.label ?? value,
      sortValue:
        position != null && position >= 0 ? position : value.toLowerCase(),
    };
  }

  if (fieldType === "checkbox" || fieldType === "boolean") {
    const checked = parseCheckboxValue(stringifyRaw(raw));
    return {
      key: checked ? "true" : "false",
      label: checked ? "Yes" : "No",
      sortValue: checked ? 1 : 0,
    };
  }

  const text = stringifyRaw(raw);
  return { key: text, label: text, sortValue: text.toLowerCase() };
}

function aggregateRecords(
  records: PilotRecordListItem[],
  schema: CustomObjectSchemaListItem,
  op: AggregateOp,
  aggregateField?: string | null,
  ratioOptionValue?: string | null,
): number {
  if (ratioOptionValue != null && ratioOptionValue !== "" && aggregateField) {
    if (records.length === 0) {
      return 0;
    }
    const matching = records.filter((record) => {
      const raw = getRecordFieldRaw(record, aggregateField);
      const field = schema.fields.find((f) => f.apiName === aggregateField);
      if (field && (field.type === "checkbox" || field.type === "boolean")) {
        return (
          parseCheckboxValue(stringifyRaw(raw)) ===
          parseCheckboxValue(ratioOptionValue)
        );
      }
      return stringifyRaw(raw).toLowerCase() === ratioOptionValue.toLowerCase();
    });
    return (matching.length / records.length) * 100;
  }

  switch (op) {
    case "count":
      return records.length;
    case "count_empty":
      return records.filter((r) =>
        isFieldValueEmpty(getRecordFieldRaw(r, aggregateField ?? "")),
      ).length;
    case "count_not_empty":
      return records.filter(
        (r) => !isFieldValueEmpty(getRecordFieldRaw(r, aggregateField ?? "")),
      ).length;
    case "count_unique": {
      const set = new Set(
        records
          .map((r) => stringifyRaw(getRecordFieldRaw(r, aggregateField ?? "")))
          .filter((v) => v.trim() !== ""),
      );
      return set.size;
    }
    case "sum":
    case "avg":
    case "min":
    case "max": {
      const nums = records
        .map((r) => parseNumeric(stringifyRaw(getRecordFieldRaw(r, aggregateField ?? ""))))
        .filter((n): n is number => n !== null);
      if (nums.length === 0) {
        return 0;
      }
      if (op === "sum") {
        return nums.reduce((a, b) => a + b, 0);
      }
      if (op === "avg") {
        return nums.reduce((a, b) => a + b, 0) / nums.length;
      }
      if (op === "min") {
        return Math.min(...nums);
      }
      return Math.max(...nums);
    }
    case "percent_empty": {
      if (records.length === 0) {
        return 0;
      }
      const empty = records.filter((r) =>
        isFieldValueEmpty(getRecordFieldRaw(r, aggregateField ?? "")),
      ).length;
      return (empty / records.length) * 100;
    }
    case "percent_not_empty": {
      if (records.length === 0) {
        return 0;
      }
      const filled = records.filter(
        (r) => !isFieldValueEmpty(getRecordFieldRaw(r, aggregateField ?? "")),
      ).length;
      return (filled / records.length) * 100;
    }
    case "count_true":
      return records.filter((r) =>
        parseCheckboxValue(stringifyRaw(getRecordFieldRaw(r, aggregateField ?? ""))),
      ).length;
    case "count_false":
      return records.filter((r) => {
        const raw = getRecordFieldRaw(r, aggregateField ?? "");
        if (isFieldValueEmpty(raw)) {
          return false;
        }
        return !parseCheckboxValue(stringifyRaw(raw));
      }).length;
    case "earliest":
    case "latest": {
      const times = records
        .map((r) => parseDateParts(getRecordFieldRaw(r, aggregateField ?? "")))
        .filter((p): p is NonNullable<typeof p> => p != null)
        .map((p) => p.date.getTime());
      if (times.length === 0) {
        return 0;
      }
      return op === "earliest" ? Math.min(...times) : Math.max(...times);
    }
    default:
      return records.length;
  }
}

function sortSeries(
  points: Array<ChartSeriesPoint & { sortValue: number | string }>,
  sortBy: AxisSort | null | undefined,
): ChartSeriesPoint[] {
  const sorted = [...points];
  switch (sortBy) {
    case "value_asc":
      sorted.sort((a, b) => a.value - b.value);
      break;
    case "value_desc":
      sorted.sort((a, b) => b.value - a.value);
      break;
    case "alphabetical":
      sorted.sort((a, b) => a.name.localeCompare(b.name));
      break;
    case "position":
    case "manual":
    default:
      sorted.sort((a, b) => {
        if (typeof a.sortValue === "number" && typeof b.sortValue === "number") {
          return a.sortValue - b.sortValue;
        }
        return String(a.sortValue).localeCompare(String(b.sortValue));
      });
      break;
  }
  return sorted.map(({ name, value, key }) => ({ name, value, key }));
}

function applyCumulative(points: ChartSeriesPoint[]): ChartSeriesPoint[] {
  let running = 0;
  return points.map((point) => {
    running += point.value;
    return { ...point, value: running };
  });
}

function primaryCap(chartType: ChartConfiguration["chartType"]): number {
  switch (chartType) {
    case "pie":
      return PIE_MAX_SLICES;
    case "line":
      return LINE_MAX_POINTS;
    case "bar":
    default:
      return BAR_MAX_BARS;
  }
}

function metricLabelForOp(op: AggregateOp, fieldName?: string): string {
  const field = fieldName ? ` ${fieldName}` : "";
  switch (op) {
    case "count":
      return "Count";
    case "sum":
      return `Sum${field}`;
    case "avg":
      return `Average${field}`;
    case "min":
      return `Min${field}`;
    case "max":
      return `Max${field}`;
    case "count_unique":
      return `Unique${field}`;
    case "percent_empty":
      return `% empty${field}`;
    case "percent_not_empty":
      return `% filled${field}`;
    default:
      return op.replace(/_/g, " ");
  }
}

function resolveFieldDisplayName(
  schema: CustomObjectSchemaListItem,
  apiName: string | null | undefined,
): string | undefined {
  if (!apiName) return undefined;
  const field = schema.fields.find((f) => f.apiName === apiName);
  if (field?.name) return field.name;
  switch (apiName) {
    case "created_at":
      return "Creation date";
    case "updated_at":
      return "Last update";
    case "created_by":
      return "Created by";
    case "updated_by":
      return "Last updated by";
    case "name":
      return "Name";
    default:
      return apiName;
  }
}

/** Date axes use chronological order; alphabetical breaks "Jul" vs "Jun" labels. */
function effectiveAxisSort(
  sortBy: AxisSort | null | undefined,
  fieldType: string | null | undefined,
): AxisSort {
  const sort = sortBy ?? "position";
  if (
    fieldType &&
    isDateLikeFieldType(fieldType) &&
    (sort === "alphabetical" || sort === "manual")
  ) {
    return "position";
  }
  return sort;
}

export function getChartWidgetData(input: {
  schema: CustomObjectSchemaListItem;
  records: PilotRecordListItem[];
  config: ChartConfiguration;
}): ChartWidgetData {
  const { schema, config } = input;
  const records = input.records.slice(0, CHART_SCAN_CAP);
  const aggregateFieldName = resolveFieldDisplayName(
    schema,
    config.aggregateField,
  );
  const axisYLabel = metricLabelForOp(config.aggregateOp, aggregateFieldName);

  if (config.chartType === "aggregate" || config.chartType === "gauge") {
    const metricValue = aggregateRecords(
      records,
      schema,
      config.aggregateOp,
      config.aggregateField,
      config.ratioOptionValue,
    );
    let clamped = metricValue;
    if (config.rangeMin != null) {
      clamped = Math.max(config.rangeMin, clamped);
    }
    if (config.rangeMax != null && config.rangeMax > 0) {
      clamped = Math.min(config.rangeMax, clamped);
    }
    return {
      chartType: config.chartType,
      series: [{ name: "value", value: clamped }],
      metricValue: clamped,
      metricLabel: axisYLabel,
      axisYLabel,
    };
  }

  const primaryField = config.primaryAxisField;
  const axisXLabel = resolveFieldDisplayName(schema, primaryField);
  const primaryFieldType = primaryField
    ? resolveDashboardFieldType(schema, primaryField)
    : null;
  const primarySort = effectiveAxisSort(config.sortBy, primaryFieldType);

  if (!primaryField) {
    const metricValue = aggregateRecords(
      records,
      schema,
      config.aggregateOp,
      config.aggregateField,
      config.ratioOptionValue,
    );
    return {
      chartType: config.chartType,
      series: [{ name: "All", value: metricValue, key: "all" }],
      metricValue,
      metricLabel: axisYLabel,
      axisYLabel,
    };
  }

  type Bucket = {
    key: string;
    label: string;
    sortValue: number | string;
    records: PilotRecordListItem[];
  };

  const primaryBuckets = new Map<string, Bucket>();
  for (const record of records) {
    const cat = categoryForField(
      record,
      schema,
      primaryField,
      config.dateGranularity,
    );
    if (config.hideEmptyCategory && cat.key === EMPTY_CATEGORY_KEY) {
      continue;
    }
    const existing = primaryBuckets.get(cat.key);
    if (existing) {
      existing.records.push(record);
    } else {
      primaryBuckets.set(cat.key, {
        key: cat.key,
        label: cat.label,
        sortValue: cat.sortValue,
        records: [record],
      });
    }
  }

  let hasTooManyGroups = false;
  const secondaryField = config.secondaryGroupByField;

  if (secondaryField) {
    const secondaryKeys = new Map<string, { key: string; label: string; sortValue: number | string }>();
    const matrix = new Map<string, Map<string, PilotRecordListItem[]>>();

    for (const [primaryKey, bucket] of primaryBuckets) {
      const bySecondary = new Map<string, PilotRecordListItem[]>();
      for (const record of bucket.records) {
        const sec = categoryForField(
          record,
          schema,
          secondaryField,
          config.secondaryDateGranularity,
        );
        if (config.hideEmptyCategory && sec.key === EMPTY_CATEGORY_KEY) {
          continue;
        }
        secondaryKeys.set(sec.key, sec);
        const list = bySecondary.get(sec.key) ?? [];
        list.push(record);
        bySecondary.set(sec.key, list);
      }
      matrix.set(primaryKey, bySecondary);
    }

    let secondaryList = [...secondaryKeys.values()];
    if (secondaryList.length > SECONDARY_MAX_GROUPS) {
      hasTooManyGroups = true;
      secondaryList = secondaryList.slice(0, SECONDARY_MAX_GROUPS);
    }

    const secondarySort = config.secondarySortBy ?? "alphabetical";
    secondaryList = sortSeries(
      secondaryList.map((s) => ({
        name: s.label,
        value: 0,
        key: s.key,
        sortValue: s.sortValue,
      })),
      secondarySort === "value_asc" || secondarySort === "value_desc"
        ? "alphabetical"
        : secondarySort,
    ).map((p) => secondaryKeys.get(p.key!)!);

    let primaryOrdered = sortSeries(
      [...primaryBuckets.values()].map((b) => ({
        name: b.label,
        value: aggregateRecords(
          b.records,
          schema,
          config.aggregateOp,
          config.aggregateField,
          config.ratioOptionValue,
        ),
        key: b.key,
        sortValue: b.sortValue,
      })),
      primarySort,
    );

    const cap = primaryCap(config.chartType);
    if (primaryOrdered.length > cap) {
      hasTooManyGroups = true;
      primaryOrdered = primaryOrdered.slice(0, cap);
    }

    if (config.omitZeroValues) {
      primaryOrdered = primaryOrdered.filter((p) => p.value !== 0);
    }

    const seriesGroups: ChartSeriesGroup[] = secondaryList.map((sec) => {
      let points: ChartSeriesPoint[] = primaryOrdered.map((primary) => {
        const groupRecords =
          matrix.get(primary.key!)?.get(sec.key) ?? [];
        return {
          name: primary.name,
          key: primary.key,
          value: aggregateRecords(
            groupRecords,
            schema,
            config.aggregateOp,
            config.aggregateField,
            config.ratioOptionValue,
          ),
        };
      });
      if (config.cumulative) {
        points = applyCumulative(points);
      }
      return { key: sec.key, label: sec.label, points };
    });

    return {
      chartType: config.chartType,
      series: primaryOrdered,
      seriesGroups,
      indexBy: primaryField,
      hasTooManyGroups,
      metricLabel: axisYLabel,
      axisXLabel,
      axisYLabel,
    };
  }

  let series = sortSeries(
    [...primaryBuckets.values()].map((bucket) => ({
      name: bucket.label,
      key: bucket.key,
      value: aggregateRecords(
        bucket.records,
        schema,
        config.aggregateOp,
        config.aggregateField,
        config.ratioOptionValue,
      ),
      sortValue: bucket.sortValue,
    })),
    primarySort,
  );

  if (config.omitZeroValues) {
    series = series.filter((point) => point.value !== 0);
  }

  const cap = primaryCap(config.chartType);
  if (series.length > cap) {
    hasTooManyGroups = true;
    series = series.slice(0, cap);
  }

  if (config.cumulative) {
    series = applyCumulative(series);
  }

  return {
    chartType: config.chartType,
    series,
    indexBy: primaryField,
    hasTooManyGroups,
    metricLabel: axisYLabel,
    axisXLabel,
    axisYLabel,
  };
}
