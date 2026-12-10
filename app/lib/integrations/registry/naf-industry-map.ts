/**
 * Maps INSEE NAF Rev.2 section letters to Companies `industry` picklist apiNames
 * from default-object-schemas STANDARD_INDUSTRY options.
 */
export const NAF_SECTION_TO_INDUSTRY: Readonly<Record<string, string>> = {
  A: "manufacturing",
  B: "energy_utilities",
  C: "manufacturing",
  D: "energy_utilities",
  E: "energy_utilities",
  F: "real_estate",
  G: "retail_ecommerce",
  H: "professional_services",
  I: "retail_ecommerce",
  J: "software_technology",
  K: "financial_services",
  L: "real_estate",
  M: "professional_services",
  N: "professional_services",
  O: "professional_services",
  P: "education",
  Q: "healthcare_life_sciences",
  R: "media_entertainment",
  S: "professional_services",
  T: "professional_services",
  U: "professional_services",
};

const NAF_SECTION_LETTER_RE = /^([A-U])$/i;

/** Map NAF division (first two digits) to INSEE section letter. */
const NAF_DIVISION_TO_SECTION: ReadonlyArray<{ max: number; section: string }> = [
  { max: 3, section: "A" },
  { max: 9, section: "B" },
  { max: 33, section: "C" },
  { max: 35, section: "D" },
  { max: 39, section: "E" },
  { max: 43, section: "F" },
  { max: 47, section: "G" },
  { max: 53, section: "H" },
  { max: 56, section: "I" },
  { max: 63, section: "J" },
  { max: 66, section: "K" },
  { max: 68, section: "L" },
  { max: 75, section: "M" },
  { max: 82, section: "N" },
  { max: 84, section: "O" },
  { max: 85, section: "P" },
  { max: 88, section: "Q" },
  { max: 93, section: "R" },
  { max: 96, section: "S" },
  { max: 98, section: "T" },
  { max: 99, section: "U" },
];

function sectionFromDivision(division: number): string | null {
  if (!Number.isFinite(division) || division < 1) return null;
  for (const entry of NAF_DIVISION_TO_SECTION) {
    if (division <= entry.max) return entry.section;
  }
  return null;
}

/** Derive the NAF section letter from a full NAF/APE code (e.g. "62.02A" → "J"). */
export function nafSectionFromCode(nafCode: string | null | undefined): string | null {
  const normalized = nafCode?.trim().toUpperCase();
  if (!normalized) return null;

  if (NAF_SECTION_LETTER_RE.test(normalized)) {
    return normalized.toUpperCase();
  }

  const divisionMatch = /^(\d{2})/.exec(normalized);
  if (!divisionMatch) return null;
  return sectionFromDivision(Number.parseInt(divisionMatch[1]!, 10));
}

/** Map a NAF section letter or full NAF code to a Companies industry picklist apiName. */
export function industryApiNameFromNaf(
  nafCodeOrSection: string | null | undefined,
): string | null {
  const normalized = nafCodeOrSection?.trim().toUpperCase();
  if (!normalized) return null;

  if (normalized.length === 1) {
    return NAF_SECTION_TO_INDUSTRY[normalized] ?? null;
  }

  const section = nafSectionFromCode(normalized);
  if (!section) return null;
  return NAF_SECTION_TO_INDUSTRY[section] ?? null;
}

/** Valid industry apiNames seeded on Companies (STANDARD_INDUSTRY). */
export const STANDARD_INDUSTRY_API_NAMES = [
  "software_technology",
  "financial_services",
  "healthcare_life_sciences",
  "manufacturing",
  "retail_ecommerce",
  "professional_services",
  "real_estate",
  "education",
  "energy_utilities",
  "media_entertainment",
] as const;

export type StandardIndustryApiName = (typeof STANDARD_INDUSTRY_API_NAMES)[number];

export function isStandardIndustryApiName(value: string): value is StandardIndustryApiName {
  return (STANDARD_INDUSTRY_API_NAMES as readonly string[]).includes(value);
}
