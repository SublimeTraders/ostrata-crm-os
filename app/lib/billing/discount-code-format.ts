/** Client-safe promo code format helpers (no server imports). OS stub keeps pure validators. */

const CODE_RE = /^[A-Z0-9-]{3,32}$/;

export function normalizeDiscountCode(raw: string): string {
  return raw.trim().toUpperCase();
}

export function isValidDiscountCodeFormat(code: string): boolean {
  return CODE_RE.test(code);
}
