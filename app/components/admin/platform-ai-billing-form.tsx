"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";

import { updatePlatformAiBillingSettingsAction } from "@/app/[locale]/admin/billing-actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  AI_QUALITY_PRESETS,
  type AiQualityPreset,
  type PilotTaskTier,
} from "@/lib/ai/quality-presets";

type MarginOverrides = Partial<Record<AiQualityPreset, Record<string, number>>>;

export type AiTariffTierRow = {
  slug: string;
  tasks: PilotTaskTier[];
  listInUsd: number;
  listOutUsd: number;
};

export type AiTariffTierTable = {
  preset: AiQualityPreset;
  rows: AiTariffTierRow[];
};

type LineDrafts = Record<AiQualityPreset, Record<string, string>>;

const TIER_LABEL_KEY = {
  cheapest: "aiCreditsTierCheapest",
  balanced: "aiCreditsTierBalanced",
  best: "aiCreditsTierBest",
} as const;

const TASK_LABEL_KEY = {
  simple: "aiCreditsTaskSimple",
  standard: "aiCreditsTaskStandard",
  complex: "aiCreditsTaskComplex",
} as const;

function emptyLines(): LineDrafts {
  return { cheapest: {}, balanced: {}, best: {} };
}

function linesFromOverrides(overrides: MarginOverrides): LineDrafts {
  const lines = emptyLines();
  for (const preset of AI_QUALITY_PRESETS) {
    for (const [slug, margin] of Object.entries(overrides[preset] ?? {})) {
      lines[preset][slug] = String(margin);
    }
  }
  return lines;
}

function customerEur(listUsd: number, fxRate: number, marginPercent: number): number {
  return listUsd * fxRate * (1 + marginPercent / 100);
}

function formatUsd(value: number): string {
  return `$${value.toLocaleString("en-IE", { maximumFractionDigits: 2 })}`;
}

function formatEur(value: number, locale: string): string {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

type AiBillingUiState = {
  allowance: string;
  setAllowance: (value: string) => void;
  fxRate: string;
  setFxRate: (value: string) => void;
  margins: Record<AiQualityPreset, string>;
  lines: LineDrafts;
  headerFocus: AiQualityPreset | null;
  setHeaderFocus: (preset: AiQualityPreset | null) => void;
  setTierMargin: (preset: AiQualityPreset, next: string) => void;
  setLineMargin: (preset: AiQualityPreset, slug: string, next: string) => void;
  commitLineMargin: (preset: AiQualityPreset, slug: string) => void;
  save: () => void;
  pending: boolean;
  message: { tone: "ok" | "error"; text: string } | null;
  fxWarning: string | null;
  tables: AiTariffTierTable[];
  fx: number;
  locale: string;
  t: ReturnType<typeof useTranslations<"admin">>;
};

const AiBillingUiContext = React.createContext<AiBillingUiState | null>(null);

function useAiBillingUi(): AiBillingUiState {
  const ctx = React.useContext(AiBillingUiContext);
  if (!ctx) {
    throw new Error("AI billing UI must be used within PlatformAiBillingProvider");
  }
  return ctx;
}

/**
 * Shared state for allowance / FX / model margins so the credits card and the
 * full-width tariff tables can live in different page slots but save together.
 */
export function PlatformAiBillingProvider({
  monthlyAllowanceCents,
  usdToEurRate,
  fxWarning,
  tierMargins,
  modelMarginOverrides,
  tables,
  children,
}: {
  monthlyAllowanceCents: number;
  usdToEurRate: number;
  fxWarning: string | null;
  tierMargins: Record<AiQualityPreset, number>;
  modelMarginOverrides: MarginOverrides;
  tables: AiTariffTierTable[];
  children: React.ReactNode;
}) {
  const t = useTranslations("admin");
  const locale = useLocale();
  const router = useRouter();
  const [pending, startTransition] = React.useTransition();
  const [allowance, setAllowance] = React.useState(
    (monthlyAllowanceCents / 100).toString(),
  );
  const [fxRate, setFxRate] = React.useState(String(usdToEurRate));
  const [margins, setMargins] = React.useState<Record<AiQualityPreset, string>>({
    cheapest: String(tierMargins.cheapest),
    balanced: String(tierMargins.balanced),
    best: String(tierMargins.best),
  });
  const [lines, setLines] = React.useState<LineDrafts>(() =>
    linesFromOverrides(modelMarginOverrides),
  );
  const [headerFocus, setHeaderFocus] = React.useState<AiQualityPreset | null>(null);
  const [message, setMessage] = React.useState<{
    tone: "ok" | "error";
    text: string;
  } | null>(null);

  const setTierMargin = (preset: AiQualityPreset, next: string) => {
    setMargins((current) => ({ ...current, [preset]: next }));
    setLines((current) => ({ ...current, [preset]: {} }));
  };

  const setLineMargin = (preset: AiQualityPreset, slug: string, next: string) => {
    setLines((current) => ({
      ...current,
      [preset]: { ...current[preset], [slug]: next },
    }));
  };

  const commitLineMargin = (preset: AiQualityPreset, slug: string) => {
    setLines((current) => {
      const raw = current[preset][slug];
      if (raw == null) return current;
      const tierValue = Number(margins[preset]);
      const lineValue = Number(raw);
      if (
        raw.trim() === "" ||
        (Number.isFinite(tierValue) && Number.isFinite(lineValue) && lineValue === tierValue)
      ) {
        const bucket = { ...current[preset] };
        delete bucket[slug];
        return { ...current, [preset]: bucket };
      }
      return current;
    });
  };

  const save = () => {
    startTransition(async () => {
      setMessage(null);
      const tierPayload = {
        cheapest: Number(margins.cheapest),
        balanced: Number(margins.balanced),
        best: Number(margins.best),
      };
      const overrides: MarginOverrides = {};
      for (const preset of AI_QUALITY_PRESETS) {
        const bucket: Record<string, number> = {};
        for (const [slug, raw] of Object.entries(lines[preset])) {
          bucket[slug] = Number(raw);
        }
        if (Object.keys(bucket).length > 0) overrides[preset] = bucket;
      }
      const result = await updatePlatformAiBillingSettingsAction({
        monthlyAllowanceEuros: Number(allowance),
        usdToEurRate: Number(fxRate),
        tierMargins: tierPayload,
        modelMarginOverrides: overrides,
      });
      if (result.ok) {
        setMessage({ tone: "ok", text: t("aiCreditsSaved") });
        router.refresh();
      } else {
        setMessage({ tone: "error", text: result.error });
      }
    });
  };

  const value: AiBillingUiState = {
    allowance,
    setAllowance,
    fxRate,
    setFxRate,
    margins,
    lines,
    headerFocus,
    setHeaderFocus,
    setTierMargin,
    setLineMargin,
    commitLineMargin,
    save,
    pending,
    message,
    fxWarning,
    tables,
    fx: Number(fxRate),
    locale,
    t,
  };

  return (
    <AiBillingUiContext.Provider value={value}>{children}</AiBillingUiContext.Provider>
  );
}

/** Allowance + FX card (half-width slot on the pricing page). */
export function PlatformAiCreditsCard() {
  const {
    allowance,
    setAllowance,
    fxRate,
    setFxRate,
    fxWarning,
    save,
    pending,
    message,
    t,
  } = useAiBillingUi();

  return (
    <section aria-labelledby="ai-credits-heading" className="platform-admin-section">
      <h2
        id="ai-credits-heading"
        className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]"
      >
        {t("aiCreditsBilling")}
      </h2>
      <div className="flex flex-col gap-[length:var(--space-5)] rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] px-[length:var(--space-6)] py-[length:var(--space-5)]">
        <div>
          <p className="text-[length:var(--text-sm)] font-medium text-[var(--fg-1)]">
            {t("aiCreditsTitle")}
          </p>
          <p className="mt-[length:var(--space-1)] text-[length:var(--text-xs)] leading-[var(--lh-normal)] text-[var(--fg-3)]">
            {t("aiCreditsHelp")}
          </p>
        </div>

        {fxWarning ? (
          <p className="rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[color-mix(in_oklch,var(--accent)_8%,transparent)] px-3 py-2 text-[length:var(--text-xs)] text-[var(--fg-2)]">
            {fxWarning}
          </p>
        ) : null}

        <div className="grid gap-[length:var(--space-4)] sm:grid-cols-2">
          <div className="flex flex-col gap-[length:var(--space-2)]">
            <Label htmlFor="ai-allowance">{t("aiCreditsAllowance")}</Label>
            <Input
              id="ai-allowance"
              type="number"
              min={0}
              step={0.5}
              value={allowance}
              onChange={(event) => setAllowance(event.target.value)}
              className="font-mono tabular-nums"
            />
          </div>
          <div className="flex flex-col gap-[length:var(--space-2)]">
            <Label htmlFor="ai-fx">{t("aiCreditsFx")}</Label>
            <Input
              id="ai-fx"
              type="number"
              min={0}
              step={0.001}
              value={fxRate}
              onChange={(event) => setFxRate(event.target.value)}
              className="font-mono tabular-nums"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-[length:var(--space-4)]">
          <Button type="button" disabled={pending} onClick={save}>
            {pending ? t("pricingSaving") : t("aiCreditsSave")}
          </Button>
          {message ? (
            <p
              className={
                message.tone === "error"
                  ? "text-[length:var(--text-sm)] text-destructive"
                  : "text-[length:var(--text-sm)] text-[var(--fg-3)]"
              }
              role={message.tone === "error" ? "alert" : "status"}
            >
              {message.text}
            </p>
          ) : null}
        </div>
      </div>
    </section>
  );
}

/** Model tariff tables + save — full-width section below the top cards. */
export function PlatformAiTariffSection() {
  const {
    margins,
    lines,
    headerFocus,
    setHeaderFocus,
    setTierMargin,
    setLineMargin,
    commitLineMargin,
    save,
    pending,
    message,
    tables,
    fx,
    locale,
    t,
  } = useAiBillingUi();

  return (
    <section
      aria-labelledby="ai-tariff-heading"
      className="platform-admin-section flex flex-col gap-[length:var(--space-5)]"
    >
      <div>
        <h2
          id="ai-tariff-heading"
          className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]"
        >
          {t("aiCreditsTariff")}
        </h2>
        <p className="mt-1 max-w-[70ch] text-[length:var(--text-xs)] text-[var(--fg-3)]">
          {t("aiCreditsTariffHelp")}
        </p>
      </div>

      {tables.map((table) => {
        const custom = Object.keys(lines[table.preset]).length > 0;
        const tierMargin = Number(margins[table.preset]);
        return (
          <div
            key={table.preset}
            className="overflow-x-auto rounded-[length:var(--radius-sm)] border border-[var(--border-1)]"
          >
            <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[var(--border-1)] bg-[var(--surface-1)] px-3 py-3">
              <div>
                <h3 className="text-[length:var(--text-sm)] font-semibold text-[var(--fg-1)]">
                  {t(TIER_LABEL_KEY[table.preset])}
                </h3>
                <p className="mt-1 text-[length:var(--text-xs)] text-[var(--fg-4)]">
                  {t("aiCreditsTierMarginHint")}
                </p>
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor={`tier-margin-${table.preset}`}>
                  {t("aiCreditsTierMargin")}
                </Label>
                <Input
                  id={`tier-margin-${table.preset}`}
                  inputMode="decimal"
                  value={
                    custom && headerFocus !== table.preset
                      ? t("aiCreditsCustom")
                      : margins[table.preset]
                  }
                  onFocus={() => setHeaderFocus(table.preset)}
                  onBlur={() => setHeaderFocus(null)}
                  onChange={(event) => {
                    const next = event.target.value;
                    if (next === t("aiCreditsCustom")) return;
                    setTierMargin(table.preset, next);
                  }}
                  className="w-28 font-mono tabular-nums"
                />
              </div>
            </div>
            <table className="w-full text-[length:var(--text-xs)]">
              <thead>
                <tr className="border-b border-[var(--border-1)] text-left text-[var(--fg-3)]">
                  <th className="px-3 py-2 font-medium">{t("aiCreditsColModel")}</th>
                  <th className="px-3 py-2 font-medium">{t("aiCreditsColTasks")}</th>
                  <th className="px-3 py-2 text-right font-medium">{t("aiCreditsColListIn")}</th>
                  <th className="px-3 py-2 text-right font-medium">{t("aiCreditsColListOut")}</th>
                  <th className="px-3 py-2 text-right font-medium">{t("aiCreditsColMargin")}</th>
                  <th className="px-3 py-2 text-right font-medium">
                    {t("aiCreditsColCustomerIn")}
                  </th>
                  <th className="px-3 py-2 text-right font-medium">
                    {t("aiCreditsColCustomerOut")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {table.rows.map((row) => {
                  const hasLine = Object.prototype.hasOwnProperty.call(
                    lines[table.preset],
                    row.slug,
                  );
                  const raw = hasLine
                    ? lines[table.preset][row.slug]
                    : margins[table.preset];
                  const margin = Number(raw);
                  const priced =
                    Number.isFinite(fx) &&
                    fx > 0 &&
                    Number.isFinite(margin) &&
                    Number.isFinite(tierMargin);
                  return (
                    <tr
                      key={row.slug}
                      className="border-b border-[var(--border-1)] last:border-b-0"
                    >
                      <td className="px-3 py-1.5 font-mono text-[var(--fg-2)]">{row.slug}</td>
                      <td className="px-3 py-1.5 text-[var(--fg-3)]">
                        {row.tasks.map((task) => t(TASK_LABEL_KEY[task])).join(", ")}
                      </td>
                      <td className="px-3 py-1.5 text-right tabular-nums">
                        {formatUsd(row.listInUsd)}
                      </td>
                      <td className="px-3 py-1.5 text-right tabular-nums">
                        {formatUsd(row.listOutUsd)}
                      </td>
                      <td className="px-3 py-1.5 text-right">
                        <Input
                          aria-label={`${row.slug} ${t("aiCreditsColMargin")}`}
                          type="number"
                          min={0}
                          max={500}
                          step={1}
                          value={raw}
                          onChange={(event) =>
                            setLineMargin(table.preset, row.slug, event.target.value)
                          }
                          onBlur={() => commitLineMargin(table.preset, row.slug)}
                          className="ml-auto w-24 font-mono tabular-nums"
                        />
                      </td>
                      <td className="px-3 py-1.5 text-right tabular-nums">
                        {priced
                          ? formatEur(customerEur(row.listInUsd, fx, margin), locale)
                          : "—"}
                      </td>
                      <td className="px-3 py-1.5 text-right font-medium tabular-nums">
                        {priced
                          ? formatEur(customerEur(row.listOutUsd, fx, margin), locale)
                          : "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        );
      })}

      <div className="flex flex-wrap items-center gap-[length:var(--space-4)]">
        <Button type="button" disabled={pending} onClick={save}>
          {pending ? t("pricingSaving") : t("aiCreditsSave")}
        </Button>
        {message ? (
          <p
            className={
              message.tone === "error"
                ? "text-[length:var(--text-sm)] text-destructive"
                : "text-[length:var(--text-sm)] text-[var(--fg-3)]"
            }
            role={message.tone === "error" ? "alert" : "status"}
          >
            {message.text}
          </p>
        ) : null}
      </div>
    </section>
  );
}
