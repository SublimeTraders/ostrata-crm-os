import type { SupabaseClient } from "@supabase/supabase-js";

export const POST_AUTH_ONBOARDING_PATH = "/onboarding" as const;
/** Self-serve Stripe card step — multi-seat / promo / post-suspend pay. */
export const POST_AUTH_PAYMENT_PATH = "/onboarding/payment" as const;
/** Post-create Free vs PRO choice (workspace already provisioned on Free). */
export const POST_AUTH_PLANS_PATH = "/onboarding/plans" as const;
export const POST_AUTH_SETUP_PATH = "/dashboard/settings" as const;
export const POST_AUTH_APP_PATH = "/dashboard/operations" as const;

export type PostAuthRedirectPath =
  | typeof POST_AUTH_ONBOARDING_PATH
  | typeof POST_AUTH_APP_PATH;

export function isOnboardingPaymentPath(logicalPath: string): boolean {
  return (
    logicalPath === POST_AUTH_PAYMENT_PATH ||
    logicalPath.startsWith(`${POST_AUTH_PAYMENT_PATH}/`)
  );
}

export function isOnboardingPlansPath(logicalPath: string): boolean {
  return (
    logicalPath === POST_AUTH_PLANS_PATH ||
    logicalPath.startsWith(`${POST_AUTH_PLANS_PATH}/`)
  );
}

/** Onboarding steps members may still visit (payment / plans). */
export function isOnboardingMemberAllowedPath(logicalPath: string): boolean {
  return isOnboardingPaymentPath(logicalPath) || isOnboardingPlansPath(logicalPath);
}

export async function hasWorkspaceMembership(
  supabase: SupabaseClient,
  userId: string,
): Promise<boolean> {
  const { data, error } = await supabase
    .from("organization_members")
    .select("organization_id")
    .eq("user_id", userId)
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error("[auth] organization_members lookup", error);
    return false;
  }

  return Boolean(data);
}

export async function resolvePostAuthRedirectPath(
  supabase: SupabaseClient,
  userId: string,
): Promise<PostAuthRedirectPath> {
  return (await hasWorkspaceMembership(supabase, userId))
    ? POST_AUTH_APP_PATH
    : POST_AUTH_ONBOARDING_PATH;
}
