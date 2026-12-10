"use client";

import { useTranslations } from "next-intl";

import { formatStepLabel } from "@/lib/operations/pilot-stream-events";
import type { AgentStepEvent } from "@/lib/ai/tool-registry/types";
import { cn } from "@/lib/utils";

type Props = {
  ariaLabel?: string;
  compact?: boolean;
  /** Live agent steps (Thought / Ran tool…). When empty, shows Thinking… */
  steps?: AgentStepEvent[];
};

function stepPrefixKey(step: AgentStepEvent): string {
  if (step.type === "thought") return "thinkingPrefixThought";
  if (step.type === "learned_tools") return "thinkingPrefixLearned";
  if (step.type === "loaded_skill") return "thinkingPrefixLoaded";
  if (step.type === "ran_tool") {
    if (step.toolName === "ask_questions") return "thinkingPrefixAsking";
    return "thinkingPrefixRan";
  }
  return "thinkingPrefixStep";
}

function friendlyToolLabel(step: AgentStepEvent): string {
  const raw = formatStepLabel(step);
  if (step.type !== "ran_tool") return raw;
  if (step.toolName === "ask_questions") return "";
  if (
    step.toolName === "search_records" ||
    step.toolName === "query_records" ||
    step.toolName.startsWith("find_many_")
  ) {
    return step.displayLabel?.trim() || "records";
  }
  return step.displayLabel || step.toolName;
}

export function PilotThinkingIndicator({
  ariaLabel,
  compact = false,
  steps = [],
}: Props) {
  const t = useTranslations("operations");
  const visibleSteps = steps.filter((s) => s.type !== "text_delta" && s.type !== "done");
  const streamedText = steps
    .filter((s): s is Extract<AgentStepEvent, { type: "text_delta" }> => s.type === "text_delta")
    .map((s) => s.text)
    .join("");

  return (
    <div
      className={cn("pilot-thinking", compact && "pilot-thinking--compact")}
      aria-label={ariaLabel ?? t("thinkingAriaLabel")}
    >
      <p className="pilot-thinking-label">
        <span className="pilot-thinking-label-base">{t("thinking")}</span>
        <span className="pilot-thinking-label-shine" aria-hidden="true">
          {t("thinking")}
        </span>
      </p>
      {visibleSteps.length > 0 ? (
        <ul className="mt-2 space-y-1 text-[length:var(--text-xs)] text-[var(--fg-3)]">
          <li className="font-medium text-[var(--fg-2)]">
            {t("thinkingSteps", { count: visibleSteps.length })}
          </li>
          {visibleSteps.map((step, index) => {
            const label = friendlyToolLabel(step);
            const prefix = t(stepPrefixKey(step));
            return (
              <li key={`${step.type}-${index}`} className="flex gap-2">
                <span className="text-[var(--fg-4)]">{prefix}</span>
                {label ? <span>{label}</span> : null}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="pilot-thinking-tip">{t("thinkingWorking")}</p>
      )}
      {streamedText ? (
        <p className="mt-2 whitespace-pre-wrap text-[length:var(--text-sm)] text-[var(--fg-2)]">
          {streamedText}
        </p>
      ) : null}
    </div>
  );
}
