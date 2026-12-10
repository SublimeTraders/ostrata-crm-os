"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";

import { useHelpPanelOptional } from "@/components/help/help-panel-context";
import { SetupHelpTrigger } from "@/components/help/setup-help-trigger";
import { HELP_PUBLIC_PATH } from "@/lib/help/constants";
import { getHelpSectionByIdForLocale } from "@/lib/help/help-locale";
import { DEFAULT_FREE_SEAT_POOL_SIZE } from "@/lib/billing/free-seat-constants";
import type { AppLocale } from "@/i18n/config";

type Props = {
  sectionId: string;
  className?: string;
};

function panelSummaryKey(sectionId: string): string | null {
  if (sectionId === "setup-webhooks") {
    return "webhooks";
  }
  return null;
}

export function SetupHelpPanel({ sectionId, className }: Props) {
  const locale = useLocale() as AppLocale;
  const t = useTranslations("help.drawer");
  const tPanel = useTranslations("help.panel");
  const helpPanel = useHelpPanelOptional();
  const freeSeatPoolSize =
    helpPanel?.freeSeatPoolSize ?? DEFAULT_FREE_SEAT_POOL_SIZE;
  const section = getHelpSectionByIdForLocale(sectionId, locale, freeSeatPoolSize);
  if (!section) return null;

  const summaryKey = panelSummaryKey(sectionId);

  return (
    <aside
      className={
        className ??
        "rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-2)] p-[length:var(--space-5)]"
      }
    >
      <p className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]">
        {t("eyebrow")}
      </p>
      <h2 className="mt-[length:var(--space-2)] text-[length:var(--text-sm)] font-semibold text-[var(--fg-1)]">
        {section.title}
      </h2>
      <p className="mt-[length:var(--space-3)] text-[length:var(--text-sm)] leading-[var(--lh-normal)] text-[var(--fg-3)]">
        {summaryKey ? (
          <>
            {tPanel(`${summaryKey}.before`)}
            <SetupHelpTrigger inline />
            {tPanel(`${summaryKey}.after`)}
          </>
        ) : (
          section.paragraphs[0]
        )}
      </p>
      <Link
        href={`${HELP_PUBLIC_PATH}#${section.id}`}
        className="mt-[length:var(--space-4)] inline-block text-[length:var(--text-sm)] font-medium text-[var(--accent)] hover:underline"
      >
        {t("fullHelpCenter")}
      </Link>
    </aside>
  );
}

export function OperationsHelpLink() {
  const t = useTranslations("help.drawer");

  return (
    <Link
      href={HELP_PUBLIC_PATH}
      className="text-[length:var(--text-sm)] text-[var(--accent)] hover:underline"
    >
      {t("fullHelpCenter")}
    </Link>
  );
}
