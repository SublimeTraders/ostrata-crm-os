"use client";

import { BookOpen } from "lucide-react";
import { useTranslations } from "next-intl";

import { useHelpPanelOptional } from "@/components/help/help-panel-context";
import { cn } from "@/lib/utils";

type SetupHelpTriggerProps = {
  className?: string;
  /** Smaller trigger meant to sit inline inside help panel copy. */
  inline?: boolean;
  /** Show a short label beside the icon (header / CTA use). */
  labeled?: boolean;
};

/** Opens the contextual setup help drawer (same control as the top nav help button). */
export function SetupHelpTrigger({
  className,
  inline = false,
  labeled = false,
}: SetupHelpTriggerProps) {
  const tNav = useTranslations("nav");
  const helpPanel = useHelpPanelOptional();

  if (!helpPanel) {
    return null;
  }

  const { setupDrawerOpen, toggleSetupHelp } = helpPanel;

  return (
    <button
      type="button"
      className={cn(
        "nav-help-trigger",
        inline && "nav-help-trigger--inline",
        labeled && "nav-help-trigger--labeled",
        setupDrawerOpen && "nav-help-trigger--active",
        className,
      )}
      aria-label={tNav("openHelp")}
      aria-pressed={setupDrawerOpen}
      onClick={toggleSetupHelp}
    >
      <span className="nav-help-trigger-icon" aria-hidden>
        <BookOpen width={inline ? 12 : 14} height={inline ? 12 : 14} strokeWidth={2.25} />
      </span>
      {labeled ? (
        <span className="nav-help-trigger-label-visible">{tNav("openHelp")}</span>
      ) : null}
    </button>
  );
}
