/**
 * Ostrata CRM OS stub — AI credit wallet gates are neutralized (unlimited).
 */
import {
  resolveTokenCounts,
  type AiUsageCounts,
  type PilotAiCallSite,
} from "@/lib/ai/record-ai-usage";

export type OrganizationAiWalletState = {
  allowanceMicrocents: number;
  purchasedMicrocents: number;
  creditPeriod: string;
  presetLocked: boolean;
};

function unlimitedWallet(): OrganizationAiWalletState {
  return {
    allowanceMicrocents: Number.MAX_SAFE_INTEGER,
    purchasedMicrocents: 0,
    creditPeriod: new Date().toISOString().slice(0, 7),
    presetLocked: false,
  };
}

/**
 * Self-hosted: return a synthetic unlimited wallet (no RPC / billing).
 */
export async function ensureOrganizationAiWallet(
  _organizationId: string,
): Promise<OrganizationAiWalletState | null> {
  return unlimitedWallet();
}

export type AiCreditGateResult =
  | { ok: true; wallet: OrganizationAiWalletState | null }
  | { ok: false; reason: "credits_exhausted"; wallet: OrganizationAiWalletState };

export async function checkOrganizationAiCredits(
  _organizationId: string,
): Promise<AiCreditGateResult> {
  return { ok: true, wallet: null };
}

/** Self-hosted: debit is a no-op (credits are not metered). */
export async function debitOrganizationAiCredits(input: {
  organizationId: string;
  callSite: PilotAiCallSite;
  modelId: string | null | undefined;
  qualityPreset?: string | null;
  usage?: AiUsageCounts | null;
  promptText?: string;
  completionText?: string;
}): Promise<void> {
  try {
    const { inputTokens, outputTokens } = resolveTokenCounts(input);
    if (inputTokens === 0 && outputTokens === 0) return;
    // Optional trace only — no wallet mutation.
    if (process.env.NODE_ENV === "development") {
      console.debug("[ai-credits] debit skipped (self-hosted)", {
        organizationId: input.organizationId,
        callSite: input.callSite,
        inputTokens,
        outputTokens,
      });
    }
  } catch {
    // never throw
  }
}

export type OrganizationAiWalletSummary = {
  available: boolean;
  allowanceMicrocents: number;
  purchasedMicrocents: number;
  purchasedSpentMicrocents: number;
  monthlyAllowanceCents: number;
  platformMonthlyAllowanceCents: number;
  monthlyAllowanceEntitled: boolean;
  creditPeriod: string | null;
  presetLocked: boolean;
};

export async function getOrganizationAiWalletSummary(
  _organizationId: string,
): Promise<OrganizationAiWalletSummary> {
  const wallet = unlimitedWallet();
  return {
    available: true,
    allowanceMicrocents: wallet.allowanceMicrocents,
    purchasedMicrocents: wallet.purchasedMicrocents,
    purchasedSpentMicrocents: 0,
    monthlyAllowanceCents: 0,
    platformMonthlyAllowanceCents: 0,
    monthlyAllowanceEntitled: true,
    creditPeriod: wallet.creditPeriod,
    presetLocked: false,
  };
}

export function microcentsToCents(microcents: number): number {
  return Math.round(microcents / 10_000);
}
