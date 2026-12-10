"use client";

import { useTranslations } from "next-intl";

import { PilotAiFieldInfoHint } from "@/components/operations/pilot-ai-field-info-hint";
import { PilotAiFieldRegenerateButton } from "@/components/operations/pilot-ai-field-regenerate-button";
import {
  aiFieldGeneratedAtKey,
  aiFieldNextActionKey,
  aiFieldStatusKey,
  aiFieldSummaryKey,
  parseAiLongTextValue,
} from "@/lib/workspace/ai-field";
import { formatRequiredFieldLabel } from "@/lib/operations/field-values";
import type { PilotRecordListField } from "@/lib/operations/types";

type Props = {
  field: PilotRecordListField;
  values: Record<string, string>;
  canRegenerate: boolean;
  aiConfigured?: boolean;
  onRegenerate: () => void;
  isRegenerating?: boolean;
};

export function PilotAiLongTextField({
  field,
  values,
  canRegenerate,
  aiConfigured = true,
  onRegenerate,
  isRegenerating = false,
}: Props) {
  const t = useTranslations("operations.aiField");
  const parsed = parseAiLongTextValue(field.apiName, values);
  const statusRaw = values[aiFieldStatusKey(field.apiName)];
  const status = statusRaw ?? (parsed.summary || parsed.nextAction ? "ready" : "pending");
  const generating = status === "generating" || isRegenerating;
  const hasSummary = Boolean(parsed.summary.trim());
  const hasNextAction = Boolean(parsed.nextAction.trim());
  const hasContent = hasSummary || hasNextAction;

  return (
    <div className="pilot-record-field-row pilot-record-field-row--ai pilot-record-field-row--readonly">
      <div className="pilot-ai-field-label-with-hint">
        <span className="pilot-record-field-label">
          {formatRequiredFieldLabel(field.name, field.required)}
        </span>
        <PilotAiFieldInfoHint kind="insights" />
      </div>

      <div className="pilot-record-field-value-wrap pilot-ai-long-text-value">
        <div className="pilot-ai-field-body">
          {generating ? (
            <p className="pilot-ai-field-status">{t("generating")}</p>
          ) : status === "error" ? (
            <p className="pilot-ai-field-error">{parsed.error || t("generationFailed")}</p>
          ) : hasContent ? (
            <>
              {hasSummary ? (
                <div className="pilot-ai-long-text-section">
                  <p className="pilot-ai-long-text-heading">{t("summary")}</p>
                  <p className="pilot-ai-long-text-summary">{parsed.summary}</p>
                </div>
              ) : null}
              {hasNextAction ? (
                <div className="pilot-ai-long-text-section">
                  <p className="pilot-ai-long-text-heading">{t("nextAction")}</p>
                  <p className="pilot-ai-long-text-next-action">{parsed.nextAction}</p>
                </div>
              ) : null}
            </>
          ) : null}
          {parsed.generatedAt && !generating && hasContent ? (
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

export function pilotAiLongTextValueKeys(apiName: string): string[] {
  return [
    aiFieldSummaryKey(apiName),
    aiFieldNextActionKey(apiName),
    aiFieldStatusKey(apiName),
    aiFieldGeneratedAtKey(apiName),
  ];
}
