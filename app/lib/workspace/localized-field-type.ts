type FieldTypeTranslator = {
  (key: string, values?: Record<string, string | number>): string;
  has(key: string): boolean;
};

export function localizedFieldTypeDisplay(
  type: string,
  maxLength: number | null,
  t: FieldTypeTranslator,
): string {
  const normalized = type.startsWith("select:") ? "select" : type;
  const label = t.has(normalized) ? t(normalized) : type;
  if (maxLength != null) {
    return t("withMaxLength", { label, max: maxLength });
  }
  return label;
}
