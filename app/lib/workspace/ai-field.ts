export const AI_LONG_TEXT_FIELD_TYPE = "ai_long_text" as const;
export const AI_SCORE_FIELD_TYPE = "ai_score" as const;

export const AI_FIELD_TYPES = [AI_LONG_TEXT_FIELD_TYPE, AI_SCORE_FIELD_TYPE] as const;

export type AiFieldType = (typeof AI_FIELD_TYPES)[number];

export type AiFieldStatus = "generating" | "ready" | "error";

export type AiFieldConfig = {
  scoringPrompt?: string;
};

export type ParsedAiLongTextValue = {
  summary: string;
  nextAction: string;
  status: AiFieldStatus;
  generatedAt: string | null;
  error: string | null;
};

export type ParsedAiScoreValue = {
  score: number | null;
  status: AiFieldStatus;
  generatedAt: string | null;
  error: string | null;
};

export function isAiLongTextFieldType(type: string): boolean {
  return type === AI_LONG_TEXT_FIELD_TYPE;
}

export function isAiScoreFieldType(type: string): boolean {
  return type === AI_SCORE_FIELD_TYPE;
}

export function isAiFieldType(type: string): boolean {
  return isAiLongTextFieldType(type) || isAiScoreFieldType(type);
}

export function aiFieldSummaryKey(apiName: string): string {
  return `${apiName}__summary`;
}

export function aiFieldNextActionKey(apiName: string): string {
  return `${apiName}__next_action`;
}

export function aiFieldStatusKey(apiName: string): string {
  return `${apiName}__status`;
}

export function aiFieldGeneratedAtKey(apiName: string): string {
  return `${apiName}__generated_at`;
}

export function aiFieldErrorKey(apiName: string): string {
  return `${apiName}__error`;
}

export function aiFieldMetaKeys(apiName: string): readonly string[] {
  return [
    aiFieldStatusKey(apiName),
    aiFieldGeneratedAtKey(apiName),
    aiFieldErrorKey(apiName),
  ];
}

export function aiFieldStorageKeys(apiName: string, type: string): readonly string[] {
  if (isAiLongTextFieldType(type)) {
    return [
      aiFieldSummaryKey(apiName),
      aiFieldNextActionKey(apiName),
      ...aiFieldMetaKeys(apiName),
    ];
  }
  if (isAiScoreFieldType(type)) {
    return [apiName, ...aiFieldMetaKeys(apiName)];
  }
  return [];
}

export function parseAiFieldStatus(value: string | undefined | null): AiFieldStatus {
  if (value === "generating" || value === "ready" || value === "error") {
    return value;
  }
  return "ready";
}

export function parseAiLongTextValue(
  apiName: string,
  customData: Record<string, string>,
): ParsedAiLongTextValue {
  return {
    summary: customData[aiFieldSummaryKey(apiName)]?.trim() ?? "",
    nextAction: customData[aiFieldNextActionKey(apiName)]?.trim() ?? "",
    status: parseAiFieldStatus(customData[aiFieldStatusKey(apiName)]),
    generatedAt: customData[aiFieldGeneratedAtKey(apiName)]?.trim() || null,
    error: customData[aiFieldErrorKey(apiName)]?.trim() || null,
  };
}

export function parseAiScoreValue(
  apiName: string,
  customData: Record<string, string>,
): ParsedAiScoreValue {
  const raw = customData[apiName]?.trim() ?? "";
  const parsed = Number(raw);
  return {
    score: raw && Number.isFinite(parsed) ? clampAiScore(Math.round(parsed)) : null,
    status: parseAiFieldStatus(customData[aiFieldStatusKey(apiName)]),
    generatedAt: customData[aiFieldGeneratedAtKey(apiName)]?.trim() || null,
    error: customData[aiFieldErrorKey(apiName)]?.trim() || null,
  };
}

export function clampAiScore(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function buildAiFieldGeneratingPatch(
  apiName: string,
  type: string,
): Record<string, string> {
  const patch: Record<string, string> = {
    [aiFieldStatusKey(apiName)]: "generating",
    [aiFieldErrorKey(apiName)]: "",
  };
  if (isAiLongTextFieldType(type)) {
    patch[aiFieldSummaryKey(apiName)] = "";
    patch[aiFieldNextActionKey(apiName)] = "";
  } else if (isAiScoreFieldType(type)) {
    patch[apiName] = "";
  }
  return patch;
}

export function buildAiLongTextReadyPatch(input: {
  apiName: string;
  summary: string;
  nextAction: string;
  generatedAt?: string;
}): Record<string, string> {
  return {
    [aiFieldSummaryKey(input.apiName)]: input.summary.trim(),
    [aiFieldNextActionKey(input.apiName)]: input.nextAction.trim(),
    [aiFieldStatusKey(input.apiName)]: "ready",
    [aiFieldGeneratedAtKey(input.apiName)]: input.generatedAt ?? new Date().toISOString(),
    [aiFieldErrorKey(input.apiName)]: "",
  };
}

export function buildAiScoreReadyPatch(input: {
  apiName: string;
  score: number;
  generatedAt?: string;
}): Record<string, string> {
  return {
    [input.apiName]: String(clampAiScore(input.score)),
    [aiFieldStatusKey(input.apiName)]: "ready",
    [aiFieldGeneratedAtKey(input.apiName)]: input.generatedAt ?? new Date().toISOString(),
    [aiFieldErrorKey(input.apiName)]: "",
  };
}

export function buildAiFieldErrorPatch(
  apiName: string,
  type: string,
  error: string,
): Record<string, string> {
  const patch: Record<string, string> = {
    [aiFieldStatusKey(apiName)]: "error",
    [aiFieldErrorKey(apiName)]: error.trim(),
    [aiFieldGeneratedAtKey(apiName)]: new Date().toISOString(),
  };
  if (isAiLongTextFieldType(type)) {
    patch[aiFieldSummaryKey(apiName)] = "";
    patch[aiFieldNextActionKey(apiName)] = "";
  } else if (isAiScoreFieldType(type)) {
    patch[apiName] = "";
  }
  return patch;
}

/** Strip AI field keys from user-provided save payloads. */
export function stripAiFieldValuesFromSave(
  values: Record<string, string>,
  fields: Array<{ apiName: string; type: string }>,
): Record<string, string> {
  const next = { ...values };
  for (const field of fields) {
    if (!isAiFieldType(field.type)) {
      continue;
    }
    for (const key of aiFieldStorageKeys(field.apiName, field.type)) {
      delete next[key];
    }
  }
  return next;
}

export function schemaHasAiFields(
  fields: Array<{ type: string }>,
): boolean {
  return fields.some((field) => isAiFieldType(field.type));
}

export function listAiFields(
  fields: Array<{ apiName: string; type: string; name?: string }>,
): Array<{ apiName: string; type: string; name?: string }> {
  return fields.filter((field) => isAiFieldType(field.type));
}

export function recordHasGeneratingAiFields(
  fields: Array<{ apiName: string; type: string }>,
  customData: Record<string, string>,
): boolean {
  for (const field of listAiFields(fields)) {
    const status = customData[aiFieldStatusKey(field.apiName)];
    if (status === "generating") {
      return true;
    }
  }
  return false;
}

/** True when AI fields are missing, errored, or empty and should be generated. */
export function recordNeedsAiFieldRefresh(
  fields: Array<{ apiName: string; type: string }>,
  customData: Record<string, string>,
): boolean {
  for (const field of listAiFields(fields)) {
    const status = customData[aiFieldStatusKey(field.apiName)];
    if (status === "generating") {
      return false;
    }
    if (status === "error") {
      return true;
    }
    if (isAiLongTextFieldType(field.type)) {
      const parsed = parseAiLongTextValue(field.apiName, customData);
      if (parsed.summary.trim() && parsed.nextAction.trim()) {
        continue;
      }
      return true;
    }
    if (isAiScoreFieldType(field.type)) {
      const parsed = parseAiScoreValue(field.apiName, customData);
      if (parsed.score != null && status === "ready") {
        continue;
      }
      return true;
    }
  }
  return false;
}

export function recordMatchesAiBatchMode(
  fields: Array<{ apiName: string; type: string }>,
  customData: Record<string, string>,
  mode: "missing" | "all",
): boolean {
  if (listAiFields(fields).length === 0) {
    return false;
  }
  if (recordHasGeneratingAiFields(fields, customData)) {
    return false;
  }
  if (mode === "all") {
    return true;
  }
  return recordNeedsAiFieldRefresh(fields, customData);
}
