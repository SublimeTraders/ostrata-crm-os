"use client";

import * as React from "react";
import { useTranslations } from "next-intl";

import { submitCreateOrganization } from "@/app/[locale]/onboarding/actions";
import { SeatQuantityPicker } from "@/components/billing/seat-quantity-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { BillingInterval } from "@/lib/billing/pricing";
import { cn } from "@/lib/utils";

type CreateWorkspaceFormProps = {
  errorMessage: string | null;
  initialQuantity: number;
  initialInterval: BillingInterval;
  /** Seats already chosen on /pricing — show summary, not a second full picker. */
  seatsFromPricing: boolean;
};

export function CreateWorkspaceForm({
  errorMessage,
  initialQuantity,
  initialInterval,
  seatsFromPricing,
}: CreateWorkspaceFormProps) {
  const t = useTranslations("onboarding");
  const tBilling = useTranslations("billing");
  const tPricing = useTranslations("pricing");
  const showSeatStep = seatsFromPricing;
  const [quantity, setQuantity] = React.useState(
    showSeatStep ? initialQuantity : 1,
  );
  const [interval, setInterval] = React.useState<BillingInterval>(
    showSeatStep ? initialInterval : "month",
  );
  const [editingSeats, setEditingSeats] = React.useState(false);

  const periodLabel =
    interval === "month" ? tBilling("intervalMonthly") : tBilling("intervalYearly");

  return (
    <form
      action={submitCreateOrganization}
      className="flex flex-col gap-[length:var(--space-6)]"
    >
      {errorMessage ? (
        <div
          role="alert"
          className="rounded-[length:var(--radius-sm)] border border-[color-mix(in_oklch,var(--danger)_45%,var(--border-1))] bg-[color-mix(in_oklch,var(--danger)_10%,var(--surface-2))] px-[length:var(--space-3)] py-[length:var(--space-3)] text-[length:var(--text-sm)] leading-[var(--lh-normal)] text-[var(--danger)]"
        >
          {errorMessage}
        </div>
      ) : null}

      {showSeatStep ? (
        <>
          <input type="hidden" name="quantity" value={quantity} />
          <input type="hidden" name="interval" value={interval} />

          <div className="flex flex-col gap-[length:var(--space-3)]">
            <p className="text-[length:var(--text-xs)] font-medium uppercase tracking-[var(--tracking-caps)] text-[var(--fg-3)]">
              {t("stepSeats")}
            </p>

            {!editingSeats ? (
              <div className="flex flex-col gap-[length:var(--space-2)] rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-2)] px-[length:var(--space-4)] py-[length:var(--space-3)]">
                <p className="text-[length:var(--text-sm)] text-[var(--fg-1)]">
                  {t("seatsFromPricingSummary", {
                    count: quantity,
                    period: periodLabel.toLowerCase(),
                  })}
                </p>
                <p className="text-[length:var(--text-xs)] text-[var(--fg-3)]">
                  {tPricing("reassurePayNow")}
                </p>
                <button
                  type="button"
                  onClick={() => setEditingSeats(true)}
                  className="self-start text-[length:var(--text-xs)] font-medium text-[var(--accent)] underline-offset-2 hover:underline"
                >
                  {t("changeSeats")}
                </button>
              </div>
            ) : (
              <>
                <SeatQuantityPicker
                  value={quantity}
                  onChange={setQuantity}
                  label={tBilling("quantity")}
                />
                <div
                  className="grid grid-cols-2 gap-[length:var(--space-2)]"
                  role="group"
                  aria-label={tBilling("interval")}
                >
                  <button
                    type="button"
                    onClick={() => setInterval("month")}
                    className={cn(
                      "rounded-[length:var(--radius-sm)] border px-[length:var(--space-3)] py-[length:var(--space-2)] text-[length:var(--text-sm)] font-medium transition-colors",
                      interval === "month"
                        ? "border-[var(--accent)] bg-[color-mix(in_oklch,var(--accent)_12%,var(--surface-2))] text-[var(--fg-1)]"
                        : "border-[var(--border-1)] bg-[var(--surface-2)] text-[var(--fg-3)] hover:border-[var(--border-2)]",
                    )}
                  >
                    {tBilling("intervalMonthly")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setInterval("year")}
                    className={cn(
                      "rounded-[length:var(--radius-sm)] border px-[length:var(--space-3)] py-[length:var(--space-2)] text-[length:var(--text-sm)] font-medium transition-colors",
                      interval === "year"
                        ? "border-[var(--accent)] bg-[color-mix(in_oklch,var(--accent)_12%,var(--surface-2))] text-[var(--fg-1)]"
                        : "border-[var(--border-1)] bg-[var(--surface-2)] text-[var(--fg-3)] hover:border-[var(--border-2)]",
                    )}
                  >
                    {tBilling("intervalYearly")}
                  </button>
                </div>
                <p className="text-[length:var(--text-xs)] text-[var(--fg-3)]">
                  {tPricing("reassurePayNow")}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setQuantity(initialQuantity);
                    setInterval(initialInterval);
                    setEditingSeats(false);
                  }}
                  className="self-start text-[length:var(--text-xs)] text-[var(--fg-3)] underline-offset-2 hover:underline"
                >
                  {t("keepPricingSeats")}
                </button>
              </>
            )}
          </div>
        </>
      ) : (
        <>
          <input type="hidden" name="quantity" value={1} />
          <input type="hidden" name="interval" value="month" />
        </>
      )}

      <div className="flex flex-col gap-[length:var(--space-2)]">
        {showSeatStep ? (
          <p className="text-[length:var(--text-xs)] font-medium uppercase tracking-[var(--tracking-caps)] text-[var(--fg-3)]">
            {t("stepWorkspace")}
          </p>
        ) : null}
        <Label htmlFor="workspace-name">{t("workspaceNameLabel")}</Label>
        <Input
          id="workspace-name"
          name="name"
          type="text"
          autoComplete="organization"
          required
          maxLength={120}
          placeholder={t("workspaceNamePlaceholder")}
          className="h-10 text-[length:var(--text-md)]"
        />
      </div>

      <div className="pt-[length:var(--space-1)]">
        <Button type="submit" size="lg" className="h-10 w-full">
          {showSeatStep ? t("continueToPayment") : t("continueToTrial")}
        </Button>
      </div>
    </form>
  );
}
