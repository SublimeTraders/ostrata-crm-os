/** Normalized phone digits for duplicate matching. */
export function normalizePhoneForMatch(value: string): string {
  const digits = value.replace(/\D/g, "");
  if (digits.length >= 10) {
    return digits.slice(-10);
  }
  return digits;
}

export function normalizeNameForMatch(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

export function normalizeEmailForMatch(value: string): string {
  return value.trim().toLowerCase();
}
