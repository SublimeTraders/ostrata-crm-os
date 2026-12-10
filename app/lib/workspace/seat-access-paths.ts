import { toLogicalPathname } from "@/lib/i18n/marketing-slugs";

/**
 * Seat-gated product surfaces. Billing stays reachable so owners can pay.
 * Personal space stays open for profile / connections.
 * Client-safe (no next/headers).
 */
export function isSeatGateExemptPath(pathname: string): boolean {
  const logical = toLogicalPathname(pathname);
  return (
    logical === "/dashboard/billing" ||
    logical.startsWith("/dashboard/billing/") ||
    logical === "/dashboard/personal" ||
    logical.startsWith("/dashboard/personal/") ||
    logical === "/onboarding/payment" ||
    logical.startsWith("/onboarding/payment/") ||
    logical === "/onboarding/plans" ||
    logical.startsWith("/onboarding/plans/") ||
    // Legacy bookmark — page redirects to Operations.
    logical === "/onboarding/trial" ||
    logical.startsWith("/onboarding/trial/")
  );
}
