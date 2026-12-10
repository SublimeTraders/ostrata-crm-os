"use client";

import { useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";

import { useSetupGuide } from "@/components/setup-guide/setup-guide-provider";
import {
  SetupGuideProgressRing,
  setupGuideProgressTone,
} from "@/components/setup-guide/setup-guide-progress-ring";
import {
  NAV_CHIP_CARET,
  type NavChipTipPlacement,
  placeNavChipTip,
} from "@/lib/setup-guide/place-nav-chip-tip";
import { cn } from "@/lib/utils";

type Props = {
  className?: string;
  /** Compact layout for mobile drawer. */
  compact?: boolean;
};

export function SetupGuideNavChip({ className, compact = false }: Props) {
  const t = useTranslations("setupGuide");
  const { enabled, overall, openModal } = useSetupGuide();
  const tipId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const tipRef = useRef<HTMLSpanElement>(null);
  const [hover, setHover] = useState(false);
  const [pos, setPos] = useState<NavChipTipPlacement | null>(null);

  const complete = overall.percent >= 100;
  const statusLabel = complete
    ? t("chipHoverComplete")
    : t("chipHoverProgress", {
        completed: overall.completed,
        total: overall.total,
        percent: overall.percent,
      });
  const tone = setupGuideProgressTone(overall.percent);

  useLayoutEffect(() => {
    if (!hover) return;

    function place() {
      const button = buttonRef.current;
      const tip = tipRef.current;
      if (!button || !tip) return;

      const rect = button.getBoundingClientRect();
      // Measure at left:0 with auto width so leftover viewport cannot shrink
      // the bubble. Then pin geometry — position:fixed + left shrink-to-fit clips.
      tip.style.width = "";
      tip.style.left = "0px";
      const tipWidth = Math.ceil(tip.getBoundingClientRect().width);
      const next = placeNavChipTip({
        anchorCenterX: rect.left + rect.width / 2,
        anchorBottom: rect.bottom,
        tipWidth,
        viewportWidth: window.innerWidth,
      });
      tip.style.top = `${next.top}px`;
      tip.style.left = `${next.left}px`;
      tip.style.width = `${next.width}px`;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- measure portal tip under chip
      setPos(next);
    }

    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [hover, statusLabel]);

  if (!enabled) {
    return null;
  }

  function showTip() {
    setHover(true);
  }

  function hideTip() {
    setHover(false);
    setPos(null);
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className={cn(
          "inline-flex items-center justify-center rounded-full",
          "p-0.5 focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]",
          "transition-transform duration-[length:var(--dur-fast)] hover:-translate-y-px",
          className,
        )}
        aria-label={t("chipAria", { label: statusLabel })}
        aria-describedby={hover ? tipId : undefined}
        onMouseEnter={showTip}
        onMouseLeave={hideTip}
        onFocus={showTip}
        onBlur={hideTip}
        onClick={() => openModal()}
      >
        <SetupGuideProgressRing
          percent={overall.percent}
          size={compact ? 34 : 36}
          strokeWidth={3}
          labelColor="oklch(0.97 0.004 250)"
        />
      </button>
      {hover
        ? createPortal(
            <span
              ref={tipRef}
              id={tipId}
              role="tooltip"
              className={cn(
                "pointer-events-none fixed z-[300] w-max max-w-[min(24rem,calc(100vw-1rem))]",
                "rounded-[length:var(--radius-sm)] border border-[var(--border-2)]",
                "bg-[var(--surface-1)] px-2.5 py-1.5 text-[length:var(--text-2xs)] font-medium",
                "leading-snug whitespace-nowrap shadow-[var(--shadow-3)]",
                tone.label === "done" && "text-[var(--success)]",
                tone.label === "low" &&
                  "text-[color-mix(in_oklch,var(--warning)_85%,var(--fg-1))]",
                tone.label === "mid" && "text-[var(--accent)]",
                tone.label === "empty" && "text-[var(--fg-2)]",
                !pos && "invisible",
              )}
              style={
                pos
                  ? { top: pos.top, left: pos.left, width: pos.width }
                  : { top: 0, left: 0 }
              }
            >
              {/* Caret points up at the progress ring (chat-bubble). */}
              <span
                aria-hidden
                className={cn(
                  "absolute -top-[5px] size-2 rotate-45",
                  "border-t border-l border-[var(--border-2)] bg-[var(--surface-1)]",
                )}
                style={
                  pos
                    ? { left: pos.caretLeft, marginLeft: -NAV_CHIP_CARET / 2 }
                    : undefined
                }
              />
              {statusLabel}
            </span>,
            document.body,
          )
        : null}
    </>
  );
}
