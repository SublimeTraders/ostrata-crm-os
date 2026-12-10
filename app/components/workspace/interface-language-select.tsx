"use client";

import { useTranslations } from "next-intl";
import * as React from "react";

import { Label } from "@/components/ui/label";
import { localeLabels, locales, isAppLocale, type AppLocale } from "@/i18n/config";
import { cn } from "@/lib/utils";

const SELECT_CLASS =
  "h-10 w-full rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-2)] px-[length:var(--space-3)] text-[length:var(--text-sm)] text-[var(--fg-1)] outline-none focus-visible:border-[var(--border-2)] focus-visible:shadow-[var(--shadow-focus)]";

type InterfaceLanguageSelectProps = {
  id?: string;
  value: AppLocale;
  onChange: (value: AppLocale) => void;
  disabled?: boolean;
  className?: string;
};

export function InterfaceLanguageSelect({
  id = "personal-interface-language",
  value,
  onChange,
  disabled = false,
  className,
}: InterfaceLanguageSelectProps) {
  const t = useTranslations("personalSettings");

  function handleChange(event: React.ChangeEvent<HTMLSelectElement>) {
    const nextLocale = event.target.value;
    if (!isAppLocale(nextLocale)) {
      return;
    }
    onChange(nextLocale);
  }

  return (
    <div className={cn(className)}>
      <Label htmlFor={id}>{t("interfaceLanguage")}</Label>
      <select
        id={id}
        className={cn(SELECT_CLASS, "mt-2")}
        value={value}
        disabled={disabled}
        onChange={handleChange}
        aria-describedby={`${id}-hint`}
      >
        {locales.map((entry) => (
          <option key={entry} value={entry}>
            {localeLabels[entry]}
          </option>
        ))}
      </select>
      <p id={`${id}-hint`} className="mt-1 text-xs text-[var(--fg-4)]">
        {t("interfaceLanguageHint")}
      </p>
    </div>
  );
}
