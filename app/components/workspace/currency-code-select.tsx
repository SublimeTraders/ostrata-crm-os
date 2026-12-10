"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import * as React from "react";

import {
  updateCurrencyFieldCodeAction,
  updateWorkspaceDefaultCurrencyAction,
  updateWorkspaceDefaultLocaleAction,
} from "@/app/[locale]/dashboard/(configure)/actions";
import { Button } from "@/components/ui/button";
import { InfoHint } from "@/components/ui/info-hint";
import { Label } from "@/components/ui/label";
import { localeLabels, locales, isAppLocale, type AppLocale } from "@/i18n/config";
import {
  CURRENCY_OPTIONS,
  currencyOptionLabel,
  DEFAULT_CURRENCY_DECIMALS,
  MAX_CURRENCY_DECIMALS,
  normalizeCurrencyCode,
  normalizeCurrencyDecimals,
} from "@/lib/workspace/currency-field";
import type { SchemaFieldDefinition } from "@/lib/workspace/schema-definition";

const SELECT_CLASS =
  "h-10 w-full rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-2)] px-[length:var(--space-3)] text-[length:var(--text-sm)] text-[var(--fg-1)] outline-none focus-visible:border-[var(--border-2)] focus-visible:shadow-[var(--shadow-focus)]";

type CurrencyCodeSelectProps = {
  id: string;
  value: string;
  onChange: (code: string) => void;
  disabled?: boolean;
  label?: string;
  hint?: React.ReactNode;
};

/** Shared currency dropdown (create field, field detail, workspace settings). */
export function CurrencyCodeSelect({
  id,
  value,
  onChange,
  disabled = false,
  label = "Currency",
  hint,
}: CurrencyCodeSelectProps) {
  return (
    <div className="flex flex-col gap-[length:var(--space-2)]">
      <div className="flex items-center gap-[length:var(--space-1)]">
        <Label htmlFor={id}>{label}</Label>
        {hint}
      </div>
      <select
        id={id}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        className={SELECT_CLASS}
      >
        {CURRENCY_OPTIONS.map((option) => (
          <option key={option.code} value={option.code}>
            {currencyOptionLabel(option)}
          </option>
        ))}
      </select>
    </div>
  );
}

type WorkspaceDefaultCurrencyFormProps = {
  initialCurrencyCode: string;
  initialLocale: AppLocale;
  compact?: boolean;
};

export function WorkspaceDefaultCurrencyForm({
  initialCurrencyCode,
  initialLocale,
  compact = false,
}: WorkspaceDefaultCurrencyFormProps) {
  const t = useTranslations("configure.settingsForm.regional");
  const tCommon = useTranslations("common");
  const router = useRouter();
  const initial = normalizeCurrencyCode(initialCurrencyCode);
  const [currencyCode, setCurrencyCode] = React.useState(initial);
  const [locale, setLocale] = React.useState<AppLocale>(
    isAppLocale(initialLocale) ? initialLocale : "en",
  );
  const [error, setError] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();

  const currencyDirty = currencyCode !== initial;
  const localeDirty = locale !== initialLocale;
  const isDirty = currencyDirty || localeDirty;

  const content = (
    <>
      <h2
        id="workspace-regional-heading"
        className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]"
      >
        {t("heading")}
      </h2>
      <p className="mt-[length:var(--space-2)] text-[length:var(--text-sm)] text-[var(--fg-3)]">
        {t("description")}
      </p>

      <div className="mt-[length:var(--space-5)] space-y-[length:var(--space-5)]">
        <CurrencyCodeSelect
          id="workspace-default-currency"
          value={currencyCode}
          onChange={setCurrencyCode}
          disabled={pending}
          label={t("defaultCurrency")}
          hint={
            <InfoHint label={t("currencyHintLabel")}>
              <p className="font-medium text-[var(--fg-1)]">{t("currencyHintTitle")}</p>
              <p className="mt-[length:var(--space-2)]">{t("currencyHintBody")}</p>
            </InfoHint>
          }
        />

        <div className="flex flex-col gap-[length:var(--space-2)]">
          <div className="flex items-center gap-[length:var(--space-1)]">
            <Label htmlFor="workspace-default-locale">{t("defaultLanguage")}</Label>
            <InfoHint label={t("languageHintLabel")}>
              <p className="font-medium text-[var(--fg-1)]">{t("languageHintTitle")}</p>
              <p className="mt-[length:var(--space-2)]">{t("languageHintBody")}</p>
            </InfoHint>
          </div>
          <select
            id="workspace-default-locale"
            value={locale}
            disabled={pending}
            onChange={(event) => {
              const next = event.target.value;
              if (isAppLocale(next)) {
                setLocale(next);
              }
            }}
            className={SELECT_CLASS}
          >
            {locales.map((entry) => (
              <option key={entry} value={entry}>
                {localeLabels[entry]}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error ? (
        <p
          role="alert"
          className="mt-[length:var(--space-4)] text-[length:var(--text-sm)] text-[var(--danger)]"
        >
          {error}
        </p>
      ) : null}

      <div className="mt-[length:var(--space-5)] flex justify-end">
        <Button
          type="button"
          disabled={!isDirty || pending}
          onClick={() => {
            setError(null);
            startTransition(async () => {
              if (currencyDirty) {
                const currencyResult = await updateWorkspaceDefaultCurrencyAction({
                  currencyCode,
                });
                if (!currencyResult.ok) {
                  if (currencyResult.error === "invalid_currency") {
                    setError(t("errors.invalid_currency"));
                    return;
                  }
                  setError(t("errors.unknown"));
                  return;
                }
              }

              if (localeDirty) {
                const localeResult = await updateWorkspaceDefaultLocaleAction({ locale });
                if (!localeResult.ok) {
                  if (localeResult.error === "invalid_locale") {
                    setError(t("errors.invalid_locale"));
                    return;
                  }
                  setError(t("errors.unknown"));
                  return;
                }
              }

              router.refresh();
            });
          }}
        >
          {pending ? tCommon("saving") : tCommon("save")}
        </Button>
      </div>
    </>
  );

  if (compact) {
    return (
      <section className="platform-admin-section" aria-labelledby="workspace-regional-heading">
        {content}
      </section>
    );
  }

  return (
    <section className="platform-admin-section" aria-labelledby="workspace-regional-heading">
      {content}
    </section>
  );
}

type ModifyCurrencyFieldConfigProps = {
  schemaId: string;
  field: SchemaFieldDefinition;
  workspaceDefaultCurrency: string;
};

const DECIMAL_OPTIONS = Array.from(
  { length: MAX_CURRENCY_DECIMALS + 1 },
  (_, index) => index,
);

export function ModifyCurrencyFieldConfig({
  schemaId,
  field,
  workspaceDefaultCurrency,
}: ModifyCurrencyFieldConfigProps) {
  const router = useRouter();
  const initialCode = normalizeCurrencyCode(field.currencyCode, workspaceDefaultCurrency);
  const initialDecimals = normalizeCurrencyDecimals(field.currencyDecimals);
  const [currencyCode, setCurrencyCode] = React.useState(initialCode);
  const [currencyDecimals, setCurrencyDecimals] = React.useState(initialDecimals);
  const [error, setError] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();
  const fieldConfigKey = `${field.currencyCode ?? ""}\0${field.currencyDecimals ?? ""}\0${workspaceDefaultCurrency}`;
  const [prevFieldConfigKey, setPrevFieldConfigKey] = React.useState(fieldConfigKey);
  if (fieldConfigKey !== prevFieldConfigKey) {
    setPrevFieldConfigKey(fieldConfigKey);
    const nextCode = normalizeCurrencyCode(field.currencyCode, workspaceDefaultCurrency);
    const nextDecimals = normalizeCurrencyDecimals(field.currencyDecimals);
    if (currencyCode !== nextCode) setCurrencyCode(nextCode);
    if (currencyDecimals !== nextDecimals) setCurrencyDecimals(nextDecimals);
    if (error !== null) setError(null);
  }

  const isDirty =
    currencyCode !== initialCode || currencyDecimals !== initialDecimals;

  return (
    <section className="platform-admin-section mt-[length:var(--space-8)] border-t border-[var(--border-1)] pt-[length:var(--space-8)]">
      <h2 className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]">
        Currency
      </h2>
      <p className="mt-[length:var(--space-2)] text-[length:var(--text-sm)] text-[var(--fg-3)]">
        Amount values on records use this currency. Changing it does not convert existing amounts.
      </p>

      <div className="mt-[length:var(--space-5)] max-w-md space-y-[length:var(--space-5)]">
        <CurrencyCodeSelect
          id={`currency-code-${field.apiName}`}
          value={currencyCode}
          onChange={setCurrencyCode}
          disabled={pending}
        />
        <div className="flex flex-col gap-[length:var(--space-2)]">
          <Label htmlFor={`currency-decimals-${field.apiName}`}>Decimal places</Label>
          <select
            id={`currency-decimals-${field.apiName}`}
            value={String(currencyDecimals)}
            disabled={pending}
            onChange={(event) =>
              setCurrencyDecimals(normalizeCurrencyDecimals(Number(event.target.value)))
            }
            className={SELECT_CLASS}
          >
            {DECIMAL_OPTIONS.map((option) => (
              <option key={option} value={String(option)}>
                {option}
              </option>
            ))}
          </select>
          <p className="text-[length:var(--text-xs)] text-[var(--fg-3)]">
            Standard and custom currency fields default to {DEFAULT_CURRENCY_DECIMALS} decimal
            places. Amounts on records are shown with this precision.
          </p>
        </div>
      </div>

      {error ? (
        <p
          role="alert"
          className="mt-[length:var(--space-4)] text-[length:var(--text-sm)] text-[var(--danger)]"
        >
          {error}
        </p>
      ) : null}

      <div className="mt-[length:var(--space-5)] flex justify-end max-w-md">
        <Button
          type="button"
          disabled={!isDirty || pending}
          onClick={() => {
            setError(null);
            startTransition(async () => {
              const result = await updateCurrencyFieldCodeAction({
                schemaId,
                fieldApiName: field.apiName,
                currencyCode,
                currencyDecimals,
              });
              if (result.ok) {
                router.refresh();
                return;
              }
              setError("Could not save currency. Try again.");
            });
          }}
        >
          {pending ? "Saving…" : "Save currency"}
        </Button>
      </div>
    </section>
  );
}
