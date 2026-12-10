import type { FieldType } from "@/lib/workspace/field-types";
import { isFieldType } from "@/lib/workspace/field-types";

export const TEXT_SHORT_MAX_LENGTH = 120;
export const TEXT_LONG_MAX_LENGTH = 3000;

const CONVERSION_TARGETS: Partial<Record<FieldType, readonly FieldType[]>> = {
  text_short: ["text_long"],
  text_long: ["text_short"],
  phone: ["number"],
  number: ["phone"],
  percent: ["number"],
  date: ["datetime"],
  datetime: ["date"],
};

export function defaultMaxLengthForType(type: string): number | null {
  if (type === "text_short" || type === "text") {
    return TEXT_SHORT_MAX_LENGTH;
  }
  if (type === "text_long") {
    return TEXT_LONG_MAX_LENGTH;
  }
  if (
    type === "select" ||
    type.startsWith("select:") ||
    type === "country" ||
    type === "address" ||
    type === "ai_long_text" ||
    type === "ai_score"
  ) {
    return null;
  }
  return null;
}

export function getFieldMaxLength(type: string, stored?: number | null): number | null {
  if (typeof stored === "number" && stored > 0) {
    return stored;
  }
  return defaultMaxLengthForType(type);
}

export function convertibleFieldTypes(currentType: string): FieldType[] {
  if (!isFieldType(currentType)) {
    if (currentType === "text") {
      return ["text_short", "text_long"];
    }
    if (currentType === "number") {
      return ["phone"];
    }
    if (currentType === "date") {
      return ["datetime"];
    }
    return [];
  }

  return [...(CONVERSION_TARGETS[currentType] ?? [])];
}

export function canConvertFieldType(fromType: string, toType: string): boolean {
  if (fromType === "text" && toType === "text_short") {
    return true;
  }
  if (fromType === "text" && toType === "text_long") {
    return true;
  }
  if (fromType === "date" && toType === "datetime") {
    return true;
  }
  if (fromType === "datetime" && toType === "date") {
    return true;
  }
  return convertibleFieldTypes(fromType).includes(toType as FieldType);
}
