import {
  isIncidentalFilterText,
  stripIncidentalListModifiers,
  stripListSearchVerbPrefix,
} from "@/lib/operations/pilot-list-browse-intent";
import { stripObjectTypeWordsFromNamePhrase } from "@/lib/operations/pilot-name-search-intent";
import {
  buildHasRelatedFilter,
  type HasRelatedFilter,
} from "@/lib/operations/pilot-record-filters";
import { objectLabelVariants as labelVariants } from "@/lib/operations/object-name-variants";
import {
  FR_OBJECT_HINT_SYNONYMS,
  normalizeObjectHintToken,
} from "@/lib/operations/object-hint-locale";
import { resolveObjectSchema } from "@/lib/operations/resolve-object-schema";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";

function searchLabelsForSchema(schema: CustomObjectSchemaListItem): string[] {
  const labels = [...labelVariants(schema)];
  const api = normalizeObjectHintToken(schema.apiName);
  for (const [hint, slug] of Object.entries(FR_OBJECT_HINT_SYNONYMS)) {
    if (slug === api) {
      labels.push(hint);
    }
  }
  return [...new Set(labels)].sort((a, b) => b.length - a.length);
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function stripListCommandPrefix(message: string): string {
  return stripListSearchVerbPrefix(message);
}

export type MultiObjectSearchIntent = {
  schemas: CustomObjectSchemaListItem[];
  filterText: string;
  label: string;
};

/**
 * "show deals and companies", "list deals, contacts" → multiple object types, one combined list.
 */
export function parseMultipleObjectsFromMessage(
  message: string,
  schemas: CustomObjectSchemaListItem[],
): MultiObjectSearchIntent | null {
  if (isRecordQuestionNotSearch(message)) {
    return null;
  }

  const text = stripListCommandPrefix(message);
  if (!text || !/\s+and\s+|,\s*|\s*&\s*/i.test(text)) {
    return null;
  }

  const segments = text
    .split(/\s+and\s+|,\s*|\s*&\s*/i)
    .map((part) => part.trim().replace(/^all\s+/i, "").trim())
    .filter(Boolean);

  if (segments.length < 2) {
    return null;
  }

  const resolved: CustomObjectSchemaListItem[] = [];
  const seen = new Set<string>();

  for (const segment of segments) {
    const match = resolveObjectSchema(schemas, segment);
    if ("error" in match) {
      continue;
    }
    if (seen.has(match.schema.id)) {
      continue;
    }
    seen.add(match.schema.id);
    resolved.push(match.schema);
  }

  if (resolved.length < 2) {
    return null;
  }

  return {
    schemas: resolved,
    filterText: "",
    label: resolved.map((s) => s.name).join(" and "),
  };
}

/** Resolve several object types from tool args (object_names or "Deals and Companies"). */
export function resolveSchemasFromObjectNames(
  schemas: CustomObjectSchemaListItem[],
  names: string[],
): CustomObjectSchemaListItem[] {
  const resolved: CustomObjectSchemaListItem[] = [];
  const seen = new Set<string>();

  for (const raw of names) {
    const parts = raw.split(/\s+and\s+|,\s*|\s*&\s*/i).map((p) => p.trim()).filter(Boolean);
    for (const part of parts.length > 0 ? parts : [raw]) {
      const match = resolveObjectSchema(schemas, part);
      if ("error" in match || seen.has(match.schema.id)) {
        continue;
      }
      seen.add(match.schema.id);
      resolved.push(match.schema);
    }
  }

  return resolved;
}

/** "any new projects?", "recent deals" — recency list, not name search. */
export function isNewRecordsIntent(message: string): boolean {
  const t = message.trim().toLowerCase();
  if (!t) return false;
  if (/\b(?:add|create|insert)\s+(?:a\s+|an\s+)?new\b/i.test(t)) {
    return false;
  }
  return (
    /\b(?:any\s+)?new\b/.test(t) ||
    /\brecent(?:ly)?\b/.test(t) ||
    /\blatest\b/.test(t)
  );
}

/** Remove qualifier words left after object type is extracted. */
export function stripNewRecordsQualifiers(text: string): string {
  return text
    .trim()
    .replace(/^(?:are\s+there\s+)?(?:any\s+)?(?:new|recent|latest)\s+/i, "")
    .replace(/\s+(?:new|recent|latest)\s*$/i, "")
    .replace(/^(?:any\s+)?(?:new|recent|latest)\s*$/i, "")
    .replace(/[?.!]+$/, "")
    .trim();
}

/** Junk the model infers after broken object-label stripping (e.g. "any new s"). */
export function textSearchIsQualifierJunk(raw: string): boolean {
  const t = raw.trim().toLowerCase();
  if (!t) return true;
  if (isIncidentalFilterText(t)) return true;
  if (/^(?:any\s+)?new\s*s?$/i.test(t)) return true;
  if (/^(?:any\s+)?(?:new|recent|latest)$/i.test(t)) return true;
  if (
    /^(?:list|show|get|find|search|display|see|trouve(?:r)?|cherche(?:r)?|montre(?:r)?|affiche(?:r)?|liste(?:r)?|voir)(?:[\s-]+(?:me|moi|my|mes?|mon|ma|nos?|notre|vos?|votre|our|tes?|ton|ta|leur|leurs))?$/i.test(
      t,
    )
  ) {
    return true;
  }
  return false;
}

function matchObjectLabelAtBoundary(
  text: string,
  label: string,
): { filterText: string } | { exact: true } | null {
  const escaped = escapeRegExp(label);
  const whereMatch = text.match(
    new RegExp(`^${escaped}s?\\b\\s+where\\s+(.+)$`, "i"),
  );
  if (whereMatch?.[1]) {
    return { filterText: `where ${whereMatch[1].trim()}` };
  }

  const leadMatch = text.match(new RegExp(`^${escaped}s?\\b\\s+(.+)$`, "i"));
  if (leadMatch?.[1]) {
    return { filterText: leadMatch[1].trim() };
  }

  const trailMatch = text.match(new RegExp(`^(.+?)\\s+${escaped}s?\\b$`, "i"));
  if (trailMatch?.[1]) {
    return { filterText: trailMatch[1].trim() };
  }

  if (new RegExp(`^${escaped}s?\\b$`, "i").test(text)) {
    return { exact: true };
  }

  return null;
}

/** Field/detail questions — not "find projects …" searches. */
export function isRecordQuestionNotSearch(message: string): boolean {
  const t = message.trim();
  if (!t) return false;
  if (/\b(?:list|show|find|search|count)\s+(?:me\s+)?(?:all\s+)?/i.test(t)) {
    return false;
  }
  return (
    /^(?:when|what|who|how|which|where)\b/i.test(t) ||
    (t.includes("?") &&
      /\b(?:when|what|who|how|which)\b/i.test(t) &&
      !/\b(?:list|show|find|search)\b/i.test(t))
  );
}

/** Pull object type + filter clause from messages like "list projects where assignee is Bernard". */
export function parseMessageForObjectSearch(
  message: string,
  schemas: CustomObjectSchemaListItem[],
): { objectName: string; filterText: string } | null {
  if (isRecordQuestionNotSearch(message)) {
    return null;
  }

  if (parseMultipleObjectsFromMessage(message, schemas)) {
    return null;
  }

  const text = stripListCommandPrefix(message);

  if (!text) return null;

  const hasRelatedIntent = parseHasRelatedSearchIntent(message, schemas);
  if (hasRelatedIntent) {
    return {
      objectName: hasRelatedIntent.parentObjectName,
      filterText: "",
    };
  }

  const ordered = [...schemas].sort(
    (a, b) => b.name.length - a.name.length,
  );

  for (const schema of ordered) {
    for (const label of searchLabelsForSchema(schema)) {
      const escaped = escapeRegExp(label);
      const whereMatch = text.match(
        new RegExp(`^${escaped}\\s+where\\s+(.+)$`, "i"),
      );
      if (whereMatch?.[1]) {
        return {
          objectName: schema.name,
          filterText: `where ${whereMatch[1].trim()}`,
        };
      }

      const restMatch = text.match(new RegExp(`^${escaped}\\s+(.+)$`, "i"));
      if (restMatch?.[1]) {
        return {
          objectName: schema.name,
          filterText: stripObjectTypeWordsFromNamePhrase(
            restMatch[1].trim(),
            schema.name,
          ),
        };
      }

      if (new RegExp(`^${escaped}$`, "i").test(text)) {
        return { objectName: schema.name, filterText: "" };
      }
    }
  }

  for (const schema of ordered) {
    for (const label of searchLabelsForSchema(schema)) {
      if (label.length < 3) continue;
      const boundary = matchObjectLabelAtBoundary(text, label);
      if (!boundary) continue;
      const resolved = resolveObjectSchema(schemas, label);
      if ("error" in resolved) continue;
      if ("exact" in boundary) {
        return { objectName: resolved.schema.name, filterText: "" };
      }
      let filterText = boundary.filterText;
      if (isNewRecordsIntent(message) || isNewRecordsIntent(filterText)) {
        filterText = stripNewRecordsQualifiers(filterText);
      }
      if (
        !filterText ||
        isRecordQuestionNotSearch(filterText) ||
        isIncidentalFilterText(filterText)
      ) {
        return { objectName: resolved.schema.name, filterText: "" };
      }
      return {
        objectName: resolved.schema.name,
        filterText: stripObjectTypeWordsFromNamePhrase(
          filterText,
          resolved.schema.name,
        ),
      };
    }
  }

  return null;
}

/** "and", "and companies" — conjunctions from multi-type requests, not search terms. */
export function textSearchIsConjunctionJunk(raw: string): boolean {
  const t = raw.trim().toLowerCase();
  if (!t) return true;
  if (t === "and" || t === "or" || t === "&") return true;
  return /^and\s+(?:the\s+)?[a-z][\w\s]*$/i.test(t);
}

/** Whole-sentence filters the model must not put in text_search. */
export function textSearchIsFilterSentence(raw: string): boolean {
  const t = raw.trim().toLowerCase();
  if (!t) return false;
  return (
    /\bwhere\s+.+\s+is\s+/i.test(t) ||
    /\bwith\s+.+\s+(?:is|are)\s+/i.test(t) ||
    /\b(?:that\s+)?have\s+.+\s+as\s+(?:an?\s+)?\w/i.test(t) ||
    /\bwith\s+.+\s+as\s+(?:an?\s+)?\w/i.test(t) ||
    /\b(?:projects?|deals?|contacts?|companies?)\s+where\b/i.test(t) ||
    /\b(?:that\s+)?(?:start|starts|starting)\s+(?:next|this|last)\s+week\b/i.test(t) ||
    /\b(?:in the past|before today|in the future|after today)\b/i.test(t) ||
    /\b(?:close|start|end)\s+date\b/i.test(t) ||
    (t.split(/\s+/).length >= 6 && /\bwhere\b/.test(t))
  );
}

export type HasRelatedSearchIntent = {
  parentObjectName: string;
  hasRelated: HasRelatedFilter;
};

function normalizeObjectHint(hint: string): string {
  return hint.trim().replace(/^the\s+/i, "").trim();
}

/**
 * "accounts that have contacts", "companies without deals" → parent object + child EXISTS filter.
 */
export function parseHasRelatedSearchIntent(
  message: string,
  schemas: CustomObjectSchemaListItem[],
): HasRelatedSearchIntent | null {
  const text = stripListCommandPrefix(message);
  if (!text) {
    return null;
  }

  const patterns: Array<{
    re: RegExp;
    exists: boolean;
  }> = [
    {
      re: /^(.+?)\s+that\s+(?:have|include|contain)(?:\s+any|\s+at\s+least\s+one)?\s+(.+)$/i,
      exists: true,
    },
    {
      re: /^(.+?)\s+(?:that\s+)?(?:don'?t|do\s+not)\s+have(?:\s+any|\s+at\s+least\s+one)?\s+(.+)$/i,
      exists: false,
    },
    {
      re: /^(.+?)\s+without(?:\s+any|\s+at\s+least\s+one)?\s+(.+)$/i,
      exists: false,
    },
    {
      re: /^(.+?)\s+with\s+no\s+(.+)$/i,
      exists: false,
    },
  ];

  for (const { re, exists } of patterns) {
    const match = text.match(re);
    if (!match?.[1] || !match[2]) {
      continue;
    }

    const parentHint = stripIncidentalListModifiers(normalizeObjectHint(match[1]));
    const childHint = stripIncidentalListModifiers(normalizeObjectHint(match[2]));
    if (!parentHint || !childHint) {
      continue;
    }

    const parentResolved = resolveObjectSchema(schemas, parentHint);
    const childResolved = resolveObjectSchema(schemas, childHint);
    if ("error" in parentResolved || "error" in childResolved) {
      continue;
    }

    if (parentResolved.schema.id === childResolved.schema.id) {
      continue;
    }

    const hasRelated = buildHasRelatedFilter(
      parentResolved.schema,
      childResolved.schema,
      schemas,
      exists,
    );
    if (!hasRelated) {
      continue;
    }

    return {
      parentObjectName: parentResolved.schema.name,
      hasRelated,
    };
  }

  return null;
}
