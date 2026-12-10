import { formatIsoDateLocal } from "@/lib/dates/format-iso-date";

export type DateFieldOp = "eq" | "lt" | "lte" | "gt" | "gte" | "between";

export { formatIsoDateLocal };

/**
 * When the model passes relative-date prose as `value` without an operator,
 * map a small set of phrases to lt/gt vs today. Not general NL — only common tool mistakes.
 */
export function coerceModelDateFilterValue(
  value: string,
  reference: Date = new Date(),
): { op: Exclude<DateFieldOp, "between" | "eq">; anchorIso: string } | null {
  const lower = value.trim().toLowerCase().replace(/\s+/g, " ");

  if (
    /^(in the past|before today|past|overdue|already passed|has passed)$/.test(lower)
  ) {
    return { op: "lt", anchorIso: formatIsoDateLocal(reference) };
  }

  if (/^(in the future|after today)$/.test(lower)) {
    return { op: "gt", anchorIso: formatIsoDateLocal(reference) };
  }

  return null;
}

/** Infer lt/gt from the user's message when the model omitted operator. */
export function inferRelativeDateOperatorFromUserMessage(
  message: string,
): "lt" | "gt" | null {
  const lower = message.toLowerCase();

  if (/\b(in the future|after today)\b/.test(lower)) {
    return "gt";
  }

  if (/\b(in the past|before today|past|overdue|already passed)\b/.test(lower)) {
    return "lt";
  }

  return null;
}

export type ParsedDateFieldCriterion = {
  dateOp: DateFieldOp;
  dateValue?: string;
  matchValues?: string[];
};

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Normalize stored / filter values to YYYY-MM-DD when possible. */
export function normalizeRecordDateValue(stored: string): string | null {
  const trimmed = stored.trim();
  if (ISO_DATE_RE.test(trimmed)) {
    return trimmed;
  }
  const fromDateTime = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
  return fromDateTime?.[1] ?? null;
}

/** Apply structured dateOp + ISO value(s) from the model (no NL parsing). */
export function recordMatchesParsedDateCriterion(
  recordDate: string,
  criterion: ParsedDateFieldCriterion,
): boolean {
  if (criterion.dateOp === "between" && criterion.matchValues?.length) {
    const isoBounds = criterion.matchValues
      .map((value) => normalizeRecordDateValue(value))
      .filter((value): value is string => Boolean(value));
    if (isoBounds.length >= 2) {
      const sorted = [...isoBounds].sort();
      return recordDate >= sorted[0]! && recordDate <= sorted[sorted.length - 1]!;
    }
  }

  const anchor = criterion.dateValue;
  if (!anchor) {
    return false;
  }

  switch (criterion.dateOp) {
    case "eq":
      return recordDate === anchor;
    case "lt":
      return recordDate < anchor;
    case "lte":
      return recordDate <= anchor;
    case "gt":
      return recordDate > anchor;
    case "gte":
      return recordDate >= anchor;
    default:
      return false;
  }
}

/** Fix date filters where the model used eq + today instead of gt/lt from user intent. */
export function applyDateIntentFromUserMessage(
  schema: { fields: { apiName: string; type: string; name: string }[] },
  fields: import("@/lib/operations/pilot-record-filters").FieldFilter[],
  userMessage?: string,
  reference: Date = new Date(),
): import("@/lib/operations/pilot-record-filters").FieldFilter[] {
  const intent = userMessage?.trim()
    ? inferRelativeDateOperatorFromUserMessage(userMessage)
    : null;

  if (!intent) {
    return fields;
  }

  const today = formatIsoDateLocal(reference);

  return fields.map((filter) => {
    const fieldDef = schema.fields.find((f) => f.apiName === filter.fieldApiName);
    if (fieldDef?.type !== "date" && fieldDef?.type !== "datetime") {
      return filter;
    }

    if (filter.dateOp === "between") {
      return filter;
    }

    if (filter.dateOp === intent) {
      return filter;
    }

    if (filter.dateOp === "eq" || !filter.dateOp) {
      return {
        ...filter,
        fieldLabel: fieldDef.name,
        matchValues: [],
        dateOp: intent,
        dateValue: today,
        userPhrase: intent === "gt" ? "after today" : "before today",
      };
    }

    return filter;
  });
}
