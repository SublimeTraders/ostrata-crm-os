/**
 * Ostrata CRM OS stub — public pricing promo deep-links are not shipped.
 */
import type { AppLocale } from "@/i18n/config";

export function discountCodePricingPath(
  _code: string,
  _locale: AppLocale,
): string | null {
  return null;
}

export function discountCodePricingUrl(
  _code: string,
  _locale: AppLocale,
  _origin: string | null | undefined,
): string | null {
  return null;
}
