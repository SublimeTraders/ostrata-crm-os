import {
  formatDateTimeForDateTimeLocalInput,
} from "@/lib/operations/resolve-relative-datetime";
import { resolveDateFieldValuesForCreate } from "@/lib/operations/resolve-relative-date";
import {
  formatCheckboxStoredValue,
  isCheckboxFieldType,
  parseCheckboxValue,
} from "@/lib/workspace/checkbox-field";
import {
  addressSubfieldKey,
  isAddressFieldType,
} from "@/lib/workspace/address-field";
import { getCountryLabel, getCountrySelectOptions } from "@/lib/workspace/country-field";
import {
  getSelectOptionsForField,
  isPicklistFieldType,
} from "@/lib/workspace/select-field";
import type { SchemaFieldDefinition } from "@/lib/workspace/schema-definition";

type FieldLike = Pick<SchemaFieldDefinition, "apiName" | "type" | "selectOptions">;

/** Map UI values to stored custom_data (api names, ISO dates). */
export function normalizePilotRecordValuesForSave(
  fields: FieldLike[],
  values: Record<string, string>,
  reference: Date = new Date(),
  timeZone?: string,
): Record<string, string> {
  const next = resolveDateFieldValuesForCreate(fields, values, reference, timeZone);

  for (const field of fields) {
    if (isCheckboxFieldType(field.type)) {
      const raw = next[field.apiName];
      if (raw === undefined) {
        continue;
      }
      next[field.apiName] = formatCheckboxStoredValue(parseCheckboxValue(raw));
      continue;
    }

    if (isAddressFieldType(field.type)) {
      const countryKey = addressSubfieldKey(field.apiName, "country");
      const countryRaw = next[countryKey]?.trim();
      if (!countryRaw) {
        continue;
      }
      const options = getCountrySelectOptions();
      const byLabel = options.find(
        (option) => option.label.toLowerCase() === countryRaw.toLowerCase(),
      );
      const byApi = options.find(
        (option) => option.apiName.toLowerCase() === countryRaw.toLowerCase(),
      );
      if (byLabel) {
        next[countryKey] = byLabel.apiName;
      } else if (byApi) {
        next[countryKey] = byApi.apiName;
      }
      continue;
    }

    if (!isPicklistFieldType(field.type)) {
      continue;
    }

    const raw = next[field.apiName]?.trim();
    if (!raw) {
      continue;
    }

    const options = getSelectOptionsForField(field);
    const byLabel = options.find(
      (option) => option.label.toLowerCase() === raw.toLowerCase(),
    );
    const byApi = options.find(
      (option) => option.apiName.toLowerCase() === raw.toLowerCase(),
    );

    if (byLabel) {
      next[field.apiName] = byLabel.apiName;
    } else if (byApi) {
      next[field.apiName] = byApi.apiName;
    }
  }

  return next;
}

/** Map stored custom_data to UI values (picklist labels for selects). */
export function normalizePilotRecordValuesForDisplay(
  fields: FieldLike[],
  values: Record<string, string>,
): Record<string, string> {
  const next = { ...values };

  for (const field of fields) {
    if (isCheckboxFieldType(field.type)) {
      const raw = next[field.apiName];
      if (raw === undefined) {
        continue;
      }
      next[field.apiName] = formatCheckboxStoredValue(parseCheckboxValue(raw));
      continue;
    }

    if (isAddressFieldType(field.type)) {
      const countryKey = addressSubfieldKey(field.apiName, "country");
      const countryRaw = next[countryKey]?.trim();
      if (!countryRaw) {
        continue;
      }
      const label = getCountryLabel(countryRaw);
      if (label) {
        next[countryKey] = label;
      }
      continue;
    }

    if (field.type === "datetime") {
      const raw = next[field.apiName]?.trim();
      if (raw) {
        next[field.apiName] = formatDateTimeForDateTimeLocalInput(raw);
      }
      continue;
    }

    if (!isPicklistFieldType(field.type)) {
      continue;
    }

    const raw = next[field.apiName]?.trim();
    if (!raw) {
      continue;
    }

    const options = getSelectOptionsForField(field);
    const byApi = options.find(
      (option) => option.apiName.toLowerCase() === raw.toLowerCase(),
    );
    const byLabel = options.find(
      (option) => option.label.toLowerCase() === raw.toLowerCase(),
    );

    if (byApi) {
      next[field.apiName] = byApi.label;
    } else if (byLabel) {
      next[field.apiName] = byLabel.label;
    }
  }

  return next;
}
