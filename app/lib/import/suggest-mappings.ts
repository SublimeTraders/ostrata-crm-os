import type { ImportColumnMapping, ImportSourceType } from "@/lib/import/types";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import { listImportMappableFields } from "@/lib/import/import-field-rules";

const EXTERNAL_CRM_ALIASES: Record<string, readonly string[]> = {
  name: ["name", "company", "company name", "account name", "organization", "account"],
  first_name: ["firstname", "first name", "first_name", "fname", "given name"],
  last_name: ["lastname", "last name", "last_name", "lname", "surname", "family name"],
  email: ["email", "email address", "e-mail", "work email"],
  phone: ["phone", "phone number", "mobile", "mobile phone", "work phone"],
  title: ["title", "job title", "position", "role"],
  company_name: ["company name", "company", "account name", "organization"],
  website: ["website", "domain", "url", "web site"],
  industry: ["industry", "sector"],
  amount: ["amount", "deal amount", "value", "revenue"],
  stage: ["stage", "deal stage", "pipeline stage", "status"],
  close_date: ["close date", "closedate", "expected close", "closing date"],
  description: ["description", "notes", "comments"],
  subject: ["subject", "title", "name"],
  status: ["status", "state"],
};

function normalizeHeader(header: string): string {
  return header.trim().toLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " ");
}

function scoreAliasMatch(header: string, aliases: readonly string[]): number {
  const normalized = normalizeHeader(header);
  if (aliases.includes(normalized)) {
    return 100;
  }
  for (const alias of aliases) {
    if (normalized.includes(alias) || alias.includes(normalized)) {
      return 60;
    }
  }
  return 0;
}

export function suggestColumnMappings(input: {
  headers: string[];
  schema: CustomObjectSchemaListItem;
  sourceType: ImportSourceType;
}): ImportColumnMapping[] {
  const mappings: ImportColumnMapping[] = [];
  const usedFields = new Set<string>();
  const mappableFields = listImportMappableFields(input.schema);

  for (const header of input.headers) {
    let bestField: string | null = null;
    let bestScore = 0;

    for (const field of mappableFields) {
      if (usedFields.has(field.apiName)) {
        continue;
      }

      const directScore = scoreAliasMatch(header, [field.apiName, field.name]);
      const aliasScore =
        input.sourceType === "external_crm"
          ? scoreAliasMatch(header, EXTERNAL_CRM_ALIASES[field.apiName] ?? [])
          : 0;
      const score = Math.max(directScore, aliasScore);

      if (score > bestScore) {
        bestScore = score;
        bestField = field.apiName;
      }
    }

    if (bestField && bestScore >= 60) {
      mappings.push({ fileColumn: header, fieldApiName: bestField });
      usedFields.add(bestField);
    }
  }

  return mappings;
}

export function suggestEmbeddedMatchColumn(
  headers: string[],
  sourceType: ImportSourceType,
): string | null {
  const candidates =
    sourceType === "external_crm"
      ? ["company", "company name", "account name", "organization", "account"]
      : ["company", "company name", "organization"];

  for (const header of headers) {
    const normalized = normalizeHeader(header);
    if (candidates.includes(normalized)) {
      return header;
    }
  }

  for (const header of headers) {
    const normalized = normalizeHeader(header);
    if (candidates.some((candidate) => normalized.includes(candidate))) {
      return header;
    }
  }

  return null;
}
