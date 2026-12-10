import type { AppLocale } from "@/i18n/config";
import {
  pilotSchemaAmbiguous,
  pilotSchemaNotFound,
  pilotSchemaWhichObject,
} from "@/lib/ai/pilot-ui-messages";
import { singularizeObjectWord as singularize } from "@/lib/operations/object-name-variants";
import {
  FR_OBJECT_HINT_SYNONYMS,
  normalizeObjectHintToken,
} from "@/lib/operations/object-hint-locale";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";

function normalizeHint(hint: string): string {
  return normalizeObjectHintToken(hint);
}

/** Colloquial names → schema apiName slug used in hintVariants matching. */
const OBJECT_HINT_SYNONYMS: Record<string, string> = {
  account: "companies",
  accounts: "companies",
  ...FR_OBJECT_HINT_SYNONYMS,
};

function synonymHints(hint: string): string[] {
  const normalized = normalizeHint(hint);
  const singular = singularize(normalized);
  const extra: string[] = [];
  for (const key of [normalized, singular]) {
    const target = OBJECT_HINT_SYNONYMS[key];
    if (target) {
      extra.push(target);
    }
  }
  return extra;
}

function hintVariants(hint: string): string[] {
  const base = normalizeHint(hint);
  const singular = singularize(base);
  return [base, singular, `${singular}s`, `${base}s`];
}

function schemaVariants(schema: CustomObjectSchemaListItem): string[] {
  const name = normalizeHint(schema.name);
  const api = normalizeHint(schema.apiName);
  return [name, api, singularize(name), singularize(api)];
}

export function resolveObjectSchema(
  schemas: CustomObjectSchemaListItem[],
  hint: string | null | undefined,
  locale: AppLocale = "en",
): { schema: CustomObjectSchemaListItem } | { error: string } {
  if (!hint?.trim()) {
    const examples = schemas.map((s) => `\`${s.name}\``).join(", ");
    return {
      error: pilotSchemaWhichObject(examples, locale, schemas.length > 0),
    };
  }

  const targets = [...hintVariants(hint), ...synonymHints(hint).flatMap((item) => hintVariants(item))];
  let matches = schemas.filter((schema) =>
    schemaVariants(schema).some((variant) => targets.includes(variant)),
  );

  if (matches.length === 0) {
    const partial = schemas.filter((schema) =>
      schemaVariants(schema).some((variant) =>
        targets.some(
          (target) =>
            target.length >= 3 &&
            (variant.startsWith(target) || target.startsWith(variant)),
        ),
      ),
    );
    if (partial.length === 1) {
      matches = partial;
    }
  }

  if (matches.length === 1) {
    return { schema: matches[0]! };
  }

  if (matches.length > 1) {
    return {
      error: pilotSchemaAmbiguous(
        matches.map((m) => m.name),
        locale,
      ),
    };
  }

  const available = schemas.map((s) => s.name).join(", ");
  return {
    error: pilotSchemaNotFound(hint.trim(), available, locale),
  };
}
