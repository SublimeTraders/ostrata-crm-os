/**
 * OSS stub: Communications admin actions removed from public mirror
 * @proprietary
 */
"use server";

export async function sendTestPaidWelcomeEmailAction(_email: string) {
  return { ok: false, error: "Email admin not available in OSS mirror" };
}

export async function setPlatformEmailEnabledAction(_params: { type: string; enabled: boolean }) {
  return { ok: false, error: "Email admin not available in OSS mirror" };
}
