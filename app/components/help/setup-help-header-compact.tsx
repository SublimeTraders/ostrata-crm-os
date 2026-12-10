"use client";

import { useLocale, useTranslations } from "next-intl";

import { useHelpPanelOptional } from "@/components/help/help-panel-context";
import { SetupHelpTrigger } from "@/components/help/setup-help-trigger";
import { Link } from "@/i18n/navigation";
import { DEFAULT_FREE_SEAT_POOL_SIZE } from "@/lib/billing/free-seat-constants";
import { getHelpSectionByIdForLocale } from "@/lib/help/help-locale";
import type { AppLocale } from "@/i18n/config";
import { cn } from "@/lib/utils";

type Props = {
  sectionId: string;
  className?: string;
};

/** Compact contextual help card for page headers (replaces the setup sidebar panel). */
export function SetupHelpHeaderCompact({ sectionId, className }: Props) {
  const locale = useLocale() as AppLocale;
  const t = useTranslations("help.drawer");
  const helpPanel = useHelpPanelOptional();
  const freeSeatPoolSize =
    helpPanel?.freeSeatPoolSize ?? DEFAULT_FREE_SEAT_POOL_SIZE;
  const section = getHelpSectionByIdForLocale(sectionId, locale, freeSeatPoolSize);
  if (!section) return null;

  return (
    <aside className={cn("setup-help-header-compact", className)}>
      <div className="setup-help-header-compact-inner">
        <div className="setup-help-header-compact-head">
          <div className="setup-help-header-compact-title-block">
            <p className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]">
              {t("eyebrow")}
            </p>
            <h2 className="setup-help-header-compact-title">{section.title}</h2>
          </div>
          <SetupHelpTrigger labeled className="shrink-0" />
        </div>
        <p className="setup-help-header-compact-lead">{section.paragraphs[0]}</p>
        <div className="setup-help-header-compact-footer">
          <Link
            href={{ pathname: "/help", hash: section.id }}
            className="setup-help-header-compact-link"
          >
            {t("fullHelpCenter")}
          </Link>
        </div>
      </div>
    </aside>
  );
}
