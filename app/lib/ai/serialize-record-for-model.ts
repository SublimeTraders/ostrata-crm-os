import { lookupDisplayKey } from "@/lib/operations/record-display";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import type { PilotRecordListItem } from "@/lib/workspace/pilot-records";
import {
  isAiFieldType,
  isAiLongTextFieldType,
  isAiScoreFieldType,
  parseAiLongTextValue,
  parseAiScoreValue,
} from "@/lib/workspace/ai-field";

const SEARCH_HIT_CAP = 5;
const SEARCH_VALUE_CHARS = 240;

function asStrings(record: PilotRecordListItem): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(record.customData)) {
    if (value === undefined || value === null) continue;
    out[key] = String(value);
  }
  return out;
}

function isInternalKey(apiName: string): boolean {
  return (
    apiName.endsWith("__display") ||
    apiName.endsWith("__schema_id") ||
    apiName.endsWith("__status") ||
    apiName.endsWith("__generated_at") ||
    apiName.endsWith("__error") ||
    apiName.endsWith("__summary") ||
    apiName.endsWith("__next_action")
  );
}

export type ModelRecordPayload = {
  id: string;
  name: string;
  object_name: string;
  object_api_name: string;
  created_at: string | null;
  updated_at: string | null;
  fields: Record<string, string>;
  ai_insights?: {
    summary: string;
    next_action: string;
    score: number | null;
    generated_at: string | null;
  };
};

export function serializeRecordForModel(
  schema: CustomObjectSchemaListItem,
  record: PilotRecordListItem,
  options?: { includeAi?: boolean },
): ModelRecordPayload {
  const values = asStrings(record);
  const fields: Record<string, string> = {};
  let aiSummary = "";
  let aiNext = "";
  let aiScore: number | null = null;
  let aiGenerated: string | null = null;

  for (const field of schema.fields) {
    if (field.hiddenFromLayout) continue;
    if (isInternalKey(field.apiName)) continue;

    if (isAiLongTextFieldType(field.type)) {
      if (!options?.includeAi) continue;
      const parsed = parseAiLongTextValue(field.apiName, values);
      if (parsed.summary) aiSummary = parsed.summary;
      if (parsed.nextAction) aiNext = parsed.nextAction;
      if (parsed.generatedAt) aiGenerated = parsed.generatedAt;
      continue;
    }
    if (isAiScoreFieldType(field.type)) {
      if (!options?.includeAi) continue;
      const parsed = parseAiScoreValue(field.apiName, values);
      aiScore = parsed.score;
      if (parsed.generatedAt) aiGenerated = parsed.generatedAt;
      continue;
    }
    if (isAiFieldType(field.type)) continue;

    let value = values[field.apiName];
    if (field.type === "lookup") {
      value = values[lookupDisplayKey(field.apiName)] ?? value;
    }
    const trimmed = value?.trim();
    if (!trimmed) continue;
    fields[field.apiName] = trimmed;
  }

  const payload: ModelRecordPayload = {
    id: record.id,
    name: record.name,
    object_name: schema.name,
    object_api_name: schema.apiName,
    created_at: record.createdAt,
    updated_at: record.updatedAt,
    fields,
  };

  if (options?.includeAi && (aiSummary || aiNext || aiScore != null)) {
    payload.ai_insights = {
      summary: aiSummary,
      next_action: aiNext,
      score: aiScore,
      generated_at: aiGenerated,
    };
  }

  return payload;
}

export function compactSearchHitsForModel(
  records: Array<{
    id: string;
    name: string;
    schemaId: string;
    schemaName: string;
    customData: Record<string, unknown>;
  }>,
  schemas: CustomObjectSchemaListItem[],
): ModelRecordPayload[] {
  const byId = new Map(schemas.map((schema) => [schema.id, schema]));
  const hits: ModelRecordPayload[] = [];
  for (const row of records.slice(0, SEARCH_HIT_CAP)) {
    const schema = byId.get(row.schemaId);
    if (!schema) continue;
    const payload = serializeRecordForModel(
      schema,
      {
        id: row.id,
        name: row.name,
        customData: row.customData,
        createdAt: null,
        updatedAt: null,
        createdBy: null,
        updatedBy: null,
      },
      { includeAi: false },
    );
    for (const [key, value] of Object.entries(payload.fields)) {
      if (value.length > SEARCH_VALUE_CHARS) {
        payload.fields[key] = `${value.slice(0, SEARCH_VALUE_CHARS)}…`;
      }
    }
    hits.push(payload);
  }
  return hits;
}

export function formatAiInsightsMarkdown(
  payload: ModelRecordPayload,
  locale: "en" | "fr" = "en",
): string {
  const insights = payload.ai_insights;
  if (!insights) return "";
  const fr = locale === "fr";
  const lines = [
    fr
      ? "**Insights IA (générés par Ostrata) :**"
      : "**AI insights (Ostrata-generated):**",
  ];
  if (insights.summary) lines.push(insights.summary);
  if (insights.next_action) {
    lines.push(
      fr
        ? `**Prochaine action :** ${insights.next_action}`
        : `**Next action:** ${insights.next_action}`,
    );
  }
  if (insights.score != null) {
    const when = insights.generated_at
      ? fr
        ? ` (généré ${insights.generated_at.slice(0, 16).replace("T", " ")})`
        : ` (generated ${insights.generated_at.slice(0, 16).replace("T", " ")})`
      : "";
    lines.push(
      fr
        ? `**Score IA :** ${insights.score}/100${when}`
        : `**AI score:** ${insights.score}/100${when}`,
    );
  }
  return lines.join("\n");
}
