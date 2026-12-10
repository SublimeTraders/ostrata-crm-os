/** Billing is always EUR regardless of workspace CRM currency. */
export const BILLING_CURRENCY = "eur" as const;

export const SEAT_QTY_MIN = 1;
/** Max seats in one purchase (pricing signup or buy-more). Total pool is uncapped. */
export const SEAT_QTY_MAX = 50;

export const DEFAULT_SEAT_MONTHLY_AMOUNT_CENTS = 2900;
export const DEFAULT_YEARLY_DISCOUNT_PERCENT = 20;

/** Extended trial (card on file) — Stripe trial_period_days. */
export const TRIAL_PERIOD_DAYS = 30;
/** Basic trial (no card) — local billing_trial_end only. */
export const BASIC_TRIAL_PERIOD_DAYS = 7;
/** Days after suspend before hard-delete. */
export const TRIAL_DELETION_GRACE_DAYS = 7;
/** Reminder emails fire this many days before expiry / deletion. */
export const TRIAL_REMINDER_DAYS_BEFORE = 3;

/** Stripe SaaS tax code — Software as a service. */
export const OSTRATA_SEAT_TAX_CODE = "txcd_10103001";

/**
 * Standard FR VAT for display estimates (list prices are tax-exclusive).
 * Final tax still comes from Stripe Tax at checkout / invoice.
 */
export const DISPLAY_VAT_PERCENT = 20;

export type BillingInterval = "month" | "year";

/** How a promo interacts with yearly prepaid when interval is year. */
export type DiscountYearlyMode = "stack_platform" | "stack_custom" | "promo_only";

export type AppliedPromoYearly = {
  yearlyMode: DiscountYearlyMode;
  yearlyDiscountPercent: number | null;
};

/**
 * Effective yearly prepaid % used for display + checkout unit amount
 * before the Stripe coupon percent_off is applied.
 */
export function resolveYearlyDiscountPercent(input: {
  platformYearlyDiscountPercent: number;
  promo: AppliedPromoYearly | null | undefined;
}): number {
  const platform = Math.min(90, Math.max(0, Math.round(input.platformYearlyDiscountPercent)));
  if (!input.promo) return platform;
  if (input.promo.yearlyMode === "promo_only") return 0;
  if (input.promo.yearlyMode === "stack_custom") {
    const custom = input.promo.yearlyDiscountPercent;
    if (custom == null || !Number.isFinite(custom)) return platform;
    return Math.min(90, Math.max(0, Math.round(custom)));
  }
  return platform;
}

/** Apply display VAT to an excl.-VAT amount in cents. */
export function amountWithDisplayVatCents(amountExclVatCents: number): number {
  return Math.round((amountExclVatCents * (100 + DISPLAY_VAT_PERCENT)) / 100);
}

export function yearlyUnitAmountCents(
  monthlyAmountCents: number,
  yearlyDiscountPercent: number,
): number {
  const clampedDiscount = Math.min(90, Math.max(0, yearlyDiscountPercent));
  return Math.round((monthlyAmountCents * 12 * (100 - clampedDiscount)) / 100);
}

export function formatMoneyCents(
  amountCents: number,
  currency: string = BILLING_CURRENCY,
  locale = "en",
): string {
  return new Intl.NumberFormat(locale === "fr" ? "fr-FR" : "en-IE", {
    style: "currency",
    currency: currency.toUpperCase(),
    minimumFractionDigits: amountCents % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amountCents / 100);
}

export function seatSubtotalCents(input: {
  quantity: number;
  interval: BillingInterval;
  monthlyAmountCents: number;
  yearlyDiscountPercent: number;
}): number {
  // Pool totals are uncapped; clamp only invalid negatives / non-integers.
  const qty = Math.max(0, Math.round(input.quantity));
  if (input.interval === "month") {
    return qty * input.monthlyAmountCents;
  }
  return qty * yearlyUnitAmountCents(input.monthlyAmountCents, input.yearlyDiscountPercent);
}

export function applyPercentOffCents(
  amountCents: number,
  percentOff: number,
): number {
  const clamped = Math.min(100, Math.max(0, Math.round(percentOff)));
  return Math.round((amountCents * (100 - clamped)) / 100);
}

export function effectiveMonthlyCents(
  monthlyAmountCents: number,
  yearlyDiscountPercent: number,
  interval: BillingInterval,
): number {
  if (interval === "month") {
    return monthlyAmountCents;
  }
  return Math.round(
    yearlyUnitAmountCents(monthlyAmountCents, yearlyDiscountPercent) / 12,
  );
}
