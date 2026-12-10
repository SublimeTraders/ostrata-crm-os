import { DEFAULT_CURRENCY_DECIMALS, normalizeCurrencyDecimals } from "@/lib/workspace/currency-field";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";

import {
  filterFieldsForPilotDisplay,
  serializeSchemaFieldsForMeta,
} from "@/lib/operations/record-display";
import { getEffectiveSchemaPermissions } from "@/lib/operations/member-record-permissions";
import { isQuoteComputedReadonlyField } from "@/lib/operations/quote-totals";
import { isAiFieldType } from "@/lib/workspace/ai-field";
import type { PilotRecordListField, PilotRecordListMeta, PilotRecordPermissions } from "./types";

function enrichFieldsFromLiveSchema(
  fields: PilotRecordListField[],
  schema: CustomObjectSchemaListItem,
): PilotRecordListField[] {
  return fields.map((field) => {
    const live = schema.fields.find((candidate) => candidate.apiName === field.apiName);
    if (!live) {
      if (field.type !== "currency") {
        return field;
      }
      return {
        ...field,
        currencyDecimals: normalizeCurrencyDecimals(field.currencyDecimals),
      };
    }

    return {
      ...field,
      required: live.required,
      createdBy: live.createdBy,
      currencyCode: live.currencyCode ?? field.currencyCode,
      currencyDecimals: normalizeCurrencyDecimals(
        live.currencyDecimals ?? field.currencyDecimals,
      ),
    };
  });
}

export function resolveRecordListFieldsForDisplay(
  meta: Pick<PilotRecordListMeta, "schemaId" | "schemaName" | "fields">,
  liveSchema?: CustomObjectSchemaListItem | null,
  schemas?: CustomObjectSchemaListItem[],
): PilotRecordListField[] {
  const schemaForAuthorship =
    liveSchema && liveSchema.id === meta.schemaId
      ? liveSchema
      : (schemas?.find((item) => item.id === meta.schemaId) ?? null);

  if (schemaForAuthorship && schemaForAuthorship.id === meta.schemaId) {
    return serializeSchemaFieldsForMeta(schemaForAuthorship);
  }

  const fields = filterFieldsForPilotDisplay(meta.schemaName, meta.fields, schemaForAuthorship?.apiName);
  if (schemaForAuthorship) {
    return enrichFieldsFromLiveSchema(fields, schemaForAuthorship);
  }

  return fields.map((field) =>
    field.type === "currency"
      ? {
          ...field,
          currencyDecimals: normalizeCurrencyDecimals(
            field.currencyDecimals ?? DEFAULT_CURRENCY_DECIMALS,
          ),
        }
      : field,
  );
}

export function canEditPilotRecordField(
  field: PilotRecordListField,
  permissions: PilotRecordPermissions,
  schemaId: string,
  schemaName?: string,
): boolean {
  if (field.type === "auto_number") {
    return false;
  }

  if (isAiFieldType(field.type)) {
    return false;
  }

  if (schemaName && isQuoteComputedReadonlyField(schemaName, field.apiName)) {
    return false;
  }

  const schemaPerms = getEffectiveSchemaPermissions(permissions, schemaId);
  if (!schemaPerms.canUpdate) {
    return false;
  }

  const fieldPerms = permissions.fieldsBySchemaId[schemaId]?.[field.apiName];
  if (fieldPerms?.canRead === false) {
    return false;
  }
  if (fieldPerms?.canEdit === false) {
    return false;
  }

  return true;
}
