"use client";

import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import * as React from "react";

import {
  useTheme,
  type OstrataThemePreference,
} from "@/components/theme/theme-provider";
import { cn } from "@/lib/utils";

const OPTIONS: OstrataThemePreference[] = ["light", "dark", "system"];

function ThemePreviewCard({
  preference,
  selected,
  label,
  tabIndex,
  onSelect,
  onKeyDown,
  buttonRef,
}: {
  preference: OstrataThemePreference;
  selected: boolean;
  label: string;
  tabIndex: number;
  onSelect: () => void;
  onKeyDown: (event: React.KeyboardEvent<HTMLButtonElement>) => void;
  buttonRef: (node: HTMLButtonElement | null) => void;
}) {
  return (
    <button
      ref={buttonRef}
      type="button"
      role="radio"
      aria-checked={selected}
      aria-label={label}
      tabIndex={tabIndex}
      onClick={onSelect}
      onKeyDown={onKeyDown}
      className={cn(
        "group flex flex-col items-center gap-[length:var(--space-3)] rounded-[length:var(--radius-md)] text-left outline-none",
        "focus-visible:ring-2 focus-visible:ring-[var(--border-2)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--surface-0)]",
      )}
    >
      <span
        className={cn(
          "relative flex h-[4.5rem] w-[5.75rem] items-center justify-center overflow-hidden rounded-[length:var(--radius-md)] border transition-[border-color,box-shadow]",
          selected
            ? "border-[var(--accent)] shadow-[0_0_0_1px_var(--accent)]"
            : "border-[var(--border-1)] group-hover:border-[var(--border-2)]",
        )}
      >
        {preference === "light" ? (
          <span className="flex h-full w-full items-center justify-center bg-[oklch(0.985_0.004_240)] text-[1.35rem] font-semibold tracking-tight text-[oklch(0.22_0.01_240)]">
            Aa
          </span>
        ) : null}
        {preference === "dark" ? (
          <span className="flex h-full w-full items-center justify-center bg-[#383b42] text-[1.35rem] font-semibold tracking-tight text-[oklch(0.965_0.004_267)]">
            Aa
          </span>
        ) : null}
        {preference === "system" ? (
          <span className="relative flex h-full w-full items-center justify-center bg-[var(--surface-2)]">
            <span
              className="absolute left-[0.55rem] top-[0.7rem] flex h-[2.85rem] w-[2.35rem] items-center justify-center rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[oklch(0.985_0.004_240)] text-[0.85rem] font-semibold text-[oklch(0.22_0.01_240)] shadow-[var(--shadow-1)]"
              aria-hidden
            >
              Aa
            </span>
            <span
              className="absolute bottom-[0.55rem] right-[0.55rem] flex h-[2.85rem] w-[2.35rem] items-center justify-center rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[#383b42] text-[0.85rem] font-semibold text-[oklch(0.965_0.004_267)] shadow-[var(--shadow-2)]"
              aria-hidden
            >
              Aa
            </span>
          </span>
        ) : null}
        {selected ? (
          <span
            className="absolute bottom-[0.4rem] right-[0.4rem] flex size-[1.15rem] items-center justify-center rounded-full bg-[var(--accent)] text-[oklch(0.18_0.02_75)] shadow-[var(--shadow-1)]"
            aria-hidden
          >
            <Check width={11} height={11} strokeWidth={3} />
          </span>
        ) : null}
      </span>
      <span className="text-[length:var(--text-sm)] text-[var(--fg-3)]">{label}</span>
    </button>
  );
}

/** Light / Dark / System appearance picker. */
export function AppearanceThemeSelector({ className }: { className?: string }) {
  const t = useTranslations("personalSettings.appearance");
  const { preference, setPreference } = useTheme();
  const buttonRefs = React.useRef<Array<HTMLButtonElement | null>>([]);

  const selectedIndex = Math.max(0, OPTIONS.indexOf(preference));

  const selectAt = React.useCallback(
    (index: number) => {
      const next = OPTIONS[(index + OPTIONS.length) % OPTIONS.length];
      setPreference(next);
      queueMicrotask(() => {
        buttonRefs.current[OPTIONS.indexOf(next)]?.focus();
      });
    },
    [setPreference],
  );

  const onKeyDown = React.useCallback(
    (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
      if (event.key === "ArrowRight" || event.key === "ArrowDown") {
        event.preventDefault();
        selectAt(index + 1);
        return;
      }
      if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
        event.preventDefault();
        selectAt(index - 1);
        return;
      }
      if (event.key === "Home") {
        event.preventDefault();
        selectAt(0);
        return;
      }
      if (event.key === "End") {
        event.preventDefault();
        selectAt(OPTIONS.length - 1);
      }
    },
    [selectAt],
  );

  return (
    <section className={cn("flex flex-col gap-[length:var(--space-4)]", className)}>
      <h2 className="text-[length:var(--text-md)] font-medium text-[var(--fg-1)]">{t("title")}</h2>
      <div
        role="radiogroup"
        aria-label={t("title")}
        className="flex flex-wrap gap-[length:var(--space-6)]"
      >
        {OPTIONS.map((option, index) => (
          <ThemePreviewCard
            key={option}
            preference={option}
            selected={preference === option}
            label={t(option)}
            tabIndex={index === selectedIndex ? 0 : -1}
            onSelect={() => setPreference(option)}
            onKeyDown={(event) => onKeyDown(event, index)}
            buttonRef={(node) => {
              buttonRefs.current[index] = node;
            }}
          />
        ))}
      </div>
    </section>
  );
}
