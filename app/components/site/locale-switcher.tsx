"use client";

import { ChevronDown } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";

import { FrFlagIcon, UkFlagIcon } from "@/components/site/locale-flags";
import { usePathname } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/config";
import { localeLabels, locales } from "@/i18n/config";
import { switchMarketingLocale } from "@/lib/i18n/switch-app-locale-client";
import { cn } from "@/lib/utils";

const LOCALE_FLAGS: Record<AppLocale, typeof UkFlagIcon> = {
  en: UkFlagIcon,
  fr: FrFlagIcon,
};

type Props = {
  className?: string;
};

export function LocaleSwitcher({ className }: Props) {
  const locale = useLocale() as AppLocale;
  const pathname = usePathname();
  const t = useTranslations("common");
  const menuId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  const CurrentFlag = LOCALE_FLAGS[locale];

  function switchLocale(nextLocale: AppLocale) {
    setOpen(false);
    switchMarketingLocale(nextLocale, locale, pathname);
  }

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div
      ref={rootRef}
      className={cn("locale-switcher locale-switcher--nav", className)}
      role="group"
      aria-label={t("language")}
    >
      <button
        type="button"
        className="locale-switcher-trigger"
        aria-expanded={open}
        aria-haspopup="true"
        aria-controls={menuId}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="locale-switcher-flag-wrap" aria-hidden>
          <CurrentFlag className="locale-switcher-flag" />
        </span>
        <span className="locale-switcher-label">{localeLabels[locale]}</span>
        <ChevronDown
          width={14}
          height={14}
          strokeWidth={2}
          className={cn("locale-switcher-chevron", open && "locale-switcher-chevron--open")}
          aria-hidden
        />
      </button>

      {open ? (
        <div id={menuId} className="locale-switcher-menu" role="menu">
          {locales.map((entry) => {
            const Flag = LOCALE_FLAGS[entry];
            const active = entry === locale;

            return (
              <button
                key={entry}
                type="button"
                role="menuitem"
                className={cn(
                  "locale-switcher-option",
                  active && "locale-switcher-option--active",
                )}
                aria-label={localeLabels[entry]}
                aria-current={active ? "true" : undefined}
                onClick={() => switchLocale(entry)}
              >
                <span className="locale-switcher-flag-wrap" aria-hidden>
                  <Flag className="locale-switcher-flag" />
                </span>
                <span>{localeLabels[entry]}</span>
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
