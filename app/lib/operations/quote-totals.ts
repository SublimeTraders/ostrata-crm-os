import { DEFAULT_CURRENCY_DECIMALS, normalizeCurrencyDecimals } from "@/lib/workspace/currency-field";
import type { PilotRecordListField } from "@/lib/operations/types";

export const QUOTE_TOTAL_FIELD = "total";
export const QUOTE_ITEM_LINE_TOTAL_FIELD = "line_total";
export const QUOTE_ITEM_QUOTE_FIELD = "quote";

const QUOTE_ITEMS_SCHEMA_NAME = "Quote Items";
const QUOTES_SCHEMA_NAME = "Quotes";

export function isQuoteItemsSchemaName(schemaName: string): boolean {
  return schemaName.trim() === QUOTE_ITEMS_SCHEMA_NAME;
}

export function isQuotesSchemaName(schemaName: string): boolean {
  return schemaName.trim() === QUOTES_SCHEMA_NAME;
}

export function isQuoteComputedReadonlyField(schemaName: string, apiName: string): boolean {
  if (isQuotesSchemaName(schemaName) && apiName === QUOTE_TOTAL_FIELD) {
    return true;
  }
  if (isQuoteItemsSchemaName(schemaName) && apiName === QUOTE_ITEM_LINE_TOTAL_FIELD) {
    return true;
  }
  return false;
}

function parseNumeric(value: string | undefined): number {
  const trimmed = (value ?? "").trim();
  if (!trimmed) {
    return 0;
  }
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * Line amount after discount on the full line quantity:
 * quantity × unit price × (1 − discount% / 100).
 */
export function computeQuoteLineTotal(
  quantity: string | undefined,
  unitPrice: string | undefined,
  discountPercent: string | undefined,
  decimals: number = DEFAULT_CURRENCY_DECIMALS,
): string {
  const qty = parseNumeric(quantity);
  const price = parseNumeric(unitPrice);
  const discount = Math.min(100, Math.max(0, parseNumeric(discountPercent)));
  const lineTotal = qty * price * (1 - discount / 100);
  return lineTotal.toFixed(normalizeCurrencyDecimals(decimals));
}

export function applyComputedQuoteLineTotal(
  values: Record<string, string>,
  decimals: number = DEFAULT_CURRENCY_DECIMALS,
): Record<string, string> {
  return {
    ...values,
    [QUOTE_ITEM_LINE_TOTAL_FIELD]: computeQuoteLineTotal(
      values.quantity,
      values.unit_price,
      values.discount,
      decimals,
    ),
  };
}

/** Ensures rollup fields exist in Pilot UI even before schema patch has run. */
export function ensureQuoteComputedPilotFields(
  schemaName: string,
  fields: PilotRecordListField[],
): PilotRecordListField[] {
  const next = [...fields];

  if (isQuoteItemsSchemaName(schemaName)) {
    if (!next.some((field) => field.apiName === QUOTE_ITEM_LINE_TOTAL_FIELD)) {
      next.push({
        apiName: QUOTE_ITEM_LINE_TOTAL_FIELD,
        name: "Line total",
        type: "currency",
        required: false,
        createdBy: "system",
      });
    }
  }

  if (isQuotesSchemaName(schemaName)) {
    if (!next.some((field) => field.apiName === QUOTE_TOTAL_FIELD)) {
      next.push({
        apiName: QUOTE_TOTAL_FIELD,
        name: "Total",
        type: "currency",
        required: false,
        createdBy: "system",
      });
    }
  }

  return next;
}

export function lineTotalAmountFromCustomData(customData: Record<string, unknown>): number {
  const stored = String(customData[QUOTE_ITEM_LINE_TOTAL_FIELD] ?? "").trim();
  if (stored) {
    return parseNumeric(stored);
  }
  return parseNumeric(
    computeQuoteLineTotal(
      String(customData.quantity ?? ""),
      String(customData.unit_price ?? ""),
      String(customData.discount ?? ""),
    ),
  );
}
