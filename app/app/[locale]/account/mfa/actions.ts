"use server";

import { redirect } from "next/navigation";

import { listTotpFactors } from "@/lib/auth/mfa";
import { resolveSafeNextPath } from "@/lib/auth/safe-next-url";
import { createActionClient } from "@/lib/supabase/server-action";

export type MfaActionState = {
  error?: "invalid_code" | "verify_failed" | "no_factor";
};

function readCode(formData: FormData): string {
  return String(formData.get("code") ?? "").trim();
}

function readNextPath(formData: FormData): string {
  return resolveSafeNextPath(String(formData.get("next") ?? "")) ?? "/dashboard/operations";
}

/** Complete first-time TOTP enrollment (challenge + verify → AAL2). */
export async function verifyTotpEnrollmentAction(
  _prevState: MfaActionState,
  formData: FormData,
): Promise<MfaActionState> {
  const factorId = String(formData.get("factorId") ?? "").trim();
  const code = readCode(formData);
  const nextPath = readNextPath(formData);

  if (!factorId || !/^\d{6}$/.test(code)) {
    return { error: "invalid_code" };
  }

  const supabase = await createActionClient();
  const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({
    factorId,
  });

  if (challengeError || !challenge) {
    return { error: "verify_failed" };
  }

  const { error: verifyError } = await supabase.auth.mfa.verify({
    factorId,
    challengeId: challenge.id,
    code,
  });

  if (verifyError) {
    return { error: "invalid_code" };
  }

  await supabase.auth.refreshSession();
  redirect(nextPath);
}

/** Verify an existing TOTP factor for this session (returning admin login). */
export async function verifyTotpChallengeAction(
  _prevState: MfaActionState,
  formData: FormData,
): Promise<MfaActionState> {
  const code = readCode(formData);
  const nextPath = readNextPath(formData);

  if (!/^\d{6}$/.test(code)) {
    return { error: "invalid_code" };
  }

  const supabase = await createActionClient();
  const factors = await listTotpFactors(supabase);
  const totp = factors.find((factor) => factor.status === "verified");

  if (!totp) {
    return { error: "no_factor" };
  }

  const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({
    factorId: totp.id,
  });

  if (challengeError || !challenge) {
    return { error: "verify_failed" };
  }

  const { error: verifyError } = await supabase.auth.mfa.verify({
    factorId: totp.id,
    challengeId: challenge.id,
    code,
  });

  if (verifyError) {
    return { error: "invalid_code" };
  }

  await supabase.auth.refreshSession();
  redirect(nextPath);
}
