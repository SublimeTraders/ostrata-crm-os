import type { AggregateOp, ChartType, DateGranularity } from "@/lib/dashboards/types";

const NUMERIC = new Set(["number", "currency", "percent", "ai_score"]);

export const DEFAULT_DATE_GRANULARITY: DateGranularity = "month";

export function isDateLikeFieldType(type: string): boolean {
  const normalized = type.trim().toLowerCase();
  return normalized === "date" || normalized === "datetime";
}

/** Ops available for Y-axis measure given selected field (null = count all). */
export function aggregateOpsForFieldType(
  fieldType: string | null | undefined,
  chartType: ChartType,
): AggregateOp[] {
  if (!fieldType) {
    return ["count"];
  }

  const type = fieldType.trim().toLowerCase();
  const counts: AggregateOp[] = [
    "count",
    "count_empty",
    "count_not_empty",
    "count_unique",
    "percent_empty",
    "percent_not_empty",
  ];

  if (NUMERIC.has(type) || type === "number") {
    return [...counts, "sum", "avg", "min", "max"];
  }

  if (type === "checkbox" || type === "boolean") {
    return [...counts, "count_true", "count_false"];
  }

  if (isDateLikeFieldType(type)) {
    if (chartType === "aggregate" || chartType === "gauge") {
      return [...counts, "earliest", "latest"];
    }
    return counts;
  }

  return counts;
}

export function aggregateOpNeedsField(op: AggregateOp): boolean {
  return op !== "count";
}

export function coerceAggregateOp(
  op: AggregateOp,
  fieldType: string | null | undefined,
  chartType: ChartType,
): AggregateOp {
  const allowed = aggregateOpsForFieldType(fieldType, chartType);
  return allowed.includes(op) ? op : (allowed[0] ?? "count");
}
