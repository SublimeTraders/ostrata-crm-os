import { normalizeRecordDateValue } from "@/lib/operations/pilot-date-field-filter";
import { lookupDisplayKey } from "@/lib/operations/record-display";
import { parseCheckboxValue } from "@/lib/workspace/checkbox-field";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import type { PilotRecordListItem } from "@/lib/workspace/pilot-records";
import type { SchemaFieldDefinition } from "@/lib/workspace/schema-definition";
import { isPicklistFieldType, isSelectFieldType } from "@/lib/workspace/select-field";
import type {
  DashboardFilterGroup,
  DashboardFilterRule,
  FilterOperand,
  RelativeDateValue,
} from "@/lib/dashboards/types";
import { dashboardSystemFieldType } from "@/lib/dashboards/system-fields";

const TEXT_LIKE = new Set([
  "text_short",
  "text_long",
  "text",
  "email",
  "phone",
  "url",
  "auto_number",
  "address",
  "ai_long_text",
]);

const NUMERIC = new Set(["number", "currency", "percent", "ai_score"]);

const DATE_LIKE = new Set(["date", "datetime"]);

const RELATIVE_DATE_VALUES = new Set<string>([
  "PAST_7_DAY",
  "PAST_30_DAY",
  "THIS_1_WEEK",
  "THIS_1_MONTH",
  "THIS_1_QUARTER",
  "THIS_1_YEAR",
  "NEXT_7_DAY",
  "NEXT_30_DAY",
]);

export function operandsForFieldType(fieldType: string): FilterOperand[] {
  const type = fieldType.trim().toLowerCase();

  if (TEXT_LIKE.has(type) || type.startsWith("text")) {
    return ["contains", "does_not_contain", "is_empty", "is_not_empty"];
  }

  if (type === "multi_select" || type === "multiselect") {
    return ["contains", "does_not_contain", "is_empty", "is_not_empty"];
  }

  if (isSelectFieldType(type) || type === "country") {
    return ["is", "is_not", "is_empty", "is_not_empty"];
  }

  if (type === "lookup") {
    return ["is", "is_not", "is_empty", "is_not_empty"];
  }

  if (NUMERIC.has(type)) {
    return ["is", "is_not", "gte", "lte", "is_empty", "is_not_empty"];
  }

  if (DATE_LIKE.has(type)) {
    return [
      "is",
      "is_relative",
      "is_in_past",
      "is_in_future",
      "is_today",
      "is_before",
      "is_after",
      "is_empty",
      "is_not_empty",
    ];
  }

  if (type === "checkbox" || type === "boolean") {
    return ["is"];
  }

  return ["is_empty", "is_not_empty"];
}

function findField(
  schema: CustomObjectSchemaListItem,
  fieldApiName: string,
): SchemaFieldDefinition | undefined {
  return schema.fields.find((field) => field.apiName === fieldApiName);
}

export function resolveDashboardFieldType(
  schema: CustomObjectSchemaListItem,
  fieldApiName: string,
): string {
  const field = findField(schema, fieldApiName);
  if (field) {
    return field.type;
  }
  return dashboardSystemFieldType(fieldApiName) ?? "text_short";
}

export function getRecordFieldRaw(
  record: PilotRecordListItem,
  fieldApiName: string,
): unknown {
  if (fieldApiName === "created_at") {
    return record.createdAt;
  }
  if (fieldApiName === "updated_at") {
    return record.updatedAt;
  }
  if (fieldApiName === "created_by") {
    return record.createdByLabel ?? record.createdBy;
  }
  if (fieldApiName === "updated_by") {
    return record.updatedByLabel ?? record.updatedBy;
  }
  if (fieldApiName === "name" && record.customData.name === undefined) {
    return record.name;
  }
  return record.customData[fieldApiName];
}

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
  if (typeof value === "object") {
    try {
      return JSON.stringify(value);
    } catch {
      return "";
    }
  }
  return String(value);
}

export function isFieldValueEmpty(value: unknown): boolean {
  if (value === undefined || value === null) {
    return true;
  }
  if (typeof value === "string") {
    return value.trim() === "";
  }
  if (Array.isArray(value)) {
    return value.length === 0;
  }
  return false;
}

function parseNumeric(raw: string): number | null {
  const cleaned = raw.replace(/[$,%\s]/g, "").trim();
  if (!cleaned) {
    return null;
  }
  const n = Number.parseFloat(cleaned);
  return Number.isFinite(n) ? n : null;
}

function startOfLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function mondayOnOrBefore(date: Date): Date {
  const day = date.getDay();
  const diffToMonday = (day + 6) % 7;
  return addDays(date, -diffToMonday);
}

function quarterStart(date: Date): Date {
  const month = date.getMonth();
  const qStart = Math.floor(month / 3) * 3;
  return new Date(date.getFullYear(), qStart, 1);
}

/** Inclusive [from, to] wall-clock range for a relative date token. */
export function resolveRelativeDateRange(
  value: RelativeDateValue | string,
  reference: Date = new Date(),
): { from: Date; to: Date } | null {
  if (!RELATIVE_DATE_VALUES.has(value)) {
    return null;
  }

  const today = startOfLocalDay(reference);
  const endOfToday = addDays(today, 1);

  switch (value as RelativeDateValue) {
    case "PAST_7_DAY":
      return { from: addDays(today, -7), to: endOfToday };
    case "PAST_30_DAY":
      return { from: addDays(today, -30), to: endOfToday };
    case "THIS_1_WEEK": {
      const from = mondayOnOrBefore(today);
      return { from, to: addDays(from, 7) };
    }
    case "THIS_1_MONTH": {
      const from = new Date(today.getFullYear(), today.getMonth(), 1);
      const to = new Date(today.getFullYear(), today.getMonth() + 1, 1);
      return { from, to };
    }
    case "THIS_1_QUARTER": {
      const from = quarterStart(today);
      const to = new Date(from.getFullYear(), from.getMonth() + 3, 1);
      return { from, to };
    }
    case "THIS_1_YEAR": {
      const from = new Date(today.getFullYear(), 0, 1);
      const to = new Date(today.getFullYear() + 1, 0, 1);
      return { from, to };
    }
    case "NEXT_7_DAY":
      return { from: today, to: addDays(today, 8) };
    case "NEXT_30_DAY":
      return { from: today, to: addDays(today, 31) };
    default:
      return null;
  }
}

function parseRecordInstant(raw: unknown): Date | null {
  const text = stringifyRaw(raw).trim();
  if (!text) {
    return null;
  }
  const isoDate = normalizeRecordDateValue(text);
  if (isoDate && /^\d{4}-\d{2}-\d{2}$/.test(text)) {
    const [y, m, d] = isoDate.split("-").map(Number);
    return new Date(y!, m! - 1, d!);
  }
  const parsed = new Date(text);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  return parsed;
}

function valuesMatch(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

function multiContains(haystack: unknown, needle: string): boolean {
  if (Array.isArray(haystack)) {
    return haystack.some((item) => valuesMatch(stringifyRaw(item), needle));
  }
  const text = stringifyRaw(haystack);
  if (!text) {
    return false;
  }
  return text.toLowerCase().includes(needle.trim().toLowerCase());
}

function lookupMatches(
  record: PilotRecordListItem,
  fieldApiName: string,
  target: string,
): boolean {
  const id = stringifyRaw(record.customData[fieldApiName]);
  const display = stringifyRaw(record.customData[lookupDisplayKey(fieldApiName)]);
  if (!target.trim()) {
    return false;
  }
  return valuesMatch(id, target) || valuesMatch(display, target);
}

function picklistMatches(raw: unknown, target: string): boolean {
  if (Array.isArray(raw)) {
    return raw.some((item) => valuesMatch(stringifyRaw(item), target));
  }
  return valuesMatch(stringifyRaw(raw), target);
}

export function evaluateRule(
  record: PilotRecordListItem,
  schema: CustomObjectSchemaListItem,
  rule: DashboardFilterRule,
  reference: Date = new Date(),
): boolean {
  const fieldType = resolveDashboardFieldType(schema, rule.fieldApiName);
  const raw = getRecordFieldRaw(record, rule.fieldApiName);
  const operand = rule.operand;
  const value = rule.value ?? "";
  const values = rule.values ?? (value ? [value] : []);

  switch (operand) {
    case "is_empty":
      return isFieldValueEmpty(raw);
    case "is_not_empty":
      return !isFieldValueEmpty(raw);
    case "contains":
      return multiContains(raw, value);
    case "does_not_contain":
      return !multiContains(raw, value);
    case "is": {
      if (fieldType === "lookup") {
        return values.some((v) => lookupMatches(record, rule.fieldApiName, v));
      }
      if (isPicklistFieldType(fieldType)) {
        return values.some((v) => picklistMatches(raw, v));
      }
      if (fieldType === "checkbox" || fieldType === "boolean") {
        const wantTrue = parseCheckboxValue(value);
        if (isFieldValueEmpty(raw) && !value.trim()) {
          return false;
        }
        return parseCheckboxValue(stringifyRaw(raw)) === wantTrue;
      }
      if (NUMERIC.has(fieldType)) {
        const left = parseNumeric(stringifyRaw(raw));
        const right = parseNumeric(value);
        return left !== null && right !== null && left === right;
      }
      if (DATE_LIKE.has(fieldType)) {
        const left = normalizeRecordDateValue(stringifyRaw(raw));
        const right = normalizeRecordDateValue(value) ?? value.trim();
        return Boolean(left && right && left === right);
      }
      return values.some((v) => valuesMatch(stringifyRaw(raw), v));
    }
    case "is_not": {
      if (fieldType === "lookup") {
        if (isFieldValueEmpty(raw)) {
          return true;
        }
        return !values.some((v) => lookupMatches(record, rule.fieldApiName, v));
      }
      if (isPicklistFieldType(fieldType)) {
        if (isFieldValueEmpty(raw)) {
          return true;
        }
        return !values.some((v) => picklistMatches(raw, v));
      }
      if (NUMERIC.has(fieldType)) {
        const left = parseNumeric(stringifyRaw(raw));
        const right = parseNumeric(value);
        if (left === null || right === null) {
          return true;
        }
        return left !== right;
      }
      return !values.some((v) => valuesMatch(stringifyRaw(raw), v));
    }
    case "gte":
    case "lte": {
      const left = parseNumeric(stringifyRaw(raw));
      const right = parseNumeric(value);
      if (left === null || right === null) {
        return false;
      }
      return operand === "gte" ? left >= right : left <= right;
    }
    case "is_today": {
      const instant = parseRecordInstant(raw);
      if (!instant) {
        return false;
      }
      const today = startOfLocalDay(reference);
      const day = startOfLocalDay(instant);
      return day.getTime() === today.getTime();
    }
    case "is_in_past": {
      const instant = parseRecordInstant(raw);
      if (!instant) {
        return false;
      }
      return instant.getTime() < startOfLocalDay(reference).getTime();
    }
    case "is_in_future": {
      const instant = parseRecordInstant(raw);
      if (!instant) {
        return false;
      }
      return instant.getTime() >= addDays(startOfLocalDay(reference), 1).getTime();
    }
    case "is_before": {
      const instant = parseRecordInstant(raw);
      const anchor = parseRecordInstant(value);
      if (!instant || !anchor) {
        return false;
      }
      return instant.getTime() < anchor.getTime();
    }
    case "is_after": {
      const instant = parseRecordInstant(raw);
      const anchor = parseRecordInstant(value);
      if (!instant || !anchor) {
        return false;
      }
      return instant.getTime() > anchor.getTime();
    }
    case "is_relative": {
      const range = resolveRelativeDateRange(value, reference);
      const instant = parseRecordInstant(raw);
      if (!range || !instant) {
        return false;
      }
      const t = instant.getTime();
      return t >= range.from.getTime() && t < range.to.getTime();
    }
    default:
      return true;
  }
}

export function evaluateFilterGroup(
  records: PilotRecordListItem[],
  schema: CustomObjectSchemaListItem,
  group: DashboardFilterGroup | null | undefined,
  reference: Date = new Date(),
): PilotRecordListItem[] {
  if (!group || group.rules.length === 0) {
    return records;
  }

  return records.filter((record) => {
    if (group.logic === "or") {
      return group.rules.some((rule) => evaluateRule(record, schema, rule, reference));
    }
    return group.rules.every((rule) => evaluateRule(record, schema, rule, reference));
  });
}
