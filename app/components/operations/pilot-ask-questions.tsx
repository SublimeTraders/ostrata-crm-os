"use client";

import { useTranslations } from "next-intl";

import type { PilotAskQuestionsMeta } from "@/lib/operations/types";
import { cn } from "@/lib/utils";

type Props = {
  meta: PilotAskQuestionsMeta;
  onChoose: (label: string, questionIndex: number, header: string) => void;
  disabled?: boolean;
};

const LETTERED_OPTION_RE = /^([A-D])[.)]\s+(.*)$/i;

function optionLetter(index: number, label: string): string {
  const match = label.trim().match(LETTERED_OPTION_RE);
  return (match?.[1] ?? String.fromCharCode(65 + index)).toUpperCase();
}

function optionTitle(label: string): string {
  const match = label.trim().match(LETTERED_OPTION_RE);
  return match?.[2]?.trim() || label.trim();
}

export function PilotAskQuestions({ meta, onChoose, disabled = false }: Props) {
  const t = useTranslations("operations.pilotMessage");
  const wholeAnswered = meta.answered === true;

  return (
    <div className="pilot-ask-questions">
      <p className="pilot-ask-questions-prompt">{t("askChoosePrompt")}</p>
      {meta.questions.map((q, qi) => {
        const answeredLabel = meta.answeredByQuestion?.[qi];
        const questionDone = wholeAnswered || Boolean(answeredLabel);
        return (
          <div key={`${q.header}-${qi}`} className="pilot-ask-questions-block">
            {q.header.trim() ? (
              <p className="pilot-ask-questions-header">{q.header}</p>
            ) : null}
            <p className="pilot-ask-questions-question">{q.question}</p>
            <ul className="pilot-ask-questions-option-list">
              {q.options.map((opt, oi) => {
                const selected = answeredLabel === opt.label;
                const letter = optionLetter(oi, opt.label);
                const title = optionTitle(opt.label);
                return (
                  <li key={opt.label}>
                    <button
                      type="button"
                      disabled={disabled || questionDone}
                      onClick={() => onChoose(opt.label, qi, q.header)}
                      className={cn(
                        "pilot-ask-questions-option",
                        (opt.isRecommended || selected) &&
                          "pilot-ask-questions-option--accent",
                        selected && "pilot-ask-questions-option--selected",
                        (disabled || questionDone) &&
                          "pilot-ask-questions-option--disabled",
                      )}
                    >
                      <span
                        className={cn(
                          "pilot-ask-questions-letter",
                          (opt.isRecommended || selected) &&
                            "pilot-ask-questions-letter--accent",
                        )}
                      >
                        {letter}
                      </span>
                      <span className="pilot-ask-questions-option-body">
                        <span className="pilot-ask-questions-option-label">{title}</span>
                        {opt.description?.trim() ? (
                          <span className="pilot-ask-questions-option-description">
                            {opt.description}
                          </span>
                        ) : null}
                        {opt.isRecommended ? (
                          <span className="pilot-ask-questions-recommended">
                            {t("askRecommended")}
                          </span>
                        ) : null}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </div>
  );
}
