import {
  extractKeyValuePairs,
  mapValuesToSchemaFields,
  parseFieldValuesFromText,
  stripKeyValuePairs,
} from "@/lib/operations/field-values";
import {
  formatObjectPlural,
  formatObjectSingular,
} from "@/lib/operations/format-object-label";
import { resolveObjectSchema } from "@/lib/operations/resolve-object-schema";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";

export type ParsedCreateCommand = {
  objectHint: string | null;
  freeText: string;
  fieldValues: Record<string, string>;
};

const AS_OBJECT_RE =
  /^(.+?)\s+(?:as\s+(?:an?\s+)?|comme\s+(?:un(?:e)?\s+)?|en\s+tant\s+qu['’]?e\s+(?:un(?:e)?\s+)?)(\p{L}[\p{L}0-9_\s-]*)$/iu;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function schemaHintLabels(schema: CustomObjectSchemaListItem): string[] {
  const labels = new Set<string>();
  const name = schema.name.trim();
  if (name) {
    labels.add(name);
  }

  const api = schema.apiName.trim();
  if (api) {
    labels.add(api);
    labels.add(api.replace(/_/g, " "));
  }

  const singularFr = formatObjectSingular(schema.name, "fr");
  const pluralFr = formatObjectPlural(schema.name, "fr");
  if (singularFr) {
    labels.add(singularFr);
  }
  if (pluralFr) {
    labels.add(pluralFr);
  }

  return [...labels];
}

/** Longest workspace object label matching the start of the remainder (name or api name). */
export function findLeadingObjectHint(
  remainder: string,
  schemas: CustomObjectSchemaListItem[],
): { objectHint: string; freeText: string } | null {
  const trimmed = remainder.trim();
  if (!trimmed || schemas.length === 0) {
    return null;
  }

  type Candidate = { objectHint: string; length: number };
  const candidates: Candidate[] = [];

  for (const schema of schemas) {
    for (const label of schemaHintLabels(schema)) {
      const re = new RegExp(`^${escapeRegExp(label)}(?:\\s+|$)`, "i");
      if (re.test(trimmed)) {
        candidates.push({ objectHint: label, length: label.length });
      }
    }
  }

  if (candidates.length === 0) {
    return null;
  }

  candidates.sort((a, b) => b.length - a.length);
  const best = candidates[0]!;
  return {
    objectHint: best.objectHint,
    freeText: trimmed.slice(best.length).trim(),
  };
}

export function parseCreateCommandArgs(
  args: string,
  schemas: CustomObjectSchemaListItem[],
): ParsedCreateCommand {
  const fieldValues = extractKeyValuePairs(args);
  const remainder = stripKeyValuePairs(args);

  const asMatch = remainder.match(AS_OBJECT_RE);
  if (asMatch) {
    return {
      objectHint: asMatch[2]!.trim(),
      freeText: asMatch[1]!.trim(),
      fieldValues,
    };
  }

  const leading = findLeadingObjectHint(remainder, schemas);
  if (leading) {
    const freeText = stripKeyValuePairs(leading.freeText)
      .replace(/^(?:where|with|whose|having)\s+/i, "")
      .trim();
    return {
      objectHint: leading.objectHint,
      freeText,
      fieldValues,
    };
  }

  const tokens = remainder.split(/\s+/).filter(Boolean);
  if (tokens.length === 1 && !remainder.includes(":")) {
    return {
      objectHint: tokens[0]!,
      freeText: "",
      fieldValues,
    };
  }

  if (tokens.length > 1 && !remainder.includes(":")) {
    const firstToken = tokens[0]!;
    if (schemas.length > 0 && !("error" in resolveObjectSchema(schemas, firstToken))) {
      return {
        objectHint: firstToken,
        freeText: tokens.slice(1).join(" "),
        fieldValues,
      };
    }

    return {
      objectHint: null,
      freeText: remainder,
      fieldValues,
    };
  }

  return {
    objectHint: null,
    freeText: remainder,
    fieldValues,
  };
}

export function mergeCreateValues(
  schema: CustomObjectSchemaListItem,
  existing: Record<string, string>,
  parsed: ParsedCreateCommand,
  sourceText: string,
): Record<string, string> {
  const fromText = parseFieldValuesFromText(sourceText, schema.fields);
  const fromLegacyPairs = mapValuesToSchemaFields(
    { ...parsed.fieldValues, ...extractKeyValuePairs(sourceText) },
    schema.fields,
  );

  return { ...existing, ...fromLegacyPairs, ...fromText };
}
