"use client";

import { useTranslations } from "next-intl";

import type { PilotThreadListMode } from "@/lib/operations/types";
import { cn } from "@/lib/utils";

type Props = {
  mode: PilotThreadListMode;
  disabled?: boolean;
  unopenedSharedCount?: number;
  onChange: (mode: PilotThreadListMode) => void;
};

export function PilotThreadListModeToggle({
  mode,
  disabled = false,
  unopenedSharedCount = 0,
  onChange,
}: Props) {
  const t = useTranslations("operations");

  const modes: Array<{
    id: PilotThreadListMode;
    label: string;
    ariaLabel: string;
  }> = [
    { id: "personal", label: t("personal"), ariaLabel: t("personalThreads") },
    { id: "shared", label: t("shared"), ariaLabel: t("sharedWithMe") },
  ];

  return (
    <div
      className="operations-thread-mode-toggle"
      role="tablist"
      aria-label={t("threadsNav")}
    >
      {modes.map((entry) => {
        const active = mode === entry.id;
        const badge =
          entry.id === "shared" && unopenedSharedCount > 0 ? unopenedSharedCount : null;

        return (
          <button
            key={entry.id}
            type="button"
            role="tab"
            aria-selected={active}
            aria-label={entry.ariaLabel}
            disabled={disabled}
            className={cn(
              "operations-thread-mode-btn",
              active && "operations-thread-mode-btn--active",
            )}
            onClick={() => onChange(entry.id)}
          >
            {entry.label}
            {badge !== null ? (
              <span className="operations-thread-mode-badge" aria-hidden>
                {badge}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
