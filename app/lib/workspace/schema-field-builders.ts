import { normalizeCurrencyCode, normalizeCurrencyDecimals } from "@/lib/workspace/currency-field";
import {
  normalizeAutoNumberFormat,
  normalizeAutoNumberStart,
} from "@/lib/workspace/auto-number-field";
import { isAiFieldType } from "@/lib/workspace/ai-field";
import { defaultMaxLengthForType } from "@/lib/workspace/field-type-constraints";
import type { FieldType } from "@/lib/workspace/field-types";
import type { LookupFieldConfig, SchemaFieldDefinition } from "@/lib/workspace/schema-definition";
import { ADDRESS_FIELD_TYPE } from "@/lib/workspace/address-field";
import { COUNTRY_FIELD_TYPE } from "@/lib/workspace/country-field";
import {
  SELECT_FIELD_TYPE,
  serializeSelectOptions,
  type SelectFieldOption,
} from "@/lib/workspace/select-field";

const SYSTEM_AUTHOR = "system" as const;

function nowIso(): string {
  return new Date().toISOString();
}

export function buildSystemField(input: {
  name: string;
  apiName: string;
  type: FieldType | string;
  required?: boolean;
  hiddenFromLayout?: boolean;
  lookup?: LookupFieldConfig;
  selectOptions?: SelectFieldOption[];
  currencyCode?: string;
  currencyDecimals?: number;
  autoNumberFormat?: string;
  autoNumberStart?: number;
  at?: string;
}): SchemaFieldDefinition {
  const at = input.at ?? nowIso();
  const isSelect = input.type === SELECT_FIELD_TYPE;
  const isCountry = input.type === COUNTRY_FIELD_TYPE;
  const isAddress = input.type === ADDRESS_FIELD_TYPE;
  const type = isSelect ? SELECT_FIELD_TYPE : input.type;
  const isCurrency = type === "currency";
  const isAutoNumber = type === "auto_number";
  return {
    name: input.name,
    apiName: input.apiName,
    type,
    required: input.required ?? false,
    maxLength:
      isSelect || isCountry || isAddress || isAiFieldType(type)
        ? null
        : defaultMaxLengthForType(type),
    createdBy: SYSTEM_AUTHOR,
    updatedBy: SYSTEM_AUTHOR,
    createdAt: at,
    updatedAt: at,
    lookup: input.lookup,
    selectOptions: isSelect ? input.selectOptions : undefined,
    currencyCode: isCurrency ? normalizeCurrencyCode(input.currencyCode) : undefined,
    currencyDecimals: isCurrency
      ? normalizeCurrencyDecimals(input.currencyDecimals)
      : undefined,
    autoNumber: isAutoNumber
      ? {
          format: normalizeAutoNumberFormat(input.autoNumberFormat),
          start: normalizeAutoNumberStart(input.autoNumberStart),
        }
      : undefined,
    ...(input.hiddenFromLayout === true && !(input.required ?? false)
      ? { hiddenFromLayout: true }
      : {}),
  };
}

export function buildUserField(input: {
  name: string;
  apiName: string;
  type: FieldType | string;
  required?: boolean;
  createdBy: string;
  lookup?: LookupFieldConfig;
  selectOptions?: SelectFieldOption[];
  currencyCode?: string;
  currencyDecimals?: number;
  autoNumberFormat?: string;
  autoNumberStart?: number;
}): SchemaFieldDefinition {
  const at = nowIso();
  const isSelect = input.type === SELECT_FIELD_TYPE;
  const isCountry = input.type === COUNTRY_FIELD_TYPE;
  const isAddress = input.type === ADDRESS_FIELD_TYPE;
  const type = isSelect ? SELECT_FIELD_TYPE : input.type;
  const isCurrency = type === "currency";
  const isAutoNumber = type === "auto_number";
  return {
    name: input.name,
    apiName: input.apiName,
    type,
    required: input.required ?? false,
    maxLength:
      isSelect || isCountry || isAddress || isAiFieldType(type)
        ? null
        : defaultMaxLengthForType(type),
    createdBy: input.createdBy,
    updatedBy: input.createdBy,
    createdAt: at,
    updatedAt: at,
    lookup: input.lookup,
    selectOptions: isSelect ? (input.selectOptions ?? []) : undefined,
    currencyCode: isCurrency ? normalizeCurrencyCode(input.currencyCode) : undefined,
    currencyDecimals: isCurrency
      ? normalizeCurrencyDecimals(input.currencyDecimals)
      : undefined,
    autoNumber: isAutoNumber
      ? {
          format: normalizeAutoNumberFormat(input.autoNumberFormat),
          start: normalizeAutoNumberStart(input.autoNumberStart),
        }
      : undefined,
  };
}

export function serializeSchemaField(field: SchemaFieldDefinition): Record<string, unknown> {
  const row: Record<string, unknown> = {
    name: field.name,
    api_name: field.apiName,
    type: field.type,
    required: field.required === true,
    created_by: field.createdBy,
    updated_by: field.updatedBy,
    created_at: field.createdAt,
    updated_at: field.updatedAt,
  };

  if (field.maxLength != null) {
    row.max_length = field.maxLength;
  }

  if (field.lookup) {
    row.lookup = {
      target_schema_id: field.lookup.targetSchemaId,
      cardinality: field.lookup.cardinality,
    };
  }

  if (field.selectOptions?.length) {
    row.select_options = serializeSelectOptions(field.selectOptions);
  }

  if (field.currencyCode) {
    row.currency_code = field.currencyCode;
  }

  if (field.currencyDecimals != null) {
    row.currency_decimals = field.currencyDecimals;
  }

  if (field.autoNumber) {
    row.auto_number = {
      format: normalizeAutoNumberFormat(field.autoNumber.format),
      start: normalizeAutoNumberStart(field.autoNumber.start),
    };
  }

  if (field.hiddenFromLayout === true && !field.required) {
    row.hidden_from_layout = true;
  }

  if (field.aiField?.scoringPrompt) {
    row.ai_field = {
      scoring_prompt: field.aiField.scoringPrompt,
    };
  }

  return row;
}
