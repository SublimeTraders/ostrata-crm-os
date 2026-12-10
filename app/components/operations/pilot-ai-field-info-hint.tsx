"use client";

import { useTranslations } from "next-intl";

import { InfoHint } from "@/components/ui/info-hint";

type AiFieldInfoKind = "score" | "insights";

type Props = {
  kind: AiFieldInfoKind;
};

export function PilotAiFieldInfoHint({ kind }: Props) {
  const t = useTranslations("operations.aiField");
  const label = kind === "score" ? t("scoreInfoHintLabel") : t("insightsInfoHintLabel");
  const title = kind === "score" ? t("scoreInfoHintTitle") : t("insightsInfoHintTitle");
  const body = kind === "score" ? t("scoreInfoHintBody") : t("insightsInfoHintBody");

  return (
    <InfoHint align="start" label={label} className="pilot-ai-field-info-hint">
      <p className="font-medium text-[var(--fg-1)]">{title}</p>
      <p className="mt-[length:var(--space-2)]">{body}</p>
    </InfoHint>
  );
}
