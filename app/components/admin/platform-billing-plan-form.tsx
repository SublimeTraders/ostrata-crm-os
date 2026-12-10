"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";

import { updatePlatformBillingPlanAction } from "@/app/[locale]/admin/billing-actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatMoneyCents, yearlyUnitAmountCents } from "@/lib/billing/pricing";

type PlatformBillingPlanFormProps = {
  monthlyAmountCents: number;
  yearlyDiscountPercent: number;
  stripeProductId: string | null;
  stripePriceMonthlyId: string | null;
  stripePriceYearlyId: string | null;
  stripePricesSyncedAt: string | null;
};

function formatSyncedAt(iso: string, locale: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return new Intl.DateTimeFormat(locale === "fr" ? "fr-FR" : "en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export function PlatformBillingPlanForm({
  monthlyAmountCents,
  yearlyDiscountPercent,
  stripeProductId: initialProductId,
  stripePriceMonthlyId: initialMonthlyId,
  stripePriceYearlyId: initialYearlyId,
  stripePricesSyncedAt: initialSyncedAt,
}: PlatformBillingPlanFormProps) {
  const t = useTranslations("admin");
  const locale = useLocale();
  const [monthlyEuros, setMonthlyEuros] = React.useState(
    (monthlyAmountCents / 100).toFixed(2),
  );
  const [discount, setDiscount] = React.useState(String(yearlyDiscountPercent));
  const [error, setError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState<string | null>(null);
  const [syncedAt, setSyncedAt] = React.useState(initialSyncedAt);
  const [stripeProductId, setStripeProductId] = React.useState(initialProductId);
  const [stripePriceMonthlyId, setStripePriceMonthlyId] = React.useState(initialMonthlyId);
  const [stripePriceYearlyId, setStripePriceYearlyId] = React.useState(initialYearlyId);
  const [pending, startTransition] = React.useTransition();

  React.useEffect(() => {
    setSyncedAt(initialSyncedAt);
    setStripeProductId(initialProductId);
    setStripePriceMonthlyId(initialMonthlyId);
    setStripePriceYearlyId(initialYearlyId);
  }, [initialSyncedAt, initialProductId, initialMonthlyId, initialYearlyId]);

  const previewYearly = yearlyUnitAmountCents(
    Math.round(Number(monthlyEuros) * 100) || monthlyAmountCents,
    Math.round(Number(discount)) || yearlyDiscountPercent,
  );

  return (
    <form
      className="flex h-full min-h-0 flex-1 flex-col gap-[length:var(--space-5)] rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] px-[length:var(--space-6)] py-[length:var(--space-5)]"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        setSuccess(null);
        startTransition(async () => {
          const result = await updatePlatformBillingPlanAction({
            monthlyAmountEuros: Number(monthlyEuros),
            yearlyDiscountPercent: Number(discount),
          });
          if (!result.ok) {
            setError(result.error);
            return;
          }
          setSyncedAt(result.syncedAt);
          setStripeProductId(result.stripeProductId);
          setStripePriceMonthlyId(result.stripePriceMonthlyId);
          setStripePriceYearlyId(result.stripePriceYearlyId);
          setSuccess(t("pricingSyncSuccess"));
        });
      }}
    >
      <div>
        <p className="text-[length:var(--text-sm)] font-medium text-[var(--fg-1)]">
          {t("seatPricingTitle")}
        </p>
        <p className="mt-[length:var(--space-1)] max-w-[60ch] text-[length:var(--text-xs)] leading-[var(--lh-normal)] text-[var(--fg-3)]">
          {t("seatPricingHelp")}
        </p>
      </div>

      <div className="grid gap-[length:var(--space-4)] sm:grid-cols-2">
        <div className="flex flex-col gap-[length:var(--space-2)]">
          <Label htmlFor="seat-monthly">{t("monthlyPerSeat")}</Label>
          <Input
            id="seat-monthly"
            type="number"
            min={1}
            step="0.01"
            value={monthlyEuros}
            onChange={(e) => setMonthlyEuros(e.target.value)}
            required
          />
        </div>
        <div className="flex flex-col gap-[length:var(--space-2)]">
          <Label htmlFor="yearly-discount">{t("yearlyDiscount")}</Label>
          <Input
            id="yearly-discount"
            type="number"
            min={0}
            max={90}
            step={1}
            value={discount}
            onChange={(e) => setDiscount(e.target.value)}
            required
          />
        </div>
      </div>

      <p className="text-[length:var(--text-xs)] text-[var(--fg-3)]">
        {t("yearlyPrepaid", {
          amount: formatMoneyCents(previewYearly, "eur", locale),
        })}
      </p>

      <p className="text-[length:var(--text-xs)] text-[var(--fg-3)]">
        {syncedAt
          ? t("lastStripeSync", { when: formatSyncedAt(syncedAt, locale) })
          : t("neverSyncedToStripe")}
      </p>

      {(stripeProductId || stripePriceMonthlyId) && (
        <p className="font-mono text-[length:var(--text-2xs)] text-[var(--fg-3)]">
          Product {stripeProductId ?? "—"} · Monthly {stripePriceMonthlyId ?? "—"} · Yearly{" "}
          {stripePriceYearlyId ?? "—"}
        </p>
      )}

      {error ? (
        <p className="text-[length:var(--text-xs)] text-destructive" role="alert">
          {error}
        </p>
      ) : null}

      {success ? (
        <p
          role="status"
          className="rounded-[length:var(--radius-sm)] border border-[color-mix(in_oklch,var(--success)_45%,var(--border-1))] bg-[color-mix(in_oklch,var(--success)_10%,var(--surface-2))] px-[length:var(--space-3)] py-[length:var(--space-3)] text-[length:var(--text-sm)] leading-[var(--lh-normal)] text-[var(--success)]"
        >
          {success}
        </p>
      ) : null}

      <div className="mt-auto">
        <Button type="submit" disabled={pending}>
          {pending ? t("pricingSaving") : t("pricingSaveSync")}
        </Button>
      </div>
    </form>
  );
}
