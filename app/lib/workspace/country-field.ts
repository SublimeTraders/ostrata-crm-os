import type { SelectFieldOption } from "@/lib/workspace/select-field";

import { CRM_COUNTRY_OPTIONS } from "@/lib/workspace/country-options-data";

export const COUNTRY_FIELD_TYPE = "country" as const;

export const CRM_COUNTRIES: readonly SelectFieldOption[] = CRM_COUNTRY_OPTIONS;

export function isCountryFieldType(type: string): boolean {
  return type === COUNTRY_FIELD_TYPE;
}

export function getCountrySelectOptions(): SelectFieldOption[] {
  return [...CRM_COUNTRIES];
}

export function getCountryLabel(apiName: string): string | null {
  const code = apiName.trim().toUpperCase();
  if (!code) {
    return null;
  }
  return CRM_COUNTRIES.find((country) => country.apiName === code)?.label ?? null;
}

function normalizeCountryToken(value: string): string {
  return value.trim().toLowerCase().replace(/[^a-z0-9]/g, "");
}

function countryPhraseMatchesOption(phrase: string, option: SelectFieldOption): boolean {
  const needle = normalizeCountryToken(phrase);
  if (!needle) {
    return false;
  }
  const label = normalizeCountryToken(option.label);
  const api = normalizeCountryToken(option.apiName);
  return needle === label || needle === api;
}

/** Values that match known countries (labels + api names). Empty when phrase is not a country. */
export function resolveCountryFilterValues(userValue: string): string[] {
  const phrases = userValue
    .split(/\s*,\s*|\s+or\s+/i)
    .map((part) => part.trim())
    .filter(Boolean);
  if (phrases.length === 0) {
    return [];
  }

  const matches = new Set<string>();
  for (const phrase of phrases) {
    for (const option of CRM_COUNTRIES) {
      if (countryPhraseMatchesOption(phrase, option)) {
        matches.add(option.apiName);
        matches.add(option.label);
      }
    }
  }

  return [...matches];
}

export function isKnownCountryFilterValue(userValue: string): boolean {
  return resolveCountryFilterValues(userValue).length > 0;
}
