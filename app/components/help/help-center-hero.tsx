"use client";

import { Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";

import { HelpHeroSideIcons } from "@/components/help/help-hero-side-icons";
import { cn } from "@/lib/utils";

const QUICK_SEARCH_KEYS = [
  "fieldTypes",
  "permissions",
  "liveViews",
  "googleCalendar",
  "slashCommands",
  "inviteMembers",
  "apiKeys",
] as const;

type Props = {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  onQuickSearch: (term: string) => void;
};

export function HelpCenterHero({ searchQuery, onSearchChange, onQuickSearch }: Props) {
  const t = useTranslations("help.center");
  const heroRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const id = window.setTimeout(() => {
      heroRef.current?.classList.add("help-hero-ready");
    }, 60);
    return () => clearTimeout(id);
  }, []);

  return (
    <section ref={heroRef} className="help-hero" aria-label={t("searchLabel")}>
      <div className="help-hero-bar" aria-hidden="true" />
      <HelpHeroSideIcons />

      <div className="help-hero-inner">
        <p className="help-hero-eyebrow">{t("eyebrow")}</p>
        <h1 className="help-hero-title">{t("title")}</h1>
        <p className="help-hero-lead">
          {t("leadBefore")}{" "}
          <code className="help-hero-code">/guide</code> {t("leadAfter")}
        </p>

        <div className="help-hero-search-wrap">
          <label htmlFor="help-hero-search" className="sr-only">
            {t("searchLabel")}
          </label>
          <Search className="help-hero-search-icon" strokeWidth={1.75} aria-hidden />
          <input
            id="help-hero-search"
            type="search"
            value={searchQuery}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder={t("searchPlaceholder")}
            className="help-hero-search-input"
            autoComplete="off"
          />
        </div>

        <div className="help-hero-pills" role="list" aria-label={t("popularSearches")}>
          {QUICK_SEARCH_KEYS.map((key) => {
            const term = t(`quickSearches.${key}`);
            return (
              <button
                key={key}
                type="button"
                role="listitem"
                className={cn(
                  "help-hero-pill",
                  searchQuery.toLowerCase() === term.toLowerCase() && "help-hero-pill--active",
                )}
                onClick={() => onQuickSearch(term)}
              >
                {term}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
