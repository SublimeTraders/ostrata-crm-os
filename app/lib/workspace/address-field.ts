import { getCountryLabel } from "@/lib/workspace/country-field";

export const ADDRESS_FIELD_TYPE = "address" as const;

export const ADDRESS_PART_KEYS = [
  "street",
  "street2",
  "city",
  "state",
  "postal_code",
  "country",
] as const;

export type AddressPartKey = (typeof ADDRESS_PART_KEYS)[number];

export type AddressParts = Record<AddressPartKey, string>;

export function isAddressFieldType(type: string): boolean {
  return type === ADDRESS_FIELD_TYPE;
}

export function isAddressHelperKey(key: string, fieldApiName: string): boolean {
  for (const part of ADDRESS_PART_KEYS) {
    if (key === addressSubfieldKey(fieldApiName, part)) {
      return true;
    }
  }
  return false;
}

export function copyAddressValuesToOutput(
  fieldApiName: string,
  values: Record<string, string>,
  out: Record<string, string>,
): void {
  for (const part of ADDRESS_PART_KEYS) {
    const subKey = addressSubfieldKey(fieldApiName, part);
    if (subKey in values) {
      out[subKey] = values[subKey]!;
    }
  }
}

export function addressSubfieldKey(fieldApiName: string, part: AddressPartKey): string {
  return `${fieldApiName}__${part}`;
}

export function emptyAddressParts(): AddressParts {
  return {
    street: "",
    street2: "",
    city: "",
    state: "",
    postal_code: "",
    country: "",
  };
}

export function readAddressParts(
  fieldApiName: string,
  source: Record<string, string | undefined>,
): AddressParts {
  const parts = emptyAddressParts();
  for (const key of ADDRESS_PART_KEYS) {
    parts[key] = source[addressSubfieldKey(fieldApiName, key)]?.trim() ?? "";
  }
  return parts;
}

export function writeAddressParts(
  fieldApiName: string,
  parts: Partial<AddressParts>,
): Record<string, string> {
  const next: Record<string, string> = {};
  for (const key of ADDRESS_PART_KEYS) {
    const value = parts[key]?.trim() ?? "";
    if (value) {
      next[addressSubfieldKey(fieldApiName, key)] = value;
    }
  }
  return next;
}

/** Always emits every subkey (empty string when cleared) for sparse edits. */
export function writeAddressPartsComplete(
  fieldApiName: string,
  parts: Partial<AddressParts>,
): Record<string, string> {
  const next: Record<string, string> = {};
  for (const key of ADDRESS_PART_KEYS) {
    next[addressSubfieldKey(fieldApiName, key)] = parts[key]?.trim() ?? "";
  }
  return next;
}

export function formatAddressParts(parts: Partial<AddressParts>): string {
  const lines: string[] = [];
  const street = [parts.street, parts.street2].filter(Boolean).join(", ");
  if (street) {
    lines.push(street);
  }

  const cityLine = [parts.city, parts.state, parts.postal_code]
    .filter((segment) => segment?.trim())
    .join(", ");
  if (cityLine) {
    lines.push(cityLine);
  }

  const countryRaw = parts.country?.trim() ?? "";
  if (countryRaw) {
    const countryLabel = getCountryLabel(countryRaw) ?? countryRaw;
    lines.push(countryLabel);
  }

  return lines.join("\n");
}

export function googleMapsSearchUrl(parts: Partial<AddressParts>): string | null {
  const query = formatAddressParts(parts).replace(/\n/g, ", ").trim();
  if (!query) {
    return null;
  }
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

export function mergeAddressSubfieldsFromRaw(
  raw: Record<string, string>,
  fieldApiNames: string[],
  mapped: Record<string, string>,
): Record<string, string> {
  const next = { ...mapped };
  for (const fieldApiName of fieldApiNames) {
    copyAddressValuesToOutput(fieldApiName, raw, next);
  }
  return next;
}

export function mergeAddressSubfieldsForSchema(
  raw: Record<string, string>,
  fields: Array<{ apiName: string; type: string }>,
  mapped: Record<string, string>,
): Record<string, string> {
  const addressApiNames = fields
    .filter((field) => isAddressFieldType(field.type))
    .map((field) => field.apiName);
  return mergeAddressSubfieldsFromRaw(raw, addressApiNames, mapped);
}

export function mergeAddressIntoValues(
  fieldApiName: string,
  values: Record<string, string>,
  parts: Partial<AddressParts>,
  options?: { overwrite?: boolean },
): Record<string, string> {
  const overwrite = options?.overwrite ?? false;
  const next = { ...values };

  for (const key of ADDRESS_PART_KEYS) {
    const subKey = addressSubfieldKey(fieldApiName, key);
    const incoming = parts[key]?.trim() ?? "";
    if (!incoming) {
      continue;
    }
    if (overwrite || !next[subKey]?.trim()) {
      next[subKey] = incoming;
    }
  }

  return next;
}
