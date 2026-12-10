/** Map Supabase Auth MFA enroll errors to auth.mfa.errors translation keys. */
export function mapMfaEnrollErrorKey(
  message: string | null | undefined,
): "totpEnrollDisabled" | "totpVerifyDisabled" | "factorAlreadyExists" | null {
  if (!message) {
    return null;
  }
  const lower = message.toLowerCase();
  if (lower.includes("enroll is disabled for totp")) {
    return "totpEnrollDisabled";
  }
  if (lower.includes("verification is disabled for totp")) {
    return "totpVerifyDisabled";
  }
  if (lower.includes("already exists")) {
    return "factorAlreadyExists";
  }
  return null;
}
