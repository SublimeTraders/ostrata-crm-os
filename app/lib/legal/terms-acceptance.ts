/** Bump when material Terms changes require re-acceptance for new signups. */
export const TERMS_ACCEPTANCE_VERSION = "2026-08-10";

export const TERMS_ACCEPTED_AT_METADATA = "terms_accepted_at";
export const TERMS_ACCEPTED_VERSION_METADATA = "terms_accepted_version";

export function formAcceptedTerms(formData: FormData): boolean {
  const raw = formData.get("acceptTerms");
  if (typeof raw !== "string") return false;
  const value = raw.trim().toLowerCase();
  return value === "on" || value === "1" || value === "true" || value === "yes";
}

export function termsAcceptanceMetadata(acceptedAt = new Date()): Record<string, string> {
  return {
    [TERMS_ACCEPTED_AT_METADATA]: acceptedAt.toISOString(),
    [TERMS_ACCEPTED_VERSION_METADATA]: TERMS_ACCEPTANCE_VERSION,
  };
}
