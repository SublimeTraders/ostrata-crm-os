import { getMissingRequiredFields } from "@/lib/operations/field-values";
import type { RecordAiContext } from "@/lib/ai/build-record-ai-context";
import { clampAiScore } from "@/lib/workspace/ai-field";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import type { PilotRecordListItem } from "@/lib/workspace/pilot-records";
import { isAiFieldType } from "@/lib/workspace/ai-field";

function daysBetween(fromIso: string, toDate = new Date()): number | null {
  const from = Date.parse(fromIso);
  if (!Number.isFinite(from)) return null;
  return Math.max(0, Math.floor((toDate.getTime() - from) / (1000 * 60 * 60 * 24)));
}

function completenessScore(
  schema: CustomObjectSchemaListItem,
  values: Record<string, string>,
): number {
  const scorable = schema.fields.filter(
    (field) => !isAiFieldType(field.type) && field.type !== "auto_number",
  );
  if (scorable.length === 0) return 50;

  const filled = scorable.filter((field) => {
    const value = values[field.apiName]?.trim();
    return Boolean(value);
  }).length;

  const requiredMissing = getMissingRequiredFields(schema, values).length;
  const fillRatio = filled / scorable.length;
  let score = fillRatio * 70;
  score -= requiredMissing * 15;
  return Math.max(0, Math.min(70, score));
}

function recencyScore(updatedAt: string | null): number {
  if (!updatedAt) return 0;
  const days = daysBetween(updatedAt);
  if (days == null) return 5;
  if (days <= 7) return 15;
  if (days <= 30) return 10;
  if (days <= 90) return 5;
  return 0;
}

function relatedActivityScore(relatedCount: number): number {
  if (relatedCount >= 5) return 10;
  if (relatedCount >= 2) return 7;
  if (relatedCount >= 1) return 4;
  return 0;
}

function integrationBonus(context: RecordAiContext): number {
  let bonus = 0;
  if (context.hasDriveSignal) bonus += 3;
  if (context.hasGmailSignal) bonus += 3;
  if (context.registryPrompt.trim()) bonus += 2;
  if (context.attachmentCount >= 3) bonus += 5;
  else if (context.attachmentCount >= 1) bonus += 3;
  return bonus;
}

function stagnationPenalty(
  schema: CustomObjectSchemaListItem,
  record: PilotRecordListItem,
): number {
  const values: Record<string, string> = {};
  for (const [key, value] of Object.entries(record.customData)) {
    if (value != null) values[key] = String(value);
  }

  const stageField = schema.fields.find(
    (field) => field.apiName === "stage" || field.apiName === "lifecycle_stage",
  );
  if (!stageField) return 0;

  const stageValue = values[stageField.apiName]?.trim();
  if (!stageValue) return 0;

  const updatedDays = record.updatedAt ? daysBetween(record.updatedAt) : null;
  if (updatedDays == null) return 0;
  if (updatedDays >= 60) return 12;
  if (updatedDays >= 30) return 8;
  if (updatedDays >= 14) return 4;
  return 0;
}

export function computeDeterministicAiScore(input: {
  schema: CustomObjectSchemaListItem;
  record: PilotRecordListItem;
  context: RecordAiContext;
}): number {
  const values: Record<string, string> = {};
  for (const [key, value] of Object.entries(input.record.customData)) {
    if (value != null) values[key] = String(value);
  }

  const raw =
    completenessScore(input.schema, values) +
    recencyScore(input.record.updatedAt) +
    relatedActivityScore(input.context.relatedRecordCount) +
    integrationBonus(input.context) -
    stagnationPenalty(input.schema, input.record);

  return clampAiScore(raw);
}
