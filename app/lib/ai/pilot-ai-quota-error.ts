/** True when the provider rejected the call for billing/quota reasons. */
export function isPilotAiQuotaError(error: unknown): boolean {
  const text =
    typeof error === "string"
      ? error
      : error instanceof Error
        ? `${error.message} ${"cause" in error && error.cause instanceof Error ? error.cause.message : ""}`
        : String(error ?? "");

  return /insufficient[_ ]?quota|insufficient[_ ]?funds|credit_balance_exhausted|no credits remaining|exceeded your current quota|billing_hard_limit|rate_limit_exceeded.*quota|payment required/i.test(
    text,
  );
}
