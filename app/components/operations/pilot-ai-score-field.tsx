"use client";

import { useTranslations } from "next-intl";

import { PilotAiFieldInfoHint } from "@/components/operations/pilot-ai-field-info-hint";
import { PilotAiFieldRegenerateButton } from "@/components/operations/pilot-ai-field-regenerate-button";
import {
  aiFieldGeneratedAtKey,
  aiFieldStatusKey,
  clampAiScore,
  parseAiScoreValue,
} from "@/lib/workspace/ai-field";
import { formatRequiredFieldLabel } from "@/lib/operations/field-values";
import type { PilotRecordListField } from "@/lib/operations/types";
import { cn } from "@/lib/utils";

type Props = {
  field: PilotRecordListField;
  values: Record<string, string>;
  canRegenerate: boolean;
  aiConfigured?: boolean;
  onRegenerate: () => void;
  isRegenerating?: boolean;
};

function scoreFillClass(score: number): string {
  if (score < 35) return "pilot-ai-score-bar-fill--low";
  if (score < 70) return "pilot-ai-score-bar-fill--mid";
  return "pilot-ai-score-bar-fill--high";
}

export function PilotAiScoreField({
  field,
  values,
  canRegenerate,
  aiConfigured = true,
  onRegenerate,
  isRegenerating = false,
}: Props) {
  const t = useTranslations("operations.aiField");
  const parsed = parseAiScoreValue(field.apiName, values);
  const status = values[aiFieldStatusKey(field.apiName)] ?? parsed.status;
  const generating = status === "generating" || isRegenerating;
  const score = parsed.score ?? 0;
  const width = `${clampAiScore(score)}%`;

  return (
    <div className="pilot-record-field-row pilot-record-field-row--ai pilot-record-field-row--readonly">
      <div className="pilot-ai-field-label-with-hint">
        <span className="pilot-record-field-label">
          {formatRequiredFieldLabel(field.name, field.required)}
        </span>
        <PilotAiFieldInfoHint kind="score" />
      </div>

      <div className="pilot-record-field-value-wrap pilot-ai-score-value">
        <div className="pilot-ai-field-body">
          {generating ? (
            <p className="pilot-ai-field-status">{t("generating")}</p>
          ) : status === "error" ? (
            <p className="pilot-ai-field-error">{parsed.error || t("generationFailed")}</p>
          ) : (
            <div
              className="pilot-ai-score-bar"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={parsed.score ?? 0}
              aria-label={field.name}
            >
              <div
                className={cn("pilot-ai-score-bar-fill", scoreFillClass(score))}
                style={{ width }}
              />
              <span className="pilot-ai-score-bar-label">
                {parsed.score != null ? parsed.score : "—"}
              </span>
            </div>
          )}
          {parsed.generatedAt && !generating ? (
            <p className="pilot-ai-field-generated-at">
              {t("generatedAt", {
                value: new Date(parsed.generatedAt).toLocaleString(),
              })}
            </p>
          ) : null}
        </div>
        {canRegenerate ? (
          <PilotAiFieldRegenerateButton
            generating={generating}
            aiConfigured={aiConfigured}
            onRegenerate={onRegenerate}
          />
        ) : null}
      </div>
    </div>
  );
}

export function pilotAiScoreValueKeys(apiName: string): string[] {
  return [apiName, aiFieldStatusKey(apiName), aiFieldGeneratedAtKey(apiName)];
}
