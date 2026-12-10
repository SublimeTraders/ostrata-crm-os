import { formatNewRecordName } from "@/lib/operations/format-object-label";
import { isQuoteItemsSchemaName } from "@/lib/operations/quote-totals";
import { lookupDisplayKey } from "@/lib/operations/record-display";
import type { AppLocale } from "@/i18n/config";
import { isAddressFieldType } from "@/lib/workspace/address-field";
import { isCheckboxFieldType, parseCheckboxValue } from "@/lib/workspace/checkbox-field";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import { CONTACTS_OBJECT_NAME } from "@/lib/workspace/contacts-schema";
import { isLookupField } from "@/lib/workspace/object-links";
import { isPicklistFieldType } from "@/lib/workspace/select-field";
import { getLocalizedSchemaFieldName } from "@/lib/workspace/schema-label-locale";
import { extractScheduleDateTimeFromText } from "@/lib/operations/resolve-relative-datetime";
import type { SchemaFieldDefinition } from "@/lib/workspace/schema-definition";

const INTERNAL_RECORD_ID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isLikelyInternalRecordId(value: string): boolean {
  return INTERNAL_RECORD_ID_RE.test(value.trim());
}

export function isPlaceholderRecordName(
  recordName: string,
  schemaName: string,
  schemaApiName?: string,
): boolean {
  const trimmed = recordName.trim();
  if (!trimmed) {
    return true;
  }
  return (
    trimmed === formatNewRecordName(schemaName, "en", schemaApiName) ||
    trimmed === formatNewRecordName(schemaName, "fr", schemaApiName)
  );
}

export function looksLikeEmailValue(value: string): boolean {
  return /^[\w.+-]+@[\w.-]+\.\w+$/.test(value.trim());
}

export function looksLikeUrlValue(value: string): boolean {
  return /^https?:\/\//i.test(value.trim());
}

/** Whether record.name should be copied into editable name/title fields in the UI. */
export function shouldHydrateRecordNameIntoFieldValues(
  recordName: string,
  schemaName?: string,
): boolean {
  const trimmed = recordName.trim();
  if (!trimmed) {
    return false;
  }
  if (isLikelyInternalRecordId(trimmed)) {
    return false;
  }
  if (schemaName && isPlaceholderRecordName(trimmed, schemaName)) {
    return false;
  }
  if (looksLikeEmailValue(trimmed) || looksLikeUrlValue(trimmed)) {
    return false;
  }
  return true;
}

function shouldUseFieldValueForRecordName(field: SchemaFieldDefinition): boolean {
  if (isLookupField(field)) {
    return false;
  }
  if (isAddressFieldType(field.type)) {
    return false;
  }
  if (
    field.type === "auto_number" ||
    field.type === "datetime" ||
    field.type === "date" ||
    field.type === "currency" ||
    field.type === "percent" ||
    field.type === "number" ||
    field.type === "email" ||
    field.type === "url" ||
    field.type === "phone" ||
    isCheckboxFieldType(field.type) ||
    isPicklistFieldType(field.type)
  ) {
    return false;
  }
  return true;
}

/** Stop unquoted values at the next `key: value` so `name: Sarah Chen email: x` does not swallow email. */
const KV_PATTERN =
  /([\p{L}_][\p{L}\p{N}_]*)\s*[:=]\s*("([^"]+)"|'([^']+)'|(.+?))(?=\s+[\p{L}_][\p{L}\p{N}_]*\s*[:=]\s+\S|$)/giu;

export function extractKeyValuePairs(text: string): Record<string, string> {
  const values: Record<string, string> = {};
  let match: RegExpExecArray | null;
  const re = new RegExp(KV_PATTERN.source, KV_PATTERN.flags);

  while ((match = re.exec(text)) !== null) {
    const key = match[1]!.toLowerCase();
    const value = (match[3] ?? match[4] ?? match[5] ?? "").trim();
    if (value) values[key] = value;
  }

  return values;
}

export function stripKeyValuePairs(text: string): string {
  return text.replace(KV_PATTERN, " ").replace(/\s+/g, " ").trim();
}

const GENERIC_PERSON_NAME_KEYS = new Set(["name", "full_name", "fullname", "full name"]);

function clipValueBeforeNextKeyValue(value: string): string {
  return value.replace(/\s+[\p{L}_][\p{L}\p{N}_]*\s*[:=]\s+\S[\s\S]*$/u, "").trim();
}

/** First token → given name; remainder → family name. */
export function splitPersonName(fullName: string): { first_name: string; last_name: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return { first_name: "", last_name: "" };
  }
  if (parts.length === 1) {
    return { first_name: parts[0]!, last_name: "" };
  }
  return {
    first_name: parts[0]!,
    last_name: parts.slice(1).join(" "),
  };
}

function schemaHasContactNameParts(fields: SchemaFieldDefinition[]): boolean {
  return (
    fields.some((field) => field.apiName === "first_name") &&
    fields.some((field) => field.apiName === "last_name")
  );
}

function schemaHasNameField(fields: SchemaFieldDefinition[]): boolean {
  return fields.some((field) => field.apiName === "name");
}

/**
 * Contacts store given + family name. If the full name landed in first_name
 * (or a generic `name` key) and last_name is empty, split it.
 */
export function applyContactNameSplit(
  values: Record<string, string>,
  schema: CustomObjectSchemaListItem,
): Record<string, string> {
  if (!schemaHasContactNameParts(schema.fields)) {
    return values;
  }

  const next = { ...values };
  const genericName = clipValueBeforeNextKeyValue(
    next.name ??
    next.full_name ??
    next.fullname ??
    "",
  );

  if (genericName && !schemaHasNameField(schema.fields)) {
    if (!next.first_name?.trim() && !next.last_name?.trim()) {
      const split = splitPersonName(genericName);
      if (split.first_name) next.first_name = split.first_name;
      if (split.last_name) next.last_name = split.last_name;
    }
    delete next.name;
    delete next.full_name;
    delete next.fullname;
  }

  if (next.first_name) {
    next.first_name = clipValueBeforeNextKeyValue(next.first_name);
  }
  if (next.last_name) {
    next.last_name = clipValueBeforeNextKeyValue(next.last_name);
  }

  const first = next.first_name?.trim() ?? "";
  const last = next.last_name?.trim() ?? "";
  if (first && !last) {
    const split = splitPersonName(clipValueBeforeNextKeyValue(first));
    if (split.last_name) {
      next.first_name = split.first_name;
      next.last_name = split.last_name;
    }
  }

  return next;
}

/** Map parsed keys (label or api name) to schema field api names. */
export function mapValuesToSchemaFields(
  raw: Record<string, string>,
  fields: SchemaFieldDefinition[],
): Record<string, string> {
  const mapped: Record<string, string> = {};
  const hasContactNames = schemaHasContactNameParts(fields);
  const hasNameField = schemaHasNameField(fields);

  for (const [key, value] of Object.entries(raw)) {
    const normalized = key.toLowerCase();
    const spaced = normalized.replace(/_/g, " ");
    const field =
      fields.find(
        (f) =>
          f.apiName.toLowerCase() === normalized ||
          f.name.toLowerCase() === normalized ||
          f.name.toLowerCase().replace(/\s+/g, "_") === normalized,
      ) ??
      fields.find((f) =>
        (FR_FIELD_LABEL_SYNONYMS[f.apiName] ?? []).some(
          (synonym) => synonym.toLowerCase() === normalized,
        ),
      );
    if (field && value.trim()) {
      mapped[field.apiName] = value.trim();
      continue;
    }

    if (
      hasContactNames &&
      !hasNameField &&
      value.trim() &&
      (GENERIC_PERSON_NAME_KEYS.has(normalized) || GENERIC_PERSON_NAME_KEYS.has(spaced))
    ) {
      const split = splitPersonName(clipValueBeforeNextKeyValue(value));
      if (split.first_name && !mapped.first_name) mapped.first_name = split.first_name;
      if (split.last_name && !mapped.last_name) mapped.last_name = split.last_name;
    }
  }

  return mapped;
}

export function getPrimaryNameField(
  schema: CustomObjectSchemaListItem,
): SchemaFieldDefinition | undefined {
  if (schema.name === CONTACTS_OBJECT_NAME) {
    return schema.fields.find((f) => f.apiName === "first_name");
  }

  const byApi =
    schema.fields.find((f) => f.apiName === "name") ??
    schema.fields.find((f) => f.apiName === "title");
  if (byApi) return byApi;

  return schema.fields.find((f) => f.required && !f.type.startsWith("select:"));
}

function contactDisplayName(values: Record<string, string>): string | null {
  const first = values.first_name?.trim() ?? "";
  const last = values.last_name?.trim() ?? "";
  const full = [first, last].filter(Boolean).join(" ");
  return full || null;
}

export const FR_FIELD_LABEL_SYNONYMS: Record<string, string[]> = {
  amount: ["montant", "valeur"],
  stage: ["etape", "statut"],
  name: ["nom"],
  first_name: ["prenom", "prénom"],
  last_name: ["nom de famille", "nom"],
  title: ["titre", "intitule", "intitulé"],
  email: ["courriel", "mail"],
  phone: ["telephone", "téléphone", "tel", "tél"],
  company: ["societe", "société", "nom societe", "nom société"],
  company_name: ["company", "societe", "société", "nom societe", "nom société", "nom de l'entreprise"],
  website: ["web", "site", "site web", "url"],
  web: ["website", "site", "site web", "url"],
  linkedin: ["linkedin", "linkedin url", "profil linkedin"],
};

function fieldLabelAliases(field: SchemaFieldDefinition): string[] {
  const aliases = new Set<string>();
  aliases.add(field.apiName);
  aliases.add(field.apiName.replace(/_/g, " "));
  aliases.add(field.name);
  for (const synonym of FR_FIELD_LABEL_SYNONYMS[field.apiName] ?? []) {
    aliases.add(synonym);
  }
  return [...aliases].sort((a, b) => b.length - a.length);
}

/** Trims a chained clause connector (`Bob and` before `last name is …`). */
function finalizeExtractedFieldValue(raw: string): string {
  return raw
    .trim()
    .replace(/\s+and\s*$/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Pasted CRM cards use `:`, `=`, `-`, `·`, or `|` between label and value. */
const LABEL_VALUE_DELIM_CHARS = String.raw`:·•|=–—-`;

function escapeFieldAlias(alias: string): string {
  return alias
    .trim()
    .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    .replace(/\s+/g, "\\s+");
}

function fieldLabelValuePrefixRe(escapedAlias: string): RegExp {
  return new RegExp(
    `(?<![\\p{L}\\p{N}_])(${escapedAlias})(?:\\s*\\([^\\)]{0,40}\\))?\\s*[${LABEL_VALUE_DELIM_CHARS}]\\s*`,
    "giu",
  );
}

function clipValueBeforeNextLabel(
  value: string,
  aliases: { escaped: string }[],
): string {
  let end = value.length;
  for (const { escaped } of aliases) {
    const re = new RegExp(
      `(?:^|\\s)(${escaped})(?:\\s*\\([^\\)]{0,40}\\))?\\s*[${LABEL_VALUE_DELIM_CHARS}]\\s+`,
      "iu",
    );
    const match = re.exec(value);
    if (match?.index != null && match.index > 0 && match.index < end) {
      end = match.index;
    }
  }
  return finalizeExtractedFieldValue(value.slice(0, end));
}

/**
 * Parses `first name is Bob and last name is Smith` / `where email is …` style phrasing.
 */
function parseNaturalLanguageIsFieldValues(
  text: string,
  fields: SchemaFieldDefinition[],
): Record<string, string> {
  const found: Record<string, string> = {};
  const working = text
    .trim()
    .replace(/^(?:where|with|whose|having)\s+/i, "")
    .replace(/\b(?:where|with|whose|having)\s+/gi, "")
    .trim();

  if (!working || !/\s+is\s+/i.test(working)) {
    return found;
  }

  type IsMatch = { apiName: string; index: number; valueStart: number };
  const isMatches: IsMatch[] = [];
  const usedIndexes = new Set<number>();

  const aliasEntries = fields.flatMap((field) =>
    fieldLabelAliases(field).map((alias) => ({ field, alias })),
  );
  aliasEntries.sort((a, b) => b.alias.length - a.alias.length);

  for (const { field, alias } of aliasEntries) {
    const escaped = alias
      .trim()
      .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
      .replace(/\s+/g, "\\s+");
    const re = new RegExp(`\\b(${escaped})\\s+is\\s+`, "gi");
    let match: RegExpExecArray | null;
    while ((match = re.exec(working)) !== null) {
      if (usedIndexes.has(match.index)) {
        continue;
      }
      for (let i = match.index; i < match.index + match[0].length; i++) {
        usedIndexes.add(i);
      }
      isMatches.push({
        apiName: field.apiName,
        index: match.index,
        valueStart: match.index + match[0].length,
      });
    }
  }

  isMatches.sort((a, b) => a.index - b.index);

  for (let i = 0; i < isMatches.length; i++) {
    const current = isMatches[i]!;
    const valueEnd = isMatches[i + 1]?.index ?? working.length;
    const value = finalizeExtractedFieldValue(
      working.slice(current.valueStart, valueEnd),
    );
    if (value && !found[current.apiName]) {
      found[current.apiName] = value;
    }
  }

  return found;
}

function looksLikeNaturalLanguageFieldPhrase(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) {
    return false;
  }
  return (
    /^(?:where|with|whose|having)\s+/i.test(trimmed) ||
    /\b[\w][\w\s]*\s+is\s+/i.test(trimmed)
  );
}

/**
 * Parses `first name: Andrei last name: Stan` style input without bleeding into the next key.
 */
export function parseFieldValuesFromText(
  text: string,
  fields: SchemaFieldDefinition[],
): Record<string, string> {
  const found: Record<string, string> = {
    ...parseNaturalLanguageIsFieldValues(text, fields),
  };

  const emailMatch = text.match(/[\w.+-]+@[\w.-]+\.\w+/);
  if (emailMatch) {
    const emailField = fields.find((f) => f.apiName === "email" || f.type === "email");
    if (emailField) {
      found[emailField.apiName] = emailMatch[0];
    }
  }

  type KeyMatch = { apiName: string; index: number; valueStart: number };
  const keyMatches: KeyMatch[] = [];
  const usedIndexes = new Set<number>();
  const aliasEntries = fields.flatMap((field) =>
    fieldLabelAliases(field).map((alias) => ({
      apiName: field.apiName,
      escaped: escapeFieldAlias(alias),
    })),
  );

  for (const field of fields) {
    for (const alias of fieldLabelAliases(field)) {
      const escaped = escapeFieldAlias(alias);
      const re = fieldLabelValuePrefixRe(escaped);
      let match: RegExpExecArray | null;
      while ((match = re.exec(text)) !== null) {
        if (usedIndexes.has(match.index)) {
          continue;
        }
        usedIndexes.add(match.index);
        keyMatches.push({
          apiName: field.apiName,
          index: match.index,
          valueStart: match.index + match[0].length,
        });
      }
    }
  }

  keyMatches.sort((a, b) => a.index - b.index);

  for (let i = 0; i < keyMatches.length; i++) {
    const current = keyMatches[i]!;
    const valueEnd = keyMatches[i + 1]?.index ?? text.length;
    const value = clipValueBeforeNextLabel(
      text.slice(current.valueStart, valueEnd),
      aliasEntries,
    );
    if (value && !found[current.apiName]) {
      found[current.apiName] = value;
    }
  }

  for (const field of fields) {
    if (found[field.apiName]) {
      continue;
    }
    if (field.type === "datetime") {
      const schedule = extractScheduleDateTimeFromText(text);
      if (schedule) {
        found[field.apiName] = schedule;
      }
    }
  }

  const lower = text.toLowerCase();
  for (const field of fields) {
    if (found[field.apiName]) {
      continue;
    }
    if (field.type.startsWith("select:")) {
      const options = field.type
        .slice("select:".length)
        .split("·")
        .map((option) => option.trim())
        .filter(Boolean);
      for (const option of options) {
        if (lower.includes(option.toLowerCase())) {
          found[field.apiName] = option;
          break;
        }
      }
    }
  }

  return found;
}

/** @deprecated Prefer parseFieldValuesFromText for /create parsing. */
export function extractImplicitFieldValues(
  text: string,
  fields: SchemaFieldDefinition[],
): Record<string, string> {
  return parseFieldValuesFromText(text, fields);
}

export function applyFreeTextAsName(
  freeText: string,
  schema: CustomObjectSchemaListItem,
  values: Record<string, string>,
): Record<string, string> {
  const trimmed = freeText.trim();
  if (!trimmed) {
    return applyContactNameSplit(values, schema);
  }

  if (/[:=]/.test(trimmed) || looksLikeNaturalLanguageFieldPhrase(trimmed)) {
    return applyContactNameSplit(values, schema);
  }

  if (schemaHasContactNameParts(schema.fields)) {
    if (values.first_name?.trim() || values.last_name?.trim()) {
      return applyContactNameSplit(values, schema);
    }
    const { first_name, last_name } = splitPersonName(
      clipValueBeforeNextKeyValue(trimmed),
    );
    return applyContactNameSplit(
      {
        ...values,
        ...(first_name ? { first_name } : {}),
        ...(last_name ? { last_name } : {}),
      },
      schema,
    );
  }

  const primary = getPrimaryNameField(schema);
  if (primary && !values[primary.apiName]) {
    return { ...values, [primary.apiName]: trimmed };
  }

  return values;
}

export function getMissingRequiredFields(
  schema: CustomObjectSchemaListItem,
  values: Record<string, string>,
): SchemaFieldDefinition[] {
  return schema.fields.filter((field) => {
    if (!field.required) return false;
    const value = values[field.apiName];
    if (isCheckboxFieldType(field.type)) {
      return !parseCheckboxValue(value);
    }
    return value === undefined || value.trim() === "";
  });
}

/** Visual label marker for required fields in Operations record cards. */
export function formatRequiredFieldLabel(
  name: string,
  required?: boolean,
): string {
  return required ? `${name} *` : name;
}

export function formatMissingRequiredFieldLabels(
  locale: AppLocale,
  objectApiName: string,
  missing: SchemaFieldDefinition[],
): string {
  return missing
    .map((field) =>
      getLocalizedSchemaFieldName(locale, objectApiName, field.apiName, field.name),
    )
    .join(", ");
}

function deriveQuoteItemRecordName(values: Record<string, string>): string | null {
  const line = values.line_number?.trim();
  const product = values[lookupDisplayKey("product")]?.trim();
  if (line && product) {
    return `${line} · ${product}`;
  }
  if (line) {
    return line;
  }
  if (product) {
    return product;
  }
  return null;
}

export function deriveRecordName(
  schema: CustomObjectSchemaListItem,
  values: Record<string, string>,
  locale: import("@/i18n/config").AppLocale = "en",
): string {
  if (isQuoteItemsSchemaName(schema.name)) {
    const fromLine = deriveQuoteItemRecordName(values);
    if (fromLine) {
      return fromLine;
    }
  }

  if (schema.name === CONTACTS_OBJECT_NAME) {
    const fromNames = contactDisplayName(values);
    if (fromNames) {
      return fromNames;
    }
  }

  const primary = getPrimaryNameField(schema);
  if (primary && values[primary.apiName]?.trim()) {
    return values[primary.apiName].trim();
  }

  for (const field of schema.fields) {
    if (!shouldUseFieldValueForRecordName(field)) {
      continue;
    }
    const value = values[field.apiName];
    if (value?.trim()) {
      return value.trim();
    }
  }

  return formatNewRecordName(schema.name, locale, schema.apiName);
}
