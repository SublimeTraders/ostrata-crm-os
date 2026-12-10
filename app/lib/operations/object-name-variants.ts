import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";

/**
 * Object-name variant generation, consolidated from several near-duplicate
 * copies. Two singularization rules intentionally coexist:
 *
 * - `singularizeObjectWord` is the most complete rule ("Companies" → "Company",
 *   "ies" → "y") and is used for schema *resolution* (resolve-object-schema).
 * - `naiveSingularize` only drops a trailing "s" ("companies" → "companie") and
 *   is used for intent *detection* label variants (pilot-query-intent,
 *   pilot-list-browse-intent). Switching detection to the ies-aware rule would
 *   add new match candidates (e.g. "company") and change which messages are
 *   classified as object queries, so the original behavior is preserved.
 */

/** "ies" → "y", otherwise drop a trailing "s" (words longer than 3 chars). */
export function singularizeObjectWord(word: string): string {
  if (word.endsWith("ies")) return word.slice(0, -3) + "y";
  if (word.endsWith("s") && word.length > 3) return word.slice(0, -1);
  return word;
}

/** Drops a trailing "s" only (words longer than 3 chars); no "ies" handling. */
export function naiveSingularize(word: string): string {
  return word.endsWith("s") && word.length > 3 ? word.slice(0, -1) : word;
}

/**
 * Label variants used by intent-detection scans (case preserved, naive
 * singularization — see module note above).
 */
export function objectLabelVariants(schema: CustomObjectSchemaListItem): string[] {
  const api = schema.apiName.replace(/_/g, " ");
  const singular = naiveSingularize(api);
  return [schema.name, schema.apiName, api, `${singular}s`, singular].filter(Boolean);
}

/**
 * Lowercased labels that refer to the object type itself (not a record search
 * term). Adds the opposite number form for each label: trailing-"s" labels get
 * the bare singular; others get an "s"-suffixed plural.
 */
export function objectTypeLabelVariants(
  schema: CustomObjectSchemaListItem,
): Set<string> {
  const raw = [
    schema.name,
    schema.apiName,
    schema.apiName.replace(/_/g, " "),
  ].filter(Boolean);

  const variants = new Set<string>();
  for (const label of raw) {
    const lower = label.toLowerCase().trim();
    if (!lower) continue;
    variants.add(lower);
    if (lower.endsWith("s") && lower.length > 1) {
      variants.add(lower.slice(0, -1));
    } else {
      variants.add(`${lower}s`);
    }
  }
  return variants;
}
