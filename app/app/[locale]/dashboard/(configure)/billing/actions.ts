/**
 * OSS stub: Billing actions removed from public mirror
 * @proprietary
 */
"use server";

export async function createBillingCheckoutAction() {
  return { ok: false, error: "Billing checkout not available in OSS mirror" };
}

export async function createOnboardingCheckoutAction() {
  return { ok: false, error: "Onboarding checkout not available in OSS mirror" };
}
