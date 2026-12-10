import type { ReactNode } from "react";

import { LEGAL_COMPANY } from "@/lib/legal/company";

type LegalPageProps = {
  title: string;
  lastUpdated: string;
  locale?: "en" | "fr";
  children: ReactNode;
};

const LEGAL_PAGE_COPY = {
  en: {
    eyebrowSuffix: "Legal",
    lastUpdatedLabel: "Last updated:",
  },
  fr: {
    eyebrowSuffix: "Juridique",
    lastUpdatedLabel: "Dernière mise à jour :",
  },
} as const;

export function LegalPage({ title, lastUpdated, locale = "en", children }: LegalPageProps) {
  const copy = LEGAL_PAGE_COPY[locale];

  return (
    <article className="legal-page">
      <div className="legal-page-inner">
        <header className="legal-page-header">
          <p className="legal-page-eyebrow">
            {LEGAL_COMPANY.brand} · {copy.eyebrowSuffix}
          </p>
          <h1 className="legal-page-title">{title}</h1>
          <p className="legal-page-meta">
            {copy.lastUpdatedLabel} {lastUpdated}
          </p>
        </header>

        <div className="legal-page-body">{children}</div>
      </div>
    </article>
  );
}
