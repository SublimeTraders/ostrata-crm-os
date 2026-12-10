import { isCreateFieldDumpLeadIn } from "@/lib/operations/enrich-lookup-fields-from-text";
import { looksLikeEmailValue, looksLikeUrlValue } from "@/lib/operations/field-values";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import type { SchemaFieldDefinition } from "@/lib/workspace/schema-definition";

const CREATE_VERB_LINE_RE =
  /\b(?:cree|crée|créer|creer|create|add|nouveau|nouvelle|nouvel|new)\b/i;
const PHONE_VALUE_RE = /(?:\+?\d[\d().\s-]{6,}\d)/;
const LINKEDIN_URL_RE = /https?:\/\/(?:[\w.-]+\.)?linkedin\.com\/\S+/i;
const HTTP_URL_RE = /https?:\/\/[^\s]+/i;
const DOMAIN_LIKE_RE = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/i;
const COMPANY_SUFFIX_RE =
  /\b(?:sas|sarl|sa|gmbh|ltd|llc|inc|plc|spa|bv|nv|ag)\b/i;

function payloadLines(userText: string): string[] {
  return userText
    .split(/\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .filter((line) => !CREATE_VERB_LINE_RE.test(line))
    .filter((line) => !isCreateFieldDumpLeadIn(line));
}

function isDumpPayload(userText: string): boolean {
  if (isCreateFieldDumpLeadIn(userText)) {
    return true;
  }
  const lines = payloadLines(userText);
  if (lines.length >= 3) {
    return true;
  }
  const blob = lines.join("\n");
  const hasEmail = /[\w.+-]+@[\w.-]+\.\w+/.test(blob);
  const hasPhone = PHONE_VALUE_RE.test(blob);
  const hasUrl = /https?:\/\//i.test(blob);
  return lines.length >= 2 && hasEmail && (hasPhone || hasUrl);
}

function fieldIsEmpty(fields: Record<string, string>, apiName: string): boolean {
  return !fields[apiName]?.trim();
}

function findEmptyField(
  schema: CustomObjectSchemaListItem,
  fields: Record<string, string>,
  predicate: (field: SchemaFieldDefinition) => boolean,
): SchemaFieldDefinition | undefined {
  return schema.fields.find(
    (field) => predicate(field) && fieldIsEmpty(fields, field.apiName),
  );
}

function looksLikePersonNameToken(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed || looksLikeEmailValue(trimmed) || looksLikeUrlValue(trimmed)) {
    return false;
  }
  if (PHONE_VALUE_RE.test(trimmed) || /\d/.test(trimmed) || /[.]/.test(trimmed)) {
    return false;
  }
  return /^[\p{L}][\p{L}'’-]{0,40}$/u.test(trimmed);
}

function looksLikeOrgToken(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed || looksLikeEmailValue(trimmed) || looksLikeUrlValue(trimmed)) {
    return false;
  }
  if (PHONE_VALUE_RE.test(trimmed) || looksLikePersonNameToken(trimmed)) {
    return false;
  }
  const domainCandidate = trimmed.replace(/^www\./i, "").replace(/\/$/, "");
  if (DOMAIN_LIKE_RE.test(domainCandidate)) {
    return true;
  }
  return COMPANY_SUFFIX_RE.test(trimmed);
}

function takeMatchingLine(
  unused: string[],
  predicate: (line: string) => boolean,
): string | null {
  const index = unused.findIndex(predicate);
  if (index === -1) {
    return null;
  }
  return unused.splice(index, 1)[0] ?? null;
}

function assignIfEmpty(
  fields: Record<string, string>,
  field: SchemaFieldDefinition | undefined,
  value: string | null,
): void {
  if (!field || !value?.trim() || !fieldIsEmpty(fields, field.apiName)) {
    return;
  }
  fields[field.apiName] = value.trim();
}

/**
 * After LLM JSON extract, fill empty schema fields from an unlabeled/labeled paste.
 * Does not invent picklists, registry, or AI fields.
 */
export function fillMissingCreateFieldsFromDump(
  userText: string,
  fields: Record<string, string>,
  schema: CustomObjectSchemaListItem,
): Record<string, string> {
  if (!userText.trim() || !isDumpPayload(userText)) {
    return fields;
  }

  const next = { ...fields };
  const unused = payloadLines(userText);

  const email = takeMatchingLine(unused, looksLikeEmailValue);
  assignIfEmpty(
    next,
    findEmptyField(
      schema,
      next,
      (field) => field.type === "email" || field.apiName === "email",
    ),
    email,
  );

  const phone = takeMatchingLine(unused, (line) => PHONE_VALUE_RE.test(line));
  assignIfEmpty(
    next,
    findEmptyField(
      schema,
      next,
      (field) => field.type === "phone" || field.apiName === "phone",
    ),
    phone,
  );

  const linkedin = takeMatchingLine(unused, (line) => LINKEDIN_URL_RE.test(line));
  assignIfEmpty(
    next,
    findEmptyField(
      schema,
      next,
      (field) => /linkedin/i.test(field.apiName) || /linkedin/i.test(field.name),
    ),
    linkedin,
  );

  const website = takeMatchingLine(unused, (line) => HTTP_URL_RE.test(line));
  assignIfEmpty(
    next,
    findEmptyField(
      schema,
      next,
      (field) =>
        field.type === "url" ||
        /^(web|website|url|site)$/i.test(field.apiName) ||
        /^(web|website|site web)$/i.test(field.name.trim()),
    ),
    website,
  );

  const firstField = findEmptyField(schema, next, (field) => field.apiName === "first_name");
  assignIfEmpty(
    next,
    firstField,
    takeMatchingLine(unused, looksLikePersonNameToken),
  );
  const lastField = findEmptyField(schema, next, (field) => field.apiName === "last_name");
  assignIfEmpty(
    next,
    lastField,
    takeMatchingLine(
      unused,
      (line) => looksLikePersonNameToken(line) && line !== next.first_name?.trim(),
    ),
  );

  const org = unused.find(looksLikeOrgToken) ?? null;
  assignIfEmpty(
    next,
    findEmptyField(
      schema,
      next,
      (field) =>
        field.apiName === "company_name" ||
        /^company name$/i.test(field.name.trim()),
    ),
    org,
  );
  assignIfEmpty(
    next,
    findEmptyField(
      schema,
      next,
      (field) => field.apiName === "company" && field.type === "lookup",
    ),
    org,
  );

  return next;
}
