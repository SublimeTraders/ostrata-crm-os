import { isEventScheduleIntent } from "@/lib/ai/pilot-event-schedule-intent";
import { isGoogleCalendarScheduleMutationIntent } from "@/lib/integrations/google/pilot/server";
import { formatObjectSingular } from "@/lib/operations/format-object-label";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";

function schemaTokens(schema: CustomObjectSchemaListItem): string[] {
  const name = schema.name.toLowerCase();
  const singular = formatObjectSingular(schema.name).toLowerCase();
  const api = schema.apiName.replace(/_/g, " ").toLowerCase();
  return [...new Set([name, singular, api])].filter((token) => token.length >= 2);
}

/** Object types explicitly named in the message (works for custom objects). */
export function listSchemaMentions(
  text: string,
  schemas: CustomObjectSchemaListItem[],
): CustomObjectSchemaListItem[] {
  const lower = text.toLowerCase();
  return schemas.filter((schema) =>
    schemaTokens(schema).some((token) => {
      if (token.length < 3) {
        return lower.split(/\s+/).includes(token);
      }
      return lower.includes(token);
    }),
  );
}

function normalizeUpdateIntentText(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
}

/**
 * NL lookup / Q&A about an existing relation — not a mutate ("associate X to Y").
 * Keeps words like "associé" / "associated" from stealing the agent path.
 */
export function isRecordLookupQuestionIntent(text: string): boolean {
  const normalized = normalizeUpdateIntentText(text);
  if (!normalized.trim()) return false;

  // Descriptive "is associated with" / "est associé à" — read the link, don't write it.
  if (
    /\b(est|sont|etait|etaient|is|are|was|were)\s+(associe\w*|associated|lie\w*|linked|connecte\w*|connected)\b/.test(
      normalized,
    )
  ) {
    return true;
  }

  const hasAssociateFamily =
    /\b(associate|associated|associer|associe\w*|link|linked|lier|lie\w*|connect|connected|connecte\w*)\b/.test(
      normalized,
    );
  if (!hasAssociateFamily) return false;

  if (/\?/.test(normalized)) return true;

  if (
    /\b(quelle?s?|lequel|laquelle|lesquel(?:le)?s?|qui|quoi|which|who|what|where)\b/.test(
      normalized,
    )
  ) {
    return true;
  }

  return false;
}

/** @deprecated Prefer isRecordLookupQuestionIntent */
export const isRecordRelationLookupQuestion = isRecordLookupQuestionIntent;

export function isRecordUpdateIntent(text: string): boolean {
  const normalized = normalizeUpdateIntentText(text);
  if (isGoogleCalendarScheduleMutationIntent(text) || isEventScheduleIntent(text)) {
    return false;
  }
  if (
    /\b(create|add|new|insert|creer|cree|ajouter|ajoute|nouveau|nouvelle)\b/.test(
      normalized,
    ) &&
    !/\b(update|mets?\s+a\s+jour|mettre\s+a\s+jour)\b/.test(normalized)
  ) {
    return false;
  }
  // Questions / relation lookups ("X est associé à quelle société?") must not
  // be treated as associate/update writes — the agent + tools own those.
  if (isRecordLookupQuestionIntent(text)) {
    return false;
  }
  return (
    /\b(associate|link|assign|connect|associer|associe|lier|lie|assigner|assigne)\b/.test(
      normalized,
    ) ||
    /\b(update|edit|change|rename|set|move|reschedule|postpone|shift)\b/.test(
      normalized,
    ) ||
    /\b(mets?\s+a\s+jour|mettre\s+a\s+jour|modifier|modifie|editer|edit(er)?|changer|change(r)?|renommer|renomme|definir|definis|deplacer|deplace)\b/.test(
      normalized,
    )
  );
}
