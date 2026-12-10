import { findSchemaField } from "@/lib/operations/pilot-record-filters";
import { isRecordQuestionNotSearch } from "@/lib/operations/pilot-query-intent";
import { lookupDisplayKey } from "@/lib/operations/record-display";
import { resolveObjectSchema } from "@/lib/operations/resolve-object-schema";
import type {
  PilotChatThread,
  PilotRecordCreatedMeta,
  PilotRecordListEntry,
  PilotRecordListField,
  PilotRecordListMeta,
} from "@/lib/operations/types";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import type { SchemaFieldDefinition } from "@/lib/workspace/schema-definition";

export type ThreadRecordContext = {
  objectName: string;
  schema: CustomObjectSchemaListItem;
  fields: PilotRecordListField[];
  records: PilotRecordListEntry[];
};

function isListThemFollowUp(message: string): boolean {
  const t = message.trim().toLowerCase();
  return (
    /^(?:please\s+)?(?:(?:list|show)(?:\s+me)?|display|see)\s+(?:them|those|these|it)(?:\s+all)?\s*[?.!]*$/i.test(
      t,
    ) ||
    /^(?:list|show)\s+(?:all\s+)?(?:of\s+)?(?:them|those|these)\s*[?.!]*$/i.test(t)
  );
}

/** User is asking about a field on record(s) already shown — answer in text, no search. */
export function isRecordFieldQuestion(message: string): boolean {
  const t = message.trim();
  if (!t || t.length > 200) return false;
  if (isListThemFollowUp(t)) return false;
  if (isRecordQuestionNotSearch(t)) return true;

  if (
    /\b(?:list|show|find|search)\s+(?:me\s+)?(?:all\s+)?(?:the\s+)?/i.test(t) &&
    /\b(?:projects?|deals?|contacts?|companies?|records?)\b/i.test(t)
  ) {
    return false;
  }

  if (/\b(?:where|that\s+have|with)\s+.+\s+(?:is|are|as)\b/i.test(t)) {
    return false;
  }

  const isQuestion =
    t.includes("?") ||
    /^(?:when|what|who|how|which|where|does|do|is|are|can|could)\b/i.test(t);
  const refsContext =
    /\b(?:it|this|that|the\s+(?:one|record|project|deal|contact|company))\b/i.test(
      t,
    ) ||
    /\b\w+'s\s+(?:project|deal|record)\b/i.test(t) ||
    /\b(?:start|end|assignee|amount|stage|status|name|date)\b/i.test(t);

  return isQuestion && refsContext;
}

function schemaForRecord(
  schemas: CustomObjectSchemaListItem[],
  record: PilotRecordListEntry,
): CustomObjectSchemaListItem | null {
  const byId = schemas.find((s) => s.id === record.schemaId);
  if (byId) return byId;

  const resolved = resolveObjectSchema(schemas, record.schemaName);
  if ("error" in resolved) return null;
  return resolved.schema;
}

function fieldsForRecord(
  meta: PilotRecordListMeta,
  record: PilotRecordListEntry,
  schema: CustomObjectSchemaListItem,
): PilotRecordListField[] {
  if (meta.multiSchema && meta.fieldsBySchemaId?.[record.schemaId]) {
    return meta.fieldsBySchemaId[record.schemaId]!;
  }
  if (meta.fields.length > 0) {
    return meta.fields;
  }
  return schema.fields.map((field) => ({
    apiName: field.apiName,
    name: field.name,
    type: field.type,
    required: field.required,
    selectOptions: field.selectOptions,
    currencyCode: field.currencyCode,
    currencyDecimals: field.currencyDecimals,
    lookup: field.lookup,
    createdBy: field.createdBy,
  }));
}

function threadContextFromRecordCreated(
  meta: PilotRecordCreatedMeta,
  schemas: CustomObjectSchemaListItem[],
): ThreadRecordContext | null {
  if (!meta || meta.type !== "record_created" || meta.records.length === 0) {
    return null;
  }

  const schema = schemas.find((item) => item.id === meta.schemaId);
  if (!schema) {
    return null;
  }

  const records: PilotRecordListEntry[] = meta.records.map((card) => ({
    ...card,
    schemaId: meta.schemaId,
    schemaName: meta.schemaName,
  }));

  return {
    objectName: meta.schemaName,
    schema,
    fields: meta.fields,
    records,
  };
}

/** Last assistant list or create card (for pronoun / field follow-ups). */
export function resolveThreadRecordContext(
  thread: Pick<PilotChatThread, "messages">,
  schemas: CustomObjectSchemaListItem[],
): ThreadRecordContext | null {
  for (let i = thread.messages.length - 1; i >= 0; i--) {
    const message = thread.messages[i];
    if (message?.role !== "assistant") continue;

    if (message.meta?.type === "record_created") {
      const ctx = threadContextFromRecordCreated(message.meta, schemas);
      if (ctx) {
        return ctx;
      }
      continue;
    }

    if (message.meta?.type !== "record_list") continue;

    const meta = message.meta;
    if (!meta.records.length) continue;

    const primary = meta.records[0]!;
    const schema =
      (!meta.multiSchema && meta.schemaId
        ? schemas.find((s) => s.id === meta.schemaId)
        : null) ?? schemaForRecord(schemas, primary);

    if (!schema) continue;

    return {
      objectName: meta.multiSchema ? primary.schemaName : meta.schemaName,
      schema,
      fields: fieldsForRecord(meta, primary, schema),
      records: meta.records,
    };
  }

  return null;
}

const PRONOUN_RE = /\b(him|her|them|he|she|that person|this person)\b/i;

/** Resolve him/her to the contact from the last thread record when unambiguous. */
export function resolveThreadContactNameForPronoun(
  userText: string,
  thread: Pick<PilotChatThread, "messages">,
  schemas: CustomObjectSchemaListItem[],
): string | null {
  if (!PRONOUN_RE.test(userText)) {
    return null;
  }

  const ctx = resolveThreadRecordContext(thread, schemas);
  if (!ctx || ctx.schema.name !== "Contacts" || ctx.records.length !== 1) {
    return null;
  }

  return ctx.records[0]!.name.trim() || null;
}

export function extractFieldHintFromQuestion(message: string): string | null {
  const t = message.trim();

  if (/\bhow\s+much\b/i.test(t)) {
    return "amount";
  }

  if (/\b(?:start|starting)\b/i.test(t)) {
    return "start";
  }
  if (/\b(?:end|ending|due)\b/i.test(t)) {
    return "end";
  }
  if (/\bassignee\b/i.test(t)) {
    return "assignee";
  }

  const patterns: RegExp[] = [
    /\bwhen\s+(?:does|did|will|is)\s+(?:it|this|that)\s+(\w+)\??$/i,
    /\bwhen\s+(?:does|did|will|is)\s+(?:the\s+)?([\w\s]+?)\s+(?:for\s+)?(?:it|this|that)\??$/i,
    /\bwhen\s+(?:does|did|will)\s+.+\s+(\w+)\??$/i,
    /\bwhat\s+(?:is|was|'s)\s+(?:the|its)\s+(.+?)\??$/i,
    /\bwho\s+(?:is|was|'s)\s+(?:the|its)\s+(.+?)\??$/i,
    /\bwhich\s+(.+?)\s+(?:does|do|is)\s+(?:it|this|that)\??$/i,
    /\b(?:what'?s|whats)\s+(?:the\s+)?(.+?)\??$/i,
  ];

  for (const re of patterns) {
    const match = t.match(re);
    const hint = match?.[1]?.trim().replace(/\?$/, "");
    if (hint && hint.length >= 2 && hint.length <= 40) {
      return hint;
    }
  }

  return null;
}

function inferFieldFromQuestion(
  schema: CustomObjectSchemaListItem,
  message: string,
): SchemaFieldDefinition | undefined {
  const hint = extractFieldHintFromQuestion(message);
  if (hint) {
    const field = findSchemaField(schema, hint);
    if (field) return field;
  }

  const t = message.toLowerCase();
  if (/\b(?:start|starting)\b/.test(t)) {
    return (
      findSchemaField(schema, "start_date") ??
      findSchemaField(schema, "start") ??
      schema.fields.find((f) => f.type === "date" || f.apiName.includes("start"))
    );
  }
  if (/\bassignee\b/.test(t)) {
    return findSchemaField(schema, "assignee");
  }
  if (/\b(?:amount|price|value)\b/.test(t)) {
    return findSchemaField(schema, "amount");
  }

  return undefined;
}

function displayValueForField(
  record: PilotRecordListEntry,
  field: SchemaFieldDefinition,
): string {
  if (field.type === "lookup") {
    const display = record.customData[lookupDisplayKey(field.apiName)]?.trim();
    if (display) return display;
  }
  const raw = record.customData[field.apiName]?.trim();
  return raw ?? "";
}

function formatFieldAnswer(
  record: PilotRecordListEntry,
  field: SchemaFieldDefinition,
  value: string,
): string {
  const label = field.name;
  const name = record.name?.trim() || "This record";

  if (!value) {
    return `**${name}** doesn't have **${label}** set.`;
  }

  if (
    (field.type === "date" || field.type === "datetime") &&
    /\bstart/i.test(`${field.apiName} ${field.name}`)
  ) {
    return `**${name}** starts on **${value}** (${label}).`;
  }

  return `**${name}** — **${label}**: **${value}**.`;
}

function pickRecordForQuestion(
  message: string,
  ctx: ThreadRecordContext,
): PilotRecordListEntry {
  if (ctx.records.length === 1) {
    return ctx.records[0]!;
  }

  const nameMatch = message.match(/\b(\w+)'s\s+(?:project|deal|record)\b/i);
  const needle = nameMatch?.[1]?.trim().toLowerCase();
  if (needle) {
    const hit = ctx.records.find((record) => {
      const hay = [
        record.name,
        record.metaLine,
        ...Object.values(record.customData),
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(needle);
    });
    if (hit) return hit;
  }

  return ctx.records[0]!;
}

/**
 * Answer a short question about the record(s) from the previous list turn.
 * Returns null when there is no thread context or the message isn't a field question.
 */
export function answerRecordDetailQuestion(
  message: string,
  ctx: ThreadRecordContext,
): string | null {
  if (!isRecordFieldQuestion(message)) {
    return null;
  }

  const field = inferFieldFromQuestion(ctx.schema, message);
  if (!field) {
    return null;
  }

  if (ctx.records.length > 1) {
    const focus = pickRecordForQuestion(message, ctx);
    const value = displayValueForField(focus, field);
    if (ctx.records.length <= 3) {
      const lines = ctx.records.map((record) => {
        const v = displayValueForField(record, field);
        return v
          ? `- **${record.name}**: ${field.name} **${v}**`
          : `- **${record.name}**: ${field.name} not set`;
      });
      return lines.join("\n");
    }
    return formatFieldAnswer(focus, field, value);
  }

  const record = ctx.records[0]!;
  const value = displayValueForField(record, field);
  return formatFieldAnswer(record, field, value);
}

export function formatRecordListContextForModel(
  meta: PilotRecordListMeta,
  schemas: CustomObjectSchemaListItem[],
): string {
  const lines: string[] = [];
  const cap = Math.min(meta.records.length, 5);

  for (let i = 0; i < cap; i++) {
    const record = meta.records[i]!;
    const schema =
      schemas.find((s) => s.id === record.schemaId) ??
      (() => {
        const r = resolveObjectSchema(schemas, record.schemaName);
        return "error" in r ? null : r.schema;
      })();
    if (!schema) continue;

    const fields = fieldsForRecord(meta, record, schema);
    const parts: string[] = [];
    for (const field of fields) {
      const def = schema.fields.find((f) => f.apiName === field.apiName);
      if (!def) continue;
      const value = displayValueForField(record, def);
      if (value) parts.push(`${field.name}=${value}`);
    }
    const prefix = meta.multiSchema ? `[${record.schemaName}] ` : "";
    lines.push(`${i + 1}. ${prefix}**${record.name}** (id=${record.id}): ${parts.join(", ")}`);
  }

  if (lines.length === 0) return "";
  const more =
    meta.records.length > cap ? ` (+${meta.records.length - cap} more)` : "";
  return `[Records shown to user${more}]\n${lines.join("\n")}`;
}
