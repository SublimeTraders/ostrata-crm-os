import { cookies } from "next/headers";

import type { BillingInterval } from "@/lib/billing/pricing";
import { SEAT_QTY_MAX, SEAT_QTY_MIN } from "@/lib/billing/pricing";
import {
  isValidDiscountCodeFormat,
  normalizeDiscountCode,
} from "@/lib/billing/discount-code-format";

export const BILLING_INTENT_COOKIE = "ostrata_billing_intent";

export type BillingIntentSource = "pricing" | "onboarding";

export type BillingIntent = {
  quantity: number;
  interval: BillingInterval;
  /** Where seats were last chosen — pricing visitors skip re-asking on onboarding. */
  source?: BillingIntentSource;
  /** Optional promo code applied on the pricing page. */
  promotionCode?: string;
};

function parseIntent(raw: string | undefined): BillingIntent | null {
  if (!raw) {
    return null;
  }
  try {
    const parsed = JSON.parse(raw) as {
      quantity?: unknown;
      interval?: unknown;
      source?: unknown;
      promotionCode?: unknown;
    };
    const quantity = Number(parsed.quantity);
    const interval = parsed.interval;
    if (
      !Number.isInteger(quantity) ||
      quantity < SEAT_QTY_MIN ||
      quantity > SEAT_QTY_MAX ||
      (interval !== "month" && interval !== "year")
    ) {
      return null;
    }
    const source =
      parsed.source === "pricing" || parsed.source === "onboarding"
        ? parsed.source
        : undefined;
    let promotionCode: string | undefined;
    if (typeof parsed.promotionCode === "string") {
      const normalized = normalizeDiscountCode(parsed.promotionCode);
      if (isValidDiscountCodeFormat(normalized)) {
        promotionCode = normalized;
      }
    }
    return { quantity, interval, source, ...(promotionCode ? { promotionCode } : {}) };
  } catch {
    return null;
  }
}

export async function readBillingIntent(): Promise<BillingIntent> {
  const jar = await cookies();
  return parseIntent(jar.get(BILLING_INTENT_COOKIE)?.value) ?? {
    quantity: 1,
    interval: "year",
  };
}

const BILLING_INTENT_COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: "lax" as const,
  path: "/",
  maxAge: 60 * 60 * 24 * 7,
};

export async function writeBillingIntent(intent: BillingIntent): Promise<void> {
  const jar = await cookies();
  jar.set(
    BILLING_INTENT_COOKIE,
    billingIntentCookieValue(intent),
    BILLING_INTENT_COOKIE_OPTIONS,
  );
}

export async function clearBillingIntent(): Promise<void> {
  const jar = await cookies();
  jar.delete(BILLING_INTENT_COOKIE);
}

export function billingIntentCookieValue(intent: BillingIntent): string {
  return JSON.stringify({
    quantity: intent.quantity,
    interval: intent.interval,
    ...(intent.source ? { source: intent.source } : {}),
    ...(intent.promotionCode
      ? { promotionCode: normalizeDiscountCode(intent.promotionCode) }
      : {}),
  });
}
