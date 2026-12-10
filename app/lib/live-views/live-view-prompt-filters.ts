import type { PilotSearchFiltersSpec } from "@/lib/operations/types";

/** Infer list filters from natural-language live view prompts (e.g. "contacts added this month"). */
export function inferLiveViewFiltersFromPrompt(
  prompt: string,
): PilotSearchFiltersSpec | undefined {
  const lower = prompt.toLowerCase();
  const spec: PilotSearchFiltersSpec = {};

  const mentionsTimeScope =
    /\b(added|created|new|updated|cr[eé][eé]s?)\b/i.test(lower) ||
    /\b(contacts?|deals?|leads?|records?|companies|soci[eé]t[eé]s?|affaires?)\b/.test(lower);

  if (
    (/\bthis month\b/.test(lower) || /\bce mois(?:-ci)?\b/.test(lower)) &&
    mentionsTimeScope
  ) {
    spec.created_date_range = "this_month";
  } else if (
    (/\blast month\b/.test(lower) || /\bmois dernier\b/.test(lower)) &&
    mentionsTimeScope
  ) {
    spec.created_date_range = "last_month";
  } else if (
    (/\bthis week\b/.test(lower) || /\bcette semaine\b/.test(lower)) &&
    mentionsTimeScope
  ) {
    spec.created_date_range = "this_week";
  } else if (
    (/\blast week\b/.test(lower) || /\bsemaine derni[eè]re\b/.test(lower)) &&
    mentionsTimeScope
  ) {
    spec.created_date_range = "last_week";
  } else if (
    (/\btoday\b/.test(lower) || /\baujourd['']hui\b/.test(lower)) &&
    mentionsTimeScope
  ) {
    spec.created_date_range = "today";
  } else if (
    (/\byesterday\b/.test(lower) || /\bhier\b/.test(lower)) &&
    mentionsTimeScope
  ) {
    spec.created_date_range = "yesterday";
  }

  return Object.keys(spec).length > 0 ? spec : undefined;
}
