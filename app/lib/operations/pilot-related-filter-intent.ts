import type { StructuredFieldFilter, StructuredSearchFilters } from "@/lib/ai/structured-search-filters";
import { objectLabelVariants } from "@/lib/operations/object-name-variants";
import {
  findSchemaField,
  parsePilotRecordFilters,
  buildFieldFilter,
  type FieldFilter,
} from "@/lib/operations/pilot-record-filters";
import { isCountryFieldType } from "@/lib/workspace/country-field";
import type { StructuredRelatedFieldFilter } from "@/lib/operations/pilot-related-field-filters";
import { resolveRelationForRelatedFilter } from "@/lib/operations/pilot-related-field-filters";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function normalizeCriteriaText(raw: string): string {
  return raw
    .trim()
    .replace(/[?.!]+$/, "")
    .replace(/^(?:the\s+)/i, "")
    .replace(/\s+(?:sector|industry)\s*$/i, "")
    .trim();
}

function messageMentionsObject(
  message: string,
  schema: CustomObjectSchemaListItem,
): boolean {
  const lower = message.toLowerCase();
  for (const variant of objectLabelVariants(schema)) {
    const pattern = new RegExp(`\\b${escapeRegExp(variant.toLowerCase())}\\b`, "i");
    if (pattern.test(lower)) {
      return true;
    }
  }
  return false;
}

export function hasCrossObjectFilterSignal(message: string): boolean {
  return /\b(?:associated\s+with|linked\s+to|related\s+to|based\s+in|that\s+have|that\s+are\s+associated)\b/i.test(
    message,
  );
}

function extractUpstreamCriteria(
  message: string,
  relatedSchema: CustomObjectSchemaListItem,
): string | null {
  for (const label of objectLabelVariants(relatedSchema)) {
    const esc = escapeRegExp(label);
    const patterns = [
      new RegExp(
        `\\b(?:associated\\s+with|linked\\s+to|related\\s+to|at|from|for)\\s+(?:the\\s+)?${esc}\\s+(?:in|with|where|that\\s+are)\\s+(.+)$`,
        "i",
      ),
      new RegExp(`\\b${esc}\\s+(?:in|with|where)\\s+(.+)$`, "i"),
      new RegExp(`\\b${esc}\\s+(?:in\\s+the\\s+)?(.+?)(?:\\s+sector|\\s+industry)?$`, "i"),
    ];

    for (const pattern of patterns) {
      const match = message.match(pattern);
      if (match?.[1]) {
        const criteria = normalizeCriteriaText(match[1]);
        if (criteria) {
          return criteria;
        }
      }
    }
  }

  return null;
}

function extractDownstreamCriteria(
  message: string,
  childSchema: CustomObjectSchemaListItem,
): string | null {
  for (const label of objectLabelVariants(childSchema)) {
    const esc = escapeRegExp(label);
    const patterns = [
      new RegExp(
        `\\b(?:that\\s+)?(?:have|with)\\s+(?:the\\s+)?${esc}\\s+(?:based\\s+in|located\\s+in|in|from|where)\\s+(.+)$`,
        "i",
      ),
      new RegExp(
        `\\b(?:having|with)\\s+(?:the\\s+)?${esc}\\s+(?:based\\s+in|in|from)\\s+(.+)$`,
        "i",
      ),
      new RegExp(
        `\\bhave\\s+(?:the\\s+)?${esc}\\b[^.]*?\\b(?:based\\s+in|located\\s+in|in|from)\\s+(.+)$`,
        "i",
      ),
    ];

    for (const pattern of patterns) {
      const match = message.match(pattern);
      if (match?.[1]) {
        const criteria = normalizeCriteriaText(match[1]);
        if (criteria) {
          return criteria;
        }
      }
    }
  }

  return null;
}

export function fieldFiltersToStructured(
  fields: FieldFilter[],
): StructuredFieldFilter[] {
  const structured: StructuredFieldFilter[] = [];

  for (const field of fields) {
    const item: StructuredFieldFilter = { field: field.fieldApiName };

    if (field.numericOp) {
      item.operator = field.numericOp;
      item.value = String(field.numericValue ?? "");
    } else if (field.empty === "empty") {
      item.operator = "is_empty";
    } else if (field.empty === "not_empty") {
      item.operator = "is_not_empty";
    } else if (field.dateOp && field.dateValue) {
      item.operator = field.dateOp;
      item.value = field.dateValue;
    } else if (field.matchValues.length === 1) {
      item.value = field.matchValues[0];
    } else if (field.matchValues.length > 1) {
      item.values = field.matchValues;
    } else {
      continue;
    }

    structured.push(item);
  }

  return structured;
}

function relatedFilterKey(spec: StructuredRelatedFieldFilter): string {
  return JSON.stringify({
    related_object: spec.related_object,
    via: spec.via ?? [],
    exists: spec.exists ?? true,
    field_filters: spec.field_filters ?? [],
  });
}

function mergeRelatedFilterSpecs(
  existing: StructuredRelatedFieldFilter[],
  incoming: StructuredRelatedFieldFilter[],
): StructuredRelatedFieldFilter[] {
  const seen = new Set(existing.map(relatedFilterKey));
  const merged = [...existing];

  for (const spec of incoming) {
    const key = relatedFilterKey(spec);
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    merged.push(spec);
  }

  return merged;
}

/** Move field_filters that belong on a related object off the queried object. */
export function relocateMisplacedRelatedFieldFilters(
  sourceSchema: CustomObjectSchemaListItem,
  structured: StructuredSearchFilters | undefined,
  schemas: CustomObjectSchemaListItem[],
): {
  structured: StructuredSearchFilters | undefined;
  relocated: StructuredRelatedFieldFilter[];
} {
  if (!structured?.field_filters?.length) {
    return { structured, relocated: [] };
  }

  const remaining: StructuredFieldFilter[] = [];
  const relocated: StructuredRelatedFieldFilter[] = [];

  for (const item of structured.field_filters) {
    const hint = item.field?.trim();
    if (!hint || findSchemaField(sourceSchema, hint)) {
      remaining.push(item);
      continue;
    }

    let moved = false;
    for (const relatedSchema of schemas) {
      if (relatedSchema.id === sourceSchema.id) {
        continue;
      }
      if (!findSchemaField(relatedSchema, hint)) {
        continue;
      }

      const relation = resolveRelationForRelatedFilter(
        sourceSchema,
        relatedSchema,
        schemas,
      );
      if (!relation || relation.direction !== "upstream") {
        continue;
      }

      relocated.push({
        related_object: relatedSchema.name,
        via: relation.viaFieldApiNames,
        field_filters: [item],
      });
      moved = true;
      break;
    }

    if (!moved) {
      remaining.push(item);
    }
  }

  if (relocated.length === 0) {
    return { structured, relocated: [] };
  }

  return {
    structured: {
      ...structured,
      field_filters: remaining.length > 0 ? remaining : undefined,
      related_filters: mergeRelatedFilterSpecs(
        structured.related_filters ?? [],
        relocated,
      ),
    },
    relocated,
  };
}

export function inferRelatedFieldFiltersFromUserMessage(
  sourceSchema: CustomObjectSchemaListItem,
  userMessage: string,
  schemas: CustomObjectSchemaListItem[],
): StructuredRelatedFieldFilter[] {
  const message = userMessage.trim();
  if (!message || !hasCrossObjectFilterSignal(message)) {
    return [];
  }

  const inferred: StructuredRelatedFieldFilter[] = [];

  for (const relatedSchema of schemas) {
    if (relatedSchema.id === sourceSchema.id) {
      continue;
    }
    if (!messageMentionsObject(message, relatedSchema)) {
      continue;
    }

    const relation = resolveRelationForRelatedFilter(
      sourceSchema,
      relatedSchema,
      schemas,
    );
    if (!relation) {
      continue;
    }

    const criteriaText =
      relation.direction === "upstream"
        ? extractUpstreamCriteria(message, relatedSchema)
        : extractDownstreamCriteria(message, relatedSchema);
    if (!criteriaText) {
      continue;
    }

    const parsed = parsePilotRecordFilters(relatedSchema, criteriaText, {});
    let fields = parsed.fields;

    if (fields.length === 0) {
      const countryField = relatedSchema.fields.find((field) =>
        isCountryFieldType(field.type),
      );
      if (countryField) {
        const built = buildFieldFilter(
          relatedSchema,
          countryField.apiName,
          criteriaText,
        );
        if (built) {
          fields = [built];
        }
      }
    }

    if (fields.length === 0) {
      continue;
    }

    inferred.push({
      related_object: relatedSchema.name,
      via:
        relation.direction === "upstream" ? relation.viaFieldApiNames : undefined,
      exists: relation.direction === "downstream" ? true : undefined,
      field_filters: fieldFiltersToStructured(fields),
    });
  }

  return inferred;
}

/** Relocate misplaced filters and infer cross-object joins from natural language. */
export function augmentStructuredSearchWithRelatedFilters(
  sourceSchema: CustomObjectSchemaListItem,
  structured: StructuredSearchFilters | undefined,
  userMessage: string | undefined,
  schemas: CustomObjectSchemaListItem[],
): StructuredSearchFilters | undefined {
  if (!schemas.length) {
    return structured;
  }

  const { structured: relocatedStructured } = relocateMisplacedRelatedFieldFilters(
    sourceSchema,
    structured,
    schemas,
  );

  const next: StructuredSearchFilters = { ...(relocatedStructured ?? {}) };
  const relatedFilters = [...(next.related_filters ?? [])];

  if (userMessage?.trim()) {
    const inferred = inferRelatedFieldFiltersFromUserMessage(
      sourceSchema,
      userMessage,
      schemas,
    );
    next.related_filters = mergeRelatedFilterSpecs(relatedFilters, inferred);
  } else if (relatedFilters.length > 0) {
    next.related_filters = relatedFilters;
  }

  const hasContent =
    Boolean(next.created_date_range) ||
    Boolean(next.updated_date_range) ||
    Boolean(next.text_search) ||
    Boolean(next.field_filters?.length) ||
    Boolean(next.related_filters?.length) ||
    Boolean(next.has_related) ||
    next.has_attachments != null;

  return hasContent ? next : structured;
}
