"use client";

import { Check } from "lucide-react";
import { useTranslations } from "next-intl";

import { IMPORT_WIZARD_STEPS, type ImportWizardStepId } from "@/lib/import/types";
import { cn } from "@/lib/utils";

type StepLabelContext = {
  primaryObjectName?: string | null;
  relatedObjectName?: string | null;
  relatedEnabled?: boolean;
};

type Props = {
  step: ImportWizardStepId;
  labels?: StepLabelContext;
  onStepClick?: (stepId: ImportWizardStepId) => void;
  navigationDisabled?: boolean;
};

function stepIndex(step: ImportWizardStepId): number {
  return IMPORT_WIZARD_STEPS.findIndex((item) => item.id === step);
}

function stepZIndex(index: number, current: number): number {
  if (index === current) {
    return 100;
  }
  if (index < current) {
    return 80 - index;
  }
  return 40 - index;
}

export function ImportWizardPath({
  step,
  labels,
  onStepClick,
  navigationDisabled = false,
}: Props) {
  const t = useTranslations("configure.importWizard.path");
  const current = stepIndex(step);
  const canNavigate = Boolean(onStepClick) && !navigationDisabled && step !== "running";

  function resolveStepLabel(stepId: ImportWizardStepId): string {
    if (stepId === "object" && labels?.primaryObjectName) {
      return labels.primaryObjectName;
    }
    if (stepId === "embedded") {
      if (labels?.relatedEnabled && labels.relatedObjectName) {
        return labels.relatedObjectName;
      }
      return t("relatedObject");
    }
    return t(`steps.${stepId}`);
  }

  function handleStepActivate(target: ImportWizardStepId, index: number) {
    if (!canNavigate || index >= current) {
      return;
    }
    onStepClick?.(target);
  }

  return (
    <nav aria-label={t("progressAriaLabel")} className="import-wizard-path-frame">
      <ol className="import-wizard-path">
        {IMPORT_WIZARD_STEPS.map((item, index) => {
          const label = resolveStepLabel(item.id);
          const isComplete = index < current;
          const isCurrent = index === current;
          const isFirst = index === 0;
          const isLast = index === IMPORT_WIZARD_STEPS.length - 1;
          const isClickable = isComplete && canNavigate;

          return (
            <li
              key={item.id}
              className={cn(
                "import-wizard-path__step",
                isFirst && "import-wizard-path__step--first",
                isLast && "import-wizard-path__step--last",
                isComplete && "import-wizard-path__step--complete",
                isClickable && "import-wizard-path__step--clickable",
                isCurrent && "import-wizard-path__step--current",
                !isComplete && !isCurrent && "import-wizard-path__step--upcoming",
              )}
              aria-current={isCurrent ? "step" : undefined}
              aria-label={isClickable ? t("backToStepAria", { label }) : label}
              title={isClickable ? t("backToStepTitle", { label }) : label}
              style={{ zIndex: stepZIndex(index, current) }}
              role={isClickable ? "button" : undefined}
              tabIndex={isClickable ? 0 : undefined}
              onClick={isClickable ? () => handleStepActivate(item.id, index) : undefined}
              onKeyDown={
                isClickable
                  ? (event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        handleStepActivate(item.id, index);
                      }
                    }
                  : undefined
              }
            >
              <span className="import-wizard-path__content">
                {isComplete ? (
                  <Check className="import-wizard-path__icon" strokeWidth={2.75} />
                ) : (
                  <span
                    className={cn(
                      "import-wizard-path__label",
                      isCurrent && "import-wizard-path__label--current",
                      !isCurrent && "import-wizard-path__label--upcoming",
                    )}
                  >
                    {label}
                  </span>
                )}
              </span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
