export const FIELD_TYPES = [
  "text_short",
  "text_long",
  "email",
  "phone",
  "url",
  "number",
  "percent",
  "auto_number",
  "address",
  "select",
  "country",
  "lookup",
  "date",
  "datetime",
  "currency",
  "checkbox",
  "ai_long_text",
  "ai_score",
] as const;

export type FieldType = (typeof FIELD_TYPES)[number];

export const FIELD_TYPE_LABELS: Record<FieldType, string> = {
  text_short: "Text (short)",
  text_long: "Text (long)",
  email: "Email",
  phone: "Phone",
  url: "URL",
  number: "Number",
  percent: "Percent",
  auto_number: "Auto number",
  address: "Address",
  select: "Select",
  country: "Country",
  lookup: "Lookup",
  date: "Date",
  datetime: "Datetime",
  currency: "Currency",
  checkbox: "Checkbox",
  ai_long_text: "AI field (Long text)",
  ai_score: "AI field (Score)",
};

export function isFieldType(value: string): value is FieldType {
  return (FIELD_TYPES as readonly string[]).includes(value);
}

/** User-facing label for stored type strings (includes legacy Pilot types). */
export function fieldTypeLabel(type: string): string {
  if (isFieldType(type)) {
    return FIELD_TYPE_LABELS[type];
  }

  const legacy: Record<string, string> = {
    text: "Text",
    number: "Number",
    date: "Date",
    boolean: "Checkbox",
  };

  if (type.startsWith("select:")) {
    return "Select";
  }

  if (type === "country") {
    return "Country";
  }

  return legacy[type] ?? type;
}

export function fieldTypeDisplay(type: string, maxLength: number | null): string {
  const label = fieldTypeLabel(type);
  if (maxLength != null) {
    return `${label} · max ${maxLength}`;
  }
  return label;
}
