import { toApiName } from "@/lib/workspace/api-name";
import { getFieldMaxLength } from "@/lib/workspace/field-type-constraints";
import { DEFAULT_OBJECT_SCHEMA_NAMES } from "@/lib/workspace/default-object-schemas";
import {
  DEFAULT_CURRENCY_DECIMALS,
  parseCurrencyCodeFromRecord,
  parseCurrencyDecimalsFromRecord,
} from "@/lib/workspace/currency-field";
import { parseAutoNumberFromRecord } from "@/lib/workspace/auto-number-field";
import { isCountryFieldType, COUNTRY_FIELD_TYPE } from "@/lib/workspace/country-field";
import { parseHiddenFromLayoutFromRecord } from "@/lib/workspace/layout-field-visibility";
import type { AiFieldConfig } from "@/lib/workspace/ai-field";
import { isAiFieldType } from "@/lib/workspace/ai-field";
import {
  isPicklistFieldType,
  isSelectFieldType,
  parseLegacySelectType,
  parseSelectOptionsFromRecord,
  SELECT_FIELD_TYPE,
  type SelectFieldOption,
} from "@/lib/workspace/select-field";

export type LookupFieldConfig = {
  targetSchemaId: string;
  cardinality: "one" | "many";
};

export type SchemaFieldDefinition = {
  name: string;
  apiName: string;
  type: string;
  required?: boolean;
  maxLength: number | null;
  createdBy: string;
  updatedBy: string;
  createdAt: string;
  updatedAt: string;
  lookup?: LookupFieldConfig;
  selectOptions?: SelectFieldOption[];
  /** ISO 4217 code for currency fields. */
  currencyCode?: string;
  /** Fractional digits shown for currency fields (default 2). */
  currencyDecimals?: number;
  /** Auto number pattern and seed used for generated values. */
  autoNumber?: { format: string; start: number };
  /** When true, field is omitted from Operations, Live Views, and Telegram layout UIs. */
  hiddenFromLayout?: boolean;
  /** AI field configuration (scoring prompt scaffold for future admin UI). */
  aiField?: AiFieldConfig;
};

/** True for calendar date and datetime fields (filter/compare by local calendar day). */
export function isDateLikeField(
  field: Pick<SchemaFieldDefinition, "type"> | string | null | undefined,
): boolean {
  const type = typeof field === "string" ? field : field?.type;
  return type === "date" || type === "datetime";
}

/** Workspace-created fields may be deleted; seeded/system fields may not. */
export function isUserDeletableField(field: SchemaFieldDefinition): boolean {
  return field.createdBy !== "system";
}

/** User-created fields may have their type converted between allowed pairs. */
export function isUserModifiableField(field: SchemaFieldDefinition): boolean {
  return isUserDeletableField(field);
}

/** Apply admin-defined field order from Setup → Objects (all schema fields). */
export function applySchemaFieldOrder(
  existing: SchemaFieldDefinition[],
  orderedFieldApiNames: string[],
): { fields: SchemaFieldDefinition[] } | { error: "invalid_order" } {
  if (orderedFieldApiNames.length !== existing.length) {
    return { error: "invalid_order" };
  }

  const apiNames = new Set(existing.map((field) => field.apiName));
  if (new Set(orderedFieldApiNames).size !== apiNames.size) {
    return { error: "invalid_order" };
  }

  for (const apiName of orderedFieldApiNames) {
    if (!apiNames.has(apiName)) {
      return { error: "invalid_order" };
    }
  }

  const byApiName = new Map(existing.map((field) => [field.apiName, field]));
  return {
    fields: orderedFieldApiNames.map((apiName) => byApiName.get(apiName)!),
  };
}

/** Display label is editable for any field when the caller has schema admin access. */
export function canEditFieldName(): boolean {
  return true;
}

/** API name is editable on custom objects for user-created fields only. */
export function canEditFieldApiName(
  field: SchemaFieldDefinition,
  objectIsDefault: boolean,
): boolean {
  return !objectIsDefault && isUserModifiableField(field);
}

/** @deprecated Use {@link canEditFieldApiName} for API names and {@link canEditFieldName} for labels. */
export function canEditFieldIdentity(
  field: SchemaFieldDefinition,
  objectIsDefault: boolean,
): boolean {
  return canEditFieldApiName(field, objectIsDefault);
}

/** Picklist values can be edited for any select field (including seeded deal stage). */
export function canEditSelectFieldOptions(field: SchemaFieldDefinition): boolean {
  return isSelectFieldType(field.type);
}

/** Currency code can be edited on any currency field (including seeded deal amount). */
export function canEditCurrencyFieldConfig(field: SchemaFieldDefinition): boolean {
  return field.type === "currency";
}

export function parseSchemaDefinition(
  value: unknown,
  options?: { objectName?: string; objectCreatedAt?: string; objectUpdatedAt?: string },
): SchemaFieldDefinition[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const fallbackAt = options?.objectCreatedAt ?? new Date().toISOString();
  const isDefaultObject =
    options?.objectName != null && DEFAULT_OBJECT_SCHEMA_NAMES.includes(options.objectName);

  const fields: SchemaFieldDefinition[] = [];

  for (const item of value) {
    if (!item || typeof item !== "object") {
      continue;
    }

    const record = item as Record<string, unknown>;
    const name = typeof record.name === "string" ? record.name.trim() : "";
    if (!name) {
      continue;
    }

    const apiName =
      typeof record.api_name === "string" && record.api_name.trim()
        ? record.api_name.trim()
        : toApiName(name);

    let type = typeof record.type === "string" ? record.type.trim() : "text_short";
    let selectOptions = parseSelectOptionsFromRecord(record);

    if (isCountryFieldType(type)) {
      type = COUNTRY_FIELD_TYPE;
      selectOptions = [];
    } else if (isSelectFieldType(type)) {
      if (selectOptions.length === 0) {
        selectOptions = parseLegacySelectType(type);
      }
      type = SELECT_FIELD_TYPE;
    }

    const createdByRaw = record.created_by;
    let createdBy: string;
    if (typeof createdByRaw === "string" && createdByRaw.trim()) {
      createdBy = createdByRaw.trim();
    } else if (isDefaultObject) {
      createdBy = "system";
    } else {
      createdBy = "system";
    }

    const updatedByRaw = record.updated_by;
    const updatedBy =
      typeof updatedByRaw === "string" && updatedByRaw.trim() ? updatedByRaw.trim() : createdBy;

    const createdAt =
      typeof record.created_at === "string" && record.created_at
        ? record.created_at
        : fallbackAt;

    const updatedAt =
      typeof record.updated_at === "string" && record.updated_at
        ? record.updated_at
        : options?.objectUpdatedAt ?? createdAt;

    const maxLengthStored =
      typeof record.max_length === "number" ? record.max_length : undefined;

    let lookup: LookupFieldConfig | undefined;
    if (record.lookup && typeof record.lookup === "object") {
      const lookupRecord = record.lookup as Record<string, unknown>;
      const targetSchemaIdRaw =
        typeof lookupRecord.target_schema_id === "string"
          ? lookupRecord.target_schema_id
          : typeof lookupRecord.targetSchemaId === "string"
            ? lookupRecord.targetSchemaId
            : "";
      const targetSchemaId = targetSchemaIdRaw.trim();
      const cardinality = lookupRecord.cardinality === "many" ? "many" : "one";
      if (targetSchemaId) {
        lookup = { targetSchemaId, cardinality };
      }
    }

    const currencyCode = type === "currency" ? parseCurrencyCodeFromRecord(record) : undefined;
    const currencyDecimals =
      type === "currency"
        ? (parseCurrencyDecimalsFromRecord(record) ?? DEFAULT_CURRENCY_DECIMALS)
        : undefined;
    const autoNumber = type === "auto_number" ? parseAutoNumberFromRecord(record) : undefined;
    const required = record.required === true;
    const hiddenFromLayout = parseHiddenFromLayoutFromRecord(record, required);

    let aiField: AiFieldConfig | undefined;
    if (isAiFieldType(type) && record.ai_field && typeof record.ai_field === "object") {
      const aiFieldRecord = record.ai_field as Record<string, unknown>;
      const scoringPrompt =
        typeof aiFieldRecord.scoring_prompt === "string"
          ? aiFieldRecord.scoring_prompt.trim()
          : "";
      if (scoringPrompt) {
        aiField = { scoringPrompt };
      }
    }

    fields.push({
      name,
      apiName,
      type: type || "text_short",
      required,
      maxLength:
        isPicklistFieldType(type) || isAiFieldType(type)
          ? null
          : getFieldMaxLength(type, maxLengthStored),
      createdBy,
      updatedBy,
      createdAt,
      updatedAt,
      lookup,
      selectOptions: selectOptions.length > 0 ? selectOptions : undefined,
      currencyCode,
      currencyDecimals,
      autoNumber,
      ...(aiField ? { aiField } : {}),
      ...(hiddenFromLayout ? { hiddenFromLayout: true } : {}),
    });
  }

  return fields;
}
