import type { SchemaFieldDefinition } from "@/lib/workspace/schema-definition";

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Strip leading object-type words the LLM often prefixes on lookup values. */
export function normalizeLookupSearchQuery(
  field: Pick<SchemaFieldDefinition, "apiName" | "name">,
  raw: string,
  targetObjectName?: string | null,
): string {
  let text = raw.trim();
  if (!text) {
    return text;
  }

  const prefixes = new Set<string>();
  prefixes.add(field.name.trim().toLowerCase());
  prefixes.add(field.apiName.trim().toLowerCase().replace(/_/g, " "));

  if (targetObjectName?.trim()) {
    const objectName = targetObjectName.trim().toLowerCase();
    prefixes.add(objectName);
    if (objectName.endsWith("ies")) {
      prefixes.add(objectName.slice(0, -3) + "y");
    } else if (objectName.endsWith("s")) {
      prefixes.add(objectName.slice(0, -1));
    }
  }

  for (const prefix of [...prefixes].sort((a, b) => b.length - a.length)) {
    if (!prefix) {
      continue;
    }
    const re = new RegExp(`^${escapeRegex(prefix)}\\s+`, "i");
    if (re.test(text)) {
      text = text.replace(re, "").trim();
      break;
    }
  }

  return text;
}
