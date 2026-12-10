"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { usePathname } from "@/i18n/navigation";
import { useTranslations } from "next-intl";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useSetupGuide } from "@/components/setup-guide/setup-guide-provider";
import { useMediaQuery } from "@/lib/hooks/use-media-query";
import { isStepComplete, isSetupGuideStepPath, type SetupGuideStepId } from "@/lib/setup-guide/steps";
import {
  COACHMARK_CARET_SIZE,
  alignSideCoachmarkTip,
  mobileScrollDeltaForTipAbove,
  placeCoachmarkTip,
  placeCoachmarkTipOutsideHost,
  type CoachmarkTargetRect,
  type CoachmarkTipPlacement,
} from "@/lib/setup-guide/place-coachmark-tip";
import { toLogicalPathname } from "@/lib/i18n/auth-paths";
import { cn } from "@/lib/utils";

const PAD = 8;
/** Placement uses a fixed tip height estimate; tip body scrolls if taller. */
const TIP_HEIGHT_ESTIMATE = 240;

type TipChrome = {
  side: CoachmarkTipPlacement["side"];
  docked: boolean;
  caretOffset: number;
  width: number;
  maxHeight: number;
};

function readTargetRect(anchor: string): CoachmarkTargetRect | null {
  const el = document.querySelector<HTMLElement>(`[data-setup-guide="${anchor}"]`);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width === 0 && r.height === 0) return null;
  return {
    top: Math.max(0, r.top - PAD),
    left: Math.max(0, r.left - PAD),
    width: r.width + PAD * 2,
    height: r.height + PAD * 2,
  };
}

function tipChromeEqual(a: TipChrome | null, b: TipChrome | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    a.side === b.side &&
    a.docked === b.docked &&
    Math.abs(a.caretOffset - b.caretOffset) < 1 &&
    Math.abs(a.width - b.width) < 1 &&
    Math.abs(a.maxHeight - b.maxHeight) < 1
  );
}

function applyBox(
  el: HTMLElement | null,
  top: number,
  left: number,
  width: number,
  height?: number,
) {
  if (!el) return;
  el.style.top = `${top}px`;
  el.style.left = `${left}px`;
  el.style.width = `${width}px`;
  if (height != null) el.style.height = `${height}px`;
}

/**
 * Ring on the anchor.
 * - Modal dialog: tip outside host, portaled into dialog (top layer).
 * - Inline panel (`data-setup-guide-host`): tip outside host in viewport coords.
 */
function layoutAgainstAnchor(
  activeAnchor: string,
  isMobile: boolean,
): {
  dialog: HTMLDialogElement | null;
  ring: { top: number; left: number; width: number; height: number };
  tip: CoachmarkTipPlacement;
  chrome: TipChrome;
} | null {
  const nextRect = readTargetRect(activeAnchor);
  if (!nextRect) return null;

  const el = document.querySelector<HTMLElement>(
    `[data-setup-guide="${activeAnchor}"]`,
  );
  const dialog =
    el?.closest("dialog") instanceof HTMLDialogElement && el.closest("dialog")!.open
      ? (el.closest("dialog") as HTMLDialogElement)
      : null;
  const panelHost =
    !dialog && el?.closest("[data-setup-guide-host]") instanceof HTMLElement
      ? (el.closest("[data-setup-guide-host]") as HTMLElement)
      : null;

  const vw = window.innerWidth;
  const vh = window.innerHeight;

  const chromeFrom = (tip: CoachmarkTipPlacement): TipChrome => ({
    side: tip.side,
    docked: tip.docked,
    caretOffset: tip.caretOffset,
    width: tip.width,
    maxHeight: tip.maxHeight,
  });

  if (dialog) {
    const hostBox = dialog.getBoundingClientRect();
    const tipViewport = placeCoachmarkTipOutsideHost({
      target: nextRect,
      host: {
        top: hostBox.top,
        left: hostBox.left,
        width: hostBox.width,
        height: hostBox.height,
      },
      tipHeight: TIP_HEIGHT_ESTIMATE,
      isMobile,
      viewport: { width: vw, height: vh },
    });
    // Convert to dialog-local (may be negative — tip floats outside the card).
    const tip: CoachmarkTipPlacement = {
      ...tipViewport,
      top: tipViewport.top - hostBox.top,
      left: tipViewport.left - hostBox.left,
    };
    return {
      dialog,
      ring: {
        top: nextRect.top - hostBox.top,
        left: nextRect.left - hostBox.left,
        width: nextRect.width,
        height: nextRect.height,
      },
      tip,
      chrome: chromeFrom(tip),
    };
  }

  if (panelHost) {
    const hostBox = panelHost.getBoundingClientRect();
    const tip = placeCoachmarkTipOutsideHost({
      target: nextRect,
      host: {
        top: hostBox.top,
        left: hostBox.left,
        width: hostBox.width,
        height: hostBox.height,
      },
      tipHeight: TIP_HEIGHT_ESTIMATE,
      isMobile,
      viewport: { width: vw, height: vh },
      // Touch the highlighted field, not the outer form card.
      flushAgainst: "target",
    });
    return {
      dialog: null,
      ring: {
        top: nextRect.top,
        left: nextRect.left,
        width: nextRect.width,
        height: nextRect.height,
      },
      tip,
      chrome: chromeFrom(tip),
    };
  }

  const tip = placeCoachmarkTip({
    target: nextRect,
    tipHeight: TIP_HEIGHT_ESTIMATE,
    isMobile,
    viewport: { width: vw, height: vh },
  });

  return {
    dialog: null,
    ring: {
      top: nextRect.top,
      left: nextRect.left,
      width: nextRect.width,
      height: nextRect.height,
    },
    tip,
    chrome: chromeFrom(tip),
  };
}

function caretOuterStyle(
  side: "below" | "above" | "left" | "right",
  offset: number,
): CSSProperties {
  const accent = "var(--accent)";
  const CARET_SIZE = COACHMARK_CARET_SIZE;
  if (side === "below") {
    return {
      left: offset,
      top: -CARET_SIZE,
      borderLeft: `${CARET_SIZE}px solid transparent`,
      borderRight: `${CARET_SIZE}px solid transparent`,
      borderBottom: `${CARET_SIZE}px solid ${accent}`,
      transform: "translateX(-50%)",
    };
  }
  if (side === "above") {
    return {
      left: offset,
      bottom: -CARET_SIZE,
      borderLeft: `${CARET_SIZE}px solid transparent`,
      borderRight: `${CARET_SIZE}px solid transparent`,
      borderTop: `${CARET_SIZE}px solid ${accent}`,
      transform: "translateX(-50%)",
    };
  }
  if (side === "right") {
    return {
      top: offset,
      left: -CARET_SIZE,
      borderTop: `${CARET_SIZE}px solid transparent`,
      borderBottom: `${CARET_SIZE}px solid transparent`,
      borderRight: `${CARET_SIZE}px solid ${accent}`,
      transform: "translateY(-50%)",
    };
  }
  return {
    top: offset,
    right: -CARET_SIZE,
    borderTop: `${CARET_SIZE}px solid transparent`,
    borderBottom: `${CARET_SIZE}px solid transparent`,
    borderLeft: `${CARET_SIZE}px solid ${accent}`,
    transform: "translateY(-50%)",
  };
}

function caretInnerStyle(
  side: "below" | "above" | "left" | "right",
  offset: number,
): CSSProperties {
  const fill = "var(--surface-0)";
  const CARET_SIZE = COACHMARK_CARET_SIZE;
  const inner = CARET_SIZE - 2;
  if (side === "below") {
    return {
      left: offset,
      top: -(CARET_SIZE - 3),
      borderLeft: `${inner}px solid transparent`,
      borderRight: `${inner}px solid transparent`,
      borderBottom: `${inner}px solid ${fill}`,
      transform: "translateX(-50%)",
    };
  }
  if (side === "above") {
    return {
      left: offset,
      bottom: -(CARET_SIZE - 3),
      borderLeft: `${inner}px solid transparent`,
      borderRight: `${inner}px solid transparent`,
      borderTop: `${inner}px solid ${fill}`,
      transform: "translateX(-50%)",
    };
  }
  if (side === "right") {
    return {
      top: offset,
      left: -(CARET_SIZE - 3),
      borderTop: `${inner}px solid transparent`,
      borderBottom: `${inner}px solid transparent`,
      borderRight: `${inner}px solid ${fill}`,
      transform: "translateY(-50%)",
    };
  }
  return {
    top: offset,
    right: -(CARET_SIZE - 3),
    borderTop: `${inner}px solid transparent`,
    borderBottom: `${inner}px solid transparent`,
    borderLeft: `${inner}px solid ${fill}`,
    transform: "translateY(-50%)",
  };
}

export function SetupGuideCoachmark() {
  const t = useTranslations("setupGuide");
  const pathname = usePathname();
  const logicalPath = toLogicalPathname(pathname);
  const isMobile = useMediaQuery("(max-width: 639px)");
  const ringRef = useRef<HTMLDivElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const scrolledAnchorRef = useRef<string | null>(null);
  const tipChromeRef = useRef<TipChrome | null>(null);
  const hostDialogRef = useRef<HTMLDialogElement | null>(null);
  const {
    enabled,
    tourActive,
    activeStep,
    tourAnchor,
    tourPhase,
    liveFacts,
    progress,
    pending,
    stepJustCompleted,
    tourNavigating,
    nextStep,
    skipStep,
    advanceTourPhase,
    hasNextTourPhase,
    tourAdvanceBlocked,
    isLastCatalogStep,
    goToPreviousTip,
    goToNextTip,
    canGoToPreviousTip,
    canGoToNextTip,
    tourStepPosition,
    closeTour,
  } = useSetupGuide();

  // React state only for rare mode flips — never every pixel of measure.
  const [anchorMissing, setAnchorMissing] = useState(false);
  const [placed, setPlaced] = useState(false);
  const [hostDialog, setHostDialog] = useState<HTMLDialogElement | null>(null);
  const [tipChrome, setTipChrome] = useState<TipChrome | null>(null);
  const placedRef = useRef(false);
  const missingRef = useRef(false);

  const marked = progress?.markedStepIds ?? [];
  const onStepPage =
    activeStep != null && isSetupGuideStepPath(activeStep, logicalPath);

  const done =
    activeStep != null && isStepComplete(activeStep, liveFacts, marked);
  const showCompleteUi = done && stepJustCompleted;

  const activeAnchor = tourAnchor ?? activeStep?.anchor ?? null;
  const onPermissionsCreatePage = logicalPath === "/dashboard/permissions/new";
  const showNextTip = hasNextTourPhase;
  const atSequenceEnd =
    !showNextTip && !(onPermissionsCreatePage && tourPhase === "create");
  const showFinish = atSequenceEnd && isLastCatalogStep;
  const showNextStep = atSequenceEnd && !isLastCatalogStep;

  const tourReady =
    enabled &&
    tourActive &&
    !tourNavigating &&
    activeStep != null &&
    onStepPage &&
    activeAnchor != null;

  const showOverlay = tourReady && (placed || anchorMissing);

  // Imperative measure: write ring/tip geometry to DOM. setState only when mode/chrome changes.
  useEffect(() => {
    scrolledAnchorRef.current = null;

    if (!tourReady || !activeAnchor) {
      tipChromeRef.current = null;
      hostDialogRef.current = null;
      placedRef.current = false;
      missingRef.current = false;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- leave tour page
      setPlaced(false);
      setAnchorMissing(false);
      setHostDialog(null);
      setTipChrome(null);
      return;
    }

    let cancelled = false;
    let attempts = 0;
    let retryTimer: number | undefined;
    let settleTimer: number | undefined;
    let resizeTimer: number | undefined;
    let scrollRaf = 0;
    let alignRaf = 0;

    const commitChrome = (next: TipChrome) => {
      if (tipChromeEqual(tipChromeRef.current, next)) return;
      tipChromeRef.current = next;
      setTipChrome(next);
    };

    const commitHost = (dialog: HTMLDialogElement | null) => {
      if (hostDialogRef.current === dialog) return;
      hostDialogRef.current = dialog;
      setHostDialog(dialog);
    };

    const markPlaced = () => {
      if (missingRef.current) {
        missingRef.current = false;
        setAnchorMissing(false);
      }
      if (!placedRef.current) {
        placedRef.current = true;
        setPlaced(true);
      }
    };

    const markMissing = () => {
      if (placedRef.current) {
        placedRef.current = false;
        setPlaced(false);
      }
      if (!missingRef.current) {
        missingRef.current = true;
        setAnchorMissing(true);
      }
      commitHost(null);
    };

    const applyLayout = (
      layout: NonNullable<ReturnType<typeof layoutAgainstAnchor>>,
      opts?: { refineSideAlign?: boolean },
    ) => {
      const { dialog, ring, tip: nextTip, chrome } = layout;
      commitHost(dialog);
      commitChrome(chrome);
      applyBox(ringRef.current, ring.top, ring.left, ring.width, ring.height);
      applyBox(tipRef.current, nextTip.top, nextTip.left, nextTip.width);
      if (tipRef.current) {
        tipRef.current.style.maxHeight = `${nextTip.maxHeight}px`;
        tipRef.current.style.paddingBottom = nextTip.docked
          ? "max(0.75rem, env(safe-area-inset-bottom, 0px))"
          : "";
      }
      markPlaced();

      if (
        opts?.refineSideAlign !== false &&
        tipRef.current &&
        (nextTip.side === "left" || nextTip.side === "right")
      ) {
        window.cancelAnimationFrame(alignRaf);
        alignRaf = window.requestAnimationFrame(() => {
          if (cancelled || !tipRef.current) return;
          const tipHeight = tipRef.current.getBoundingClientRect().height;
          const viewportHeight = dialog
            ? Math.max(1, dialog.clientHeight)
            : window.innerHeight;
          // Ring is already in the same coordinate space as tip.top/left.
          const aligned = alignSideCoachmarkTip({
            tip: nextTip,
            tipHeight,
            target: ring,
            viewportHeight,
          });
          applyBox(tipRef.current, aligned.top, aligned.left, aligned.width);
          commitChrome({
            ...chrome,
            caretOffset: aligned.caretOffset,
          });
        });
      }
    };

    const measure = (opts?: { scrollIntoView?: boolean }) => {
      if (cancelled) return;
      const layout = layoutAgainstAnchor(activeAnchor, isMobile);
      if (!layout) {
        attempts += 1;
        if (attempts < 30) {
          retryTimer = window.setTimeout(() => measure({ scrollIntoView: true }), 120);
          return;
        }
        markMissing();
        return;
      }

      attempts = 0;
      const { dialog, ring } = layout;
      const el = document.querySelector<HTMLElement>(
        `[data-setup-guide="${activeAnchor}"]`,
      );

      applyLayout(layout);

      const shouldScroll =
        opts?.scrollIntoView === true &&
        el != null &&
        scrolledAnchorRef.current !== activeAnchor;
      if (!shouldScroll || !el) return;

      scrolledAnchorRef.current = activeAnchor;
      // Don't scroll the page when the target lives in a modal dialog.
      if (dialog) {
        el.scrollIntoView({ block: "nearest", behavior: "smooth" });
        settleTimer = window.setTimeout(() => {
          if (!cancelled) measure({ scrollIntoView: false });
        }, 350);
        return;
      }

      // Center tip + highlight in the viewport (works for window + nested
      // overflow). "nearest" left expand rows stuck at the bottom.
      el.scrollIntoView({ block: "center", inline: "nearest", behavior: "smooth" });

      if (isMobile) {
        // After centering, nudge so a tip-above still has room.
        settleTimer = window.setTimeout(() => {
          if (cancelled) return;
          const after = el.getBoundingClientRect();
          const tipNudge = mobileScrollDeltaForTipAbove({
            targetTop: after.top,
            tipHeight: TIP_HEIGHT_ESTIMATE,
            viewportHeight: window.innerHeight,
          });
          if (tipNudge !== 0) {
            window.scrollBy({ top: tipNudge, behavior: "smooth" });
          }
          window.setTimeout(() => {
            if (!cancelled) measure({ scrollIntoView: false });
          }, 280);
        }, 350);
        return;
      }

      settleTimer = window.setTimeout(() => {
        if (!cancelled) measure({ scrollIntoView: false });
      }, 350);
    };

    const startTimer = window.setTimeout(() => measure({ scrollIntoView: true }), 0);

    const onResize = () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        measure({ scrollIntoView: false });
      }, 100);
    };
    // Capture scroll from page + nested overflow containers; remasure without
    // setState when geometry chrome is unchanged (imperative applyBox only).
    const onScroll = () => {
      if (scrollRaf) return;
      scrollRaf = window.requestAnimationFrame(() => {
        scrollRaf = 0;
        measure({ scrollIntoView: false });
      });
    };
    window.addEventListener("resize", onResize);
    window.addEventListener("scroll", onScroll, true);

    return () => {
      cancelled = true;
      window.clearTimeout(startTimer);
      window.clearTimeout(retryTimer);
      window.clearTimeout(settleTimer);
      window.clearTimeout(resizeTimer);
      window.cancelAnimationFrame(scrollRaf);
      window.cancelAnimationFrame(alignRaf);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [tourReady, activeAnchor, isMobile, logicalPath, activeStep?.id]);

  // After React mounts ring/tip nodes, run one more measure so refs exist.
  useEffect(() => {
    if (!placed || !activeAnchor) return;
    const layout = layoutAgainstAnchor(activeAnchor, isMobile);
    if (!layout) return;
    applyBox(
      ringRef.current,
      layout.ring.top,
      layout.ring.left,
      layout.ring.width,
      layout.ring.height,
    );
    applyBox(tipRef.current, layout.tip.top, layout.tip.left, layout.tip.width);
    if (!tipRef.current) return;
    tipRef.current.style.maxHeight = `${layout.tip.maxHeight}px`;
    if (layout.tip.side === "left" || layout.tip.side === "right") {
      const tipHeight = tipRef.current.getBoundingClientRect().height;
      const viewportHeight = layout.dialog
        ? Math.max(1, layout.dialog.clientHeight)
        : window.innerHeight;
      const aligned = alignSideCoachmarkTip({
        tip: layout.tip,
        tipHeight,
        target: layout.ring,
        viewportHeight,
      });
      applyBox(tipRef.current, aligned.top, aligned.left, aligned.width);
      if (
        tipChromeRef.current &&
        Math.abs(tipChromeRef.current.caretOffset - aligned.caretOffset) >= 1
      ) {
        const nextChrome = {
          ...tipChromeRef.current,
          caretOffset: aligned.caretOffset,
        };
        tipChromeRef.current = nextChrome;
        setTipChrome(nextChrome);
      }
    }
    // Intentionally omit tipChrome — refining caret must not re-enter this effect.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount/anchor only
  }, [placed, activeAnchor, isMobile]);

  useEffect(() => {
    if (!showOverlay) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeTour();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showOverlay, closeTour]);

  if (!showOverlay || !activeStep) {
    return null;
  }

  const phaseTipKey = tourPhase
    ? (`steps.${activeStep.id}.phases.${tourPhase}` as const)
    : null;
  const tipText =
    phaseTipKey && t.has(phaseTipKey) ? t(phaseTipKey) : t(`steps.${activeStep.id}.tip`);

  const tipNav = (
    <div className="flex items-center gap-[length:var(--space-1)]">
      <button
        type="button"
        className={cn(
          "inline-flex size-8 shrink-0 items-center justify-center rounded-[length:var(--radius-sm)]",
          "text-[var(--fg-2)] transition-colors",
          "hover:bg-[var(--surface-2)] hover:text-[var(--fg-1)]",
          "focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]",
          "disabled:pointer-events-none disabled:opacity-35",
        )}
        aria-label={t("tourPrev")}
        disabled={pending || tourNavigating || !canGoToPreviousTip}
        onClick={goToPreviousTip}
      >
        <ChevronLeft className="size-4" strokeWidth={2} aria-hidden />
      </button>
      {tourStepPosition ? (
        <span className="min-w-[3.25rem] text-center text-[length:var(--text-2xs)] tabular-nums text-[var(--fg-3)]">
          {t("tourStepStatus", {
            current: tourStepPosition.current,
            total: tourStepPosition.total,
          })}
        </span>
      ) : null}
      <button
        type="button"
        className={cn(
          "inline-flex size-8 shrink-0 items-center justify-center rounded-[length:var(--radius-sm)]",
          "text-[var(--fg-2)] transition-colors",
          "hover:bg-[var(--surface-2)] hover:text-[var(--fg-1)]",
          "focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]",
          "disabled:pointer-events-none disabled:opacity-35",
        )}
        aria-label={t("tourNext")}
        disabled={pending || tourNavigating || !canGoToNextTip}
        onClick={goToNextTip}
      >
        <ChevronRight className="size-4" strokeWidth={2} aria-hidden />
      </button>
    </div>
  );

  const tipHeader = (
    <div className="flex items-center justify-between gap-[length:var(--space-2)]">
      <p className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--accent)]">
        {t("coachmarkLabel")}
      </p>
      {tipNav}
    </div>
  );

  const actionButtons = (
    <>
      <Button type="button" variant="ghost" size="sm" onClick={closeTour} disabled={pending}>
        {t("close")}
      </Button>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => skipStep(activeStep.id as SetupGuideStepId)}
        disabled={pending}
      >
        {t("skip")}
      </Button>
      {showNextTip ? (
        <Button type="button" size="sm" onClick={advanceTourPhase} disabled={pending}>
          {t("nextTip")}
        </Button>
      ) : null}
      {showNextStep ? (
        <Button type="button" size="sm" onClick={nextStep} disabled={pending}>
          {t("nextStep")}
        </Button>
      ) : null}
      {showFinish ? (
        <Button type="button" size="sm" onClick={nextStep} disabled={pending}>
          {t("finish")}
        </Button>
      ) : null}
    </>
  );

  if (anchorMissing) {
    const missingOverlay = (
      <div className="pointer-events-none fixed inset-0 z-[60]" aria-live="polite">
        <div className="pointer-events-none absolute inset-0 bg-[oklch(0.08_0.01_240/0.62)]" />
        <div
          role="dialog"
          aria-labelledby="setup-guide-coachmark-title"
          className={cn(
            "pointer-events-auto fixed z-[61] flex flex-col",
            "rounded-[length:var(--radius-md)]",
            "border-2 border-[var(--accent)]",
            "bg-[var(--surface-0)]",
            "shadow-[var(--shadow-3),0_0_0_1px_var(--accent-soft)]",
            "left-[length:var(--space-4)] right-[length:var(--space-4)]",
            "bottom-[max(1rem,env(safe-area-inset-bottom,0px))]",
            "mx-auto max-w-md",
          )}
        >
          <div className="p-[length:var(--space-4)]">
            {tipHeader}
            <h3
              id="setup-guide-coachmark-title"
              className="mt-[length:var(--space-2)] text-[length:var(--text-sm)] font-semibold text-[var(--fg-1)]"
            >
              {t(`steps.${activeStep.id}.title`)}
            </h3>
            <p className="mt-[length:var(--space-2)] whitespace-pre-line text-[length:var(--text-sm)] leading-[var(--lh-normal)] text-[var(--fg-2)]">
              {tipText}
            </p>
            {tourAdvanceBlocked ? (
              <p
                role="alert"
                className="mt-[length:var(--space-3)] rounded-[length:var(--radius-sm)] bg-[color-mix(in_oklch,var(--danger)_10%,var(--surface-2))] px-[length:var(--space-2)] py-1 text-[length:var(--text-xs)] font-medium text-[var(--danger)]"
              >
                {t("actionRequired")}
              </p>
            ) : null}
            {showCompleteUi ? (
              <p className="mt-[length:var(--space-3)] rounded-[length:var(--radius-sm)] bg-[var(--accent-soft)] px-[length:var(--space-2)] py-1 text-[length:var(--text-xs)] font-medium text-[var(--fg-1)]">
                {t("stepCompleteAuto")}
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-[length:var(--space-2)] border-t border-[var(--border-1)] px-[length:var(--space-4)] py-[length:var(--space-3)]">
            {actionButtons}
          </div>
        </div>
      </div>
    );
    return hostDialog ? createPortal(missingOverlay, hostDialog) : missingOverlay;
  }

  const inDialog = hostDialog != null;
  const tip = tipChrome;

  const overlay = (
    <div
      className={cn(
        "pointer-events-none",
        inDialog ? "absolute inset-0 z-[70] overflow-visible" : "fixed inset-0 z-[60]",
      )}
      aria-live="polite"
    >
      <div
        ref={ringRef}
        className={cn(
          "pointer-events-none absolute rounded-[length:var(--radius-md)]",
          "ring-2 ring-[var(--accent)]",
          !inDialog && "shadow-[0_0_0_9999px_oklch(0.08_0.01_240/0.62)]",
        )}
      />

      {tip ? (
        <div
          ref={tipRef}
          role="dialog"
          aria-labelledby="setup-guide-coachmark-title"
          className={cn(
            "pointer-events-auto absolute z-[71] flex flex-col",
            "rounded-[length:var(--radius-md)]",
            "border-2 border-[var(--accent)]",
            "bg-[var(--surface-0)]",
            "shadow-[var(--shadow-3),0_0_0_1px_var(--accent-soft)]",
          )}
          style={{
            width: tip.width,
            maxHeight: tip.maxHeight,
            // top/left owned by applyBox — do not reset on chrome re-renders
            paddingBottom: tip.docked
              ? "max(0.75rem, env(safe-area-inset-bottom, 0px))"
              : undefined,
          }}
        >
          {tip.side ? (
            <>
              <span
                aria-hidden
                className="absolute size-0"
                style={caretOuterStyle(tip.side, tip.caretOffset)}
              />
              <span
                aria-hidden
                className="absolute size-0"
                style={caretInnerStyle(tip.side, tip.caretOffset)}
              />
            </>
          ) : tip.docked ? (
            <span
              aria-hidden
              className="mx-auto mt-2 mb-1 h-1 w-10 shrink-0 rounded-full bg-[var(--border-2)]"
            />
          ) : null}

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-[length:var(--space-4)] pt-[length:var(--space-3)]">
            {tipHeader}
            <h3
              id="setup-guide-coachmark-title"
              className="mt-[length:var(--space-2)] text-[length:var(--text-sm)] font-semibold text-[var(--fg-1)]"
            >
              {t(`steps.${activeStep.id}.title`)}
            </h3>
            <p className="mt-[length:var(--space-2)] whitespace-pre-line text-[length:var(--text-sm)] leading-[var(--lh-normal)] text-[var(--fg-2)]">
              {tipText}
            </p>
            <p className="mt-[length:var(--space-2)] text-[length:var(--text-2xs)] text-[var(--fg-3)]">
              {t(`steps.${activeStep.id}.path`)}
            </p>
            {tourAdvanceBlocked ? (
              <p
                role="alert"
                className="mt-[length:var(--space-3)] rounded-[length:var(--radius-sm)] bg-[color-mix(in_oklch,var(--danger)_10%,var(--surface-2))] px-[length:var(--space-2)] py-1 text-[length:var(--text-xs)] font-medium text-[var(--danger)]"
              >
                {t("actionRequired")}
              </p>
            ) : null}
            {showCompleteUi ? (
              <p className="mt-[length:var(--space-3)] rounded-[length:var(--radius-sm)] bg-[var(--accent-soft)] px-[length:var(--space-2)] py-1 text-[length:var(--text-xs)] font-medium text-[var(--fg-1)]">
                {t("stepCompleteAuto")}
              </p>
            ) : null}
          </div>

          <div
            className={cn(
              "flex shrink-0 flex-wrap gap-[length:var(--space-2)] border-t border-[var(--border-1)] bg-[var(--surface-0)] px-[length:var(--space-4)] py-[length:var(--space-3)]",
              tip.docked && "justify-stretch [&>button]:flex-1",
            )}
          >
            {actionButtons}
          </div>
        </div>
      ) : null}
    </div>
  );

  return hostDialog ? createPortal(overlay, hostDialog) : overlay;
}
