import type { AppLocale } from "@/i18n/config";
import { extractObjectHintFromCommandArgs } from "@/lib/operations/extract-object-hint";
import {
  FR_OBJECT_HINT_SYNONYMS,
  normalizeObjectHintToken,
  tokenizeObjectHintText,
} from "@/lib/operations/object-hint-locale";
import {
  parseMultipleObjectsFromMessage,
  resolveSchemasFromObjectNames,
} from "@/lib/operations/pilot-query-intent";
import { resolveObjectSchema } from "@/lib/operations/resolve-object-schema";
import { pilotLiveViewSchemaUnresolved } from "@/lib/ai/pilot-ui-messages";
import type { CreateLiveViewInput } from "@/lib/live-views/schemas";
import type { LiveViewContext } from "@/lib/live-views/types";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";

function schemasFromSynonymsInText(
  message: string,
  schemas: CustomObjectSchemaListItem[],
): CustomObjectSchemaListItem[] {
  const tokens = new Set(tokenizeObjectHintText(message));
  const matched: CustomObjectSchemaListItem[] = [];
  const seen = new Set<string>();

  for (const [synonym, apiSlug] of Object.entries(FR_OBJECT_HINT_SYNONYMS)) {
    const normalizedSynonym = normalizeObjectHintToken(synonym);
    if (!normalizedSynonym || !tokens.has(normalizedSynonym)) {
      continue;
    }
    const schema = schemas.find(
      (item) => normalizeObjectHintToken(item.apiName) === normalizeObjectHintToken(apiSlug),
    );
    if (schema && !seen.has(schema.id)) {
      seen.add(schema.id);
      matched.push(schema);
    }
  }

  return matched;
}

function schemasMentionedInText(
  message: string,
  schemas: CustomObjectSchemaListItem[],
): CustomObjectSchemaListItem[] {
  const msg = message.toLowerCase();
  const fromSynonyms = schemasFromSynonymsInText(message, schemas);
  if (fromSynonyms.length === 1) {
    return fromSynonyms;
  }

  return schemas.filter((schema) => {
    const name = schema.name.toLowerCase();
    const api = schema.apiName.replace(/_/g, " ").toLowerCase();
    const singular = api.endsWith("s") && api.length > 3 ? api.slice(0, -1) : api;
    return (
      msg.includes(name) ||
      (api.length >= 3 && msg.includes(api)) ||
      (singular.length >= 3 && msg.includes(singular))
    );
  });
}

function resolveSchemasFromPrompt(
  schemas: CustomObjectSchemaListItem[],
  userMessage: string,
): CustomObjectSchemaListItem[] {
  const fromNames = resolveSchemasFromObjectNames(schemas, [userMessage.trim()]);
  if (fromNames.length > 0) {
    return fromNames;
  }

  const multi = parseMultipleObjectsFromMessage(userMessage, schemas);
  if (multi && multi.schemas.length > 0) {
    return multi.schemas;
  }

  return schemasMentionedInText(userMessage, schemas);
}

/** UUID schema ids referenced in generated view HTML. */
export function inferSchemaIdsFromHtml(html: string): string[] {
  const ids = new Set<string>();
  const patterns = [
    /data-schema-id=["']([0-9a-f-]{36})["']/gi,
    /schemaId\s*:\s*["']([0-9a-f-]{36})["']/gi,
    /schema_id\s*:\s*["']([0-9a-f-]{36})["']/gi,
    /schema-id=["']([0-9a-f-]{36})["']/gi,
  ];

  for (const pattern of patterns) {
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(html)) !== null) {
      ids.add(match[1].toLowerCase());
    }
  }

  return [...ids];
}

/** Object api names referenced in HTML attributes. */
export function inferSchemaApisFromHtml(html: string): string[] {
  const apis = new Set<string>();
  const patterns = [/data-schema=["']([a-z0-9_]+)["']/gi, /data-object=["']([a-z0-9_]+)["']/gi];

  for (const pattern of patterns) {
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(html)) !== null) {
      apis.add(match[1].toLowerCase());
    }
  }

  return [...apis];
}

export function resolveSchemasForLiveView(
  schemas: CustomObjectSchemaListItem[],
  input: CreateLiveViewInput,
  userMessage: string,
  locale: AppLocale = "en",
): CustomObjectSchemaListItem[] | { error: string } {
  const fromNames = resolveSchemasFromObjectNames(schemas, [
    ...(input.object_names ?? []),
    ...(input.object_name?.trim() ? [input.object_name.trim()] : []),
  ]);
  if (fromNames.length > 0) {
    return fromNames;
  }

  const { objectHint } = extractObjectHintFromCommandArgs(userMessage, schemas);
  if (objectHint) {
    const resolved = resolveObjectSchema(schemas, objectHint, locale);
    if (!("error" in resolved)) {
      return [resolved.schema];
    }
  }

  const multi = parseMultipleObjectsFromMessage(userMessage, schemas);
  if (multi && multi.schemas.length > 0) {
    return multi.schemas;
  }

  const mentioned = schemasMentionedInText(userMessage, schemas);
  if (mentioned.length === 1) {
    return mentioned;
  }
  if (mentioned.length > 1) {
    return mentioned;
  }

  if (schemas.length === 1) {
    return schemas;
  }

  return {
    error: pilotLiveViewSchemaUnresolved(
      locale,
      schemas.map((schema) => schema.name),
    ),
  };
}

/** Union of objects the view should load — context, prompts, change request, and HTML. */
export function resolveLiveViewSchemaScope(
  allSchemas: CustomObjectSchemaListItem[],
  input: {
    contextSchemaIds?: string[];
    originalPrompt: string;
    changeRequest?: string;
    storedHtml?: string;
  },
): CustomObjectSchemaListItem[] {
  const seen = new Set<string>();
  const scoped: CustomObjectSchemaListItem[] = [];

  const add = (schema: CustomObjectSchemaListItem | undefined) => {
    if (!schema || seen.has(schema.id)) return;
    seen.add(schema.id);
    scoped.push(schema);
  };

  for (const id of input.contextSchemaIds ?? []) {
    add(allSchemas.find((schema) => schema.id === id));
  }

  for (const schema of resolveSchemasFromPrompt(allSchemas, input.originalPrompt)) {
    add(schema);
  }

  if (input.changeRequest?.trim()) {
    for (const schema of resolveSchemasFromPrompt(allSchemas, input.changeRequest)) {
      add(schema);
    }
  }

  if (input.storedHtml) {
    for (const id of inferSchemaIdsFromHtml(input.storedHtml)) {
      add(allSchemas.find((schema) => schema.id.toLowerCase() === id));
    }
    for (const api of inferSchemaApisFromHtml(input.storedHtml)) {
      add(
        allSchemas.find(
          (schema) =>
            schema.apiName.toLowerCase() === api ||
            schema.name.toLowerCase().replace(/\s+/g, "_") === api,
        ),
      );
    }
    const htmlText = input.storedHtml
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .toLowerCase();
    for (const schema of schemasMentionedInText(htmlText, allSchemas)) {
      add(schema);
    }
  }

  if (scoped.length > 0) {
    return scoped;
  }

  const fromOriginal = resolveSchemasForLiveView(
    allSchemas,
    { prompt: input.originalPrompt },
    input.originalPrompt,
  );
  if (!("error" in fromOriginal)) {
    return fromOriginal;
  }

  return allSchemas;
}

export function buildLiveViewContextFromSchemas(
  schemas: CustomObjectSchemaListItem[],
  previous?: LiveViewContext,
  seedRecordCount?: number,
): LiveViewContext {
  return {
    schemaIds: schemas.map((schema) => schema.id),
    schemaNames: schemas.map((schema) => schema.name),
    modelId: previous?.modelId,
    complexityTier: previous?.complexityTier,
    seedRecordCount: seedRecordCount ?? previous?.seedRecordCount,
  };
}
