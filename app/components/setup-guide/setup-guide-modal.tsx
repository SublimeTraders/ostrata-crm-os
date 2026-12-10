"use client";

import { Check, Circle } from "lucide-react";
import { useEffect, useRef } from "react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import {
  NATIVE_DIALOG_BASE_CLASS,
  useNativeDialog,
} from "@/components/ui/native-dialog";
import { useSetupGuide } from "@/components/setup-guide/setup-guide-provider";
import {
  SetupGuideProgressRing,
  setupGuideProgressTone,
} from "@/components/setup-guide/setup-guide-progress-ring";
import {
  getStepsForTrack,
  isStepApplicable,
  isStepComplete,
  nextIncompleteStep,
  type SetupGuideStepId,
} from "@/lib/setup-guide/steps";
import { cn } from "@/lib/utils";

export function SetupGuideModal() {
  const t = useTranslations("setupGuide");
  const {
    enabled,
    modalOpen,
    modalTrack,
    highlightedStepId,
    isWorkspaceAdmin,
    liveFacts,
    progress,
    pending,
    adminProgress,
    memberProgress,
    closeModal,
    openModal,
    startTour,
    dismissLater,
    finishAdminAndOpenMember,
  } = useSetupGuide();

  const dialogRef = useNativeDialog(enabled && modalOpen);
  const listRef = useRef<HTMLUListElement>(null);
  const marked = progress?.markedStepIds ?? [];
  const trackProgress = modalTrack === "admin" ? adminProgress : memberProgress;
  const trackTone = setupGuideProgressTone(trackProgress.percent);
  const steps = getStepsForTrack(modalTrack).filter((step) =>
    isStepApplicable(step, liveFacts),
  );
  // First open has no highlightedStepId — still show the next step as selected.
  const selectedStepId =
    highlightedStepId ??
    nextIncompleteStep(modalTrack, liveFacts, marked)?.id ??
    steps[0]?.id ??
    null;

  useEffect(() => {
    if (!modalOpen || !selectedStepId || !listRef.current) return;
    const row = listRef.current.querySelector<HTMLElement>(
      `[data-setup-step="${selectedStepId}"]`,
    );
    if (!row) return;
    row.scrollIntoView({ block: "nearest", behavior: "smooth" });
    row.focus({ preventScroll: true });
  }, [modalOpen, selectedStepId, modalTrack]);

  if (!enabled) {
    return null;
  }

  return (
    <dialog
      ref={dialogRef}
      className={cn(
        NATIVE_DIALOG_BASE_CLASS,
        // Near full-bleed on phones; constrained card on desktop.
        "w-[min(36rem,calc(100vw-1rem))] max-h-[min(92dvh,44rem)] sm:w-[min(36rem,calc(100vw-2rem))]",
        // Stronger edge so the card reads against dark backdrop.
        "border-2 border-[var(--border-2)] shadow-[var(--shadow-3),0_0_0_1px_color-mix(in_oklch,var(--fg-1)_12%,transparent)]",
      )}
      onClose={() => {
        closeModal();
      }}
      aria-labelledby="setup-guide-title"
    >
      <div className="flex max-h-[inherit] flex-col gap-[length:var(--space-4)] p-[length:var(--space-4)] sm:gap-[length:var(--space-5)] sm:p-[length:var(--space-6)]">
        <div className="flex shrink-0 items-start justify-between gap-[length:var(--space-3)] sm:gap-[length:var(--space-4)]">
          <div className="min-w-0 space-y-[length:var(--space-2)]">
            <h2
              id="setup-guide-title"
              className="text-[length:var(--text-md)] font-semibold text-[var(--fg-1)] sm:text-[length:var(--text-lg)]"
            >
              {modalTrack === "admin" ? t("adminTitle") : t("memberTitle")}
            </h2>
            <p className="text-[length:var(--text-sm)] text-[var(--fg-3)]">
              {modalTrack === "admin" ? t("adminLead") : t("memberLead")}
            </p>
          </div>
          <div className="flex flex-col items-center gap-1">
            <SetupGuideProgressRing percent={trackProgress.percent} />
            <p
              className="text-[length:var(--text-2xs)] font-medium tabular-nums"
              style={{ color: trackTone.stroke }}
            >
              {t("modalProgressStatus", {
                completed: trackProgress.completed,
                total: trackProgress.total,
              })}
            </p>
          </div>
        </div>

        {isWorkspaceAdmin ? (
          <div
            className="flex shrink-0 gap-1 rounded-[length:var(--radius-sm)] border-2 border-[var(--border-2)] bg-[var(--surface-3)] p-1"
            role="tablist"
            aria-label={t("trackSwitchLabel")}
          >
            <button
              type="button"
              role="tab"
              aria-selected={modalTrack === "admin"}
              className={cn(
                "flex-1 rounded-[length:var(--radius-sm)] border px-2 py-2 text-[length:var(--text-xs)] font-medium sm:px-3 sm:py-1.5",
                "transition-colors duration-[length:var(--dur-fast)]",
                modalTrack === "admin"
                  ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--fg-1)] shadow-sm"
                  : "border-transparent text-[var(--fg-2)] hover:bg-[var(--surface-4)] hover:text-[var(--fg-1)]",
              )}
              onClick={() => openModal("admin")}
            >
              <span className="inline-flex items-center justify-center gap-1.5">
                {t("adminTab", { percent: adminProgress.percent })}
                <span
                  className="size-1.5 rounded-full"
                  style={{
                    background: setupGuideProgressTone(adminProgress.percent).stroke,
                  }}
                  aria-hidden
                />
              </span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={modalTrack === "member"}
              className={cn(
                "flex-1 rounded-[length:var(--radius-sm)] border px-2 py-2 text-[length:var(--text-xs)] font-medium sm:px-3 sm:py-1.5",
                "transition-colors duration-[length:var(--dur-fast)]",
                modalTrack === "member"
                  ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--fg-1)] shadow-sm"
                  : "border-transparent text-[var(--fg-2)] hover:bg-[var(--surface-4)] hover:text-[var(--fg-1)]",
              )}
              onClick={() => openModal("member")}
            >
              <span className="inline-flex items-center justify-center gap-1.5">
                {t("memberTab", { percent: memberProgress.percent })}
                <span
                  className="size-1.5 rounded-full"
                  style={{
                    background: setupGuideProgressTone(memberProgress.percent).stroke,
                  }}
                  aria-hidden
                />
              </span>
            </button>
          </div>
        ) : null}

        <ul
          ref={listRef}
          className="min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain pr-1"
        >
          {steps.map((step) => {
            const done = isStepComplete(step, liveFacts, marked);
            const selected = selectedStepId === step.id;
            return (
              <li key={step.id}>
                <button
                  type="button"
                  data-setup-step={step.id}
                  className={cn(
                    "flex w-full items-start gap-[length:var(--space-3)] rounded-[length:var(--radius-sm)] border-2 px-[length:var(--space-3)] py-[length:var(--space-3)] text-left transition-colors",
                    "hover:bg-[var(--surface-2)]",
                    "active:bg-[var(--surface-3)]",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]",
                    selected &&
                      "border-[var(--accent)] bg-[var(--accent-soft)]",
                    done &&
                      !selected &&
                      "border-[color-mix(in_oklch,var(--success)_45%,transparent)] bg-[color-mix(in_oklch,var(--success)_8%,var(--surface-1))]",
                    !done &&
                      !selected &&
                      "border-transparent hover:border-[var(--border-1)]",
                  )}
                  onClick={() => startTour(modalTrack, step.id as SetupGuideStepId)}
                  disabled={pending}
                  aria-current={selected ? "step" : undefined}
                >
                  <span
                    className={cn(
                      "mt-0.5 shrink-0",
                      done ? "text-[var(--success)]" : "text-[var(--accent)]",
                    )}
                    aria-hidden
                  >
                    {done ? (
                      <Check width={16} height={16} strokeWidth={2.5} />
                    ) : (
                      <Circle
                        width={16}
                        height={16}
                        strokeWidth={2}
                        className={
                          selected ? "text-[var(--accent)]" : "text-[var(--fg-4)]"
                        }
                      />
                    )}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[length:var(--text-sm)] font-medium text-[var(--fg-1)]">
                      {t(`steps.${step.id}.title`)}
                    </span>
                    <span className="mt-0.5 block text-[length:var(--text-xs)] text-[var(--fg-3)]">
                      {t(`steps.${step.id}.summary`)}
                    </span>
                    <span className="mt-1 block text-[length:var(--text-2xs)] text-[var(--fg-4)]">
                      {t(`steps.${step.id}.path`)}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        {modalTrack === "member" && !liveFacts.telegramWorkspaceEnabled ? (
          <p className="shrink-0 rounded-[length:var(--radius-sm)] bg-[var(--surface-3)] px-[length:var(--space-3)] py-[length:var(--space-2)] text-[length:var(--text-xs)] text-[var(--fg-2)]">
            {t("telegramGateTip")}
          </p>
        ) : null}

        <div className="flex shrink-0 flex-col-reverse gap-[length:var(--space-3)] border-t border-[var(--border-1)] pt-[length:var(--space-4)] sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <Button
            type="button"
            variant="ghost"
            className="w-full sm:w-auto"
            onClick={() => dismissLater(modalTrack)}
            disabled={pending}
          >
            {t("later")}
          </Button>
          <div className="flex w-full flex-col gap-[length:var(--space-2)] sm:w-auto sm:flex-row sm:flex-wrap">
            {modalTrack === "admin" &&
            isWorkspaceAdmin &&
            adminProgress.percent < 100 ? (
              <Button
                type="button"
                variant="outline"
                className="w-full sm:w-auto"
                onClick={finishAdminAndOpenMember}
                disabled={pending}
              >
                {t("skipToPersonal")}
              </Button>
            ) : null}
            <Button
              type="button"
              className="w-full sm:w-auto"
              onClick={() => startTour(modalTrack)}
              disabled={pending}
            >
              {trackProgress.percent === 100
                ? t("review")
                : highlightedStepId
                  ? t("continueStep")
                  : t("start")}
            </Button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
