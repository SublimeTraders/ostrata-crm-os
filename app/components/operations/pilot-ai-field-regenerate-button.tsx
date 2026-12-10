"use client";

import { Sparkles } from "lucide-react";
import { useTranslations } from "next-intl";

import { cn } from "@/lib/utils";

type Props = {
  generating: boolean;
  disabled?: boolean;
  onRegenerate: () => void;
  aiConfigured?: boolean;
};

export function PilotAiFieldRegenerateButton({
  generating,
  disabled = false,
  onRegenerate,
  aiConfigured = true,
}: Props) {
  const t = useTranslations("operations.aiField");

  if (!aiConfigured) {
    return null;
  }

  return (
    <button
      type="button"
      className={cn(
        "pilot-ai-field-regenerate pilot-record-field-edit-btn",
        generating && "pilot-ai-field-regenerate--generating",
      )}
      aria-label={generating ? t("regeneratingAria") : t("regenerateAria")}
      title={generating ? t("regenerating") : t("regenerate")}
      disabled={disabled || generating}
      onClick={(event) => {
        event.stopPropagation();
        onRegenerate();
      }}
    >
      <Sparkles
        className="size-3.5 text-[var(--accent)]"
        strokeWidth={1.75}
        aria-hidden
      />
    </button>
  );
}
