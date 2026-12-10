/**
 * OSS stub: Billing intent clearing removed from public mirror
 * @proprietary
 */
"use server";

export async function clearBillingIntentAction() {
  return { ok: false, error: "Billing intent management not available in OSS mirror" };
}
