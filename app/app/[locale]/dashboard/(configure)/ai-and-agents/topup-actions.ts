/**
 * OSS stub: AI credit top-up actions removed from public mirror
 * @proprietary
 */
"use server";

export async function confirmAiCreditTopupAction(_sessionId: string) {
  return { ok: false, error: "AI credit top-up not available in OSS mirror", credited: false };
}

export async function getAiWalletSummaryAction() {
  return {
    ok: true,
    allowanceMicrocents: 0,
    purchasedMicrocents: 0,
    purchasedSpentMicrocents: 0,
    monthlyAllowanceCents: 0,
    monthlyAllowanceEntitled: false,
    platformMonthlyAllowanceCents: 0,
  };
}
