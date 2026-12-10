import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";

import { resolveSafeNextPath } from "@/lib/auth/safe-next-url";
import { toLogicalPathname } from "@/lib/i18n/auth-paths";
import { getWorkspaceMfaRequired } from "@/lib/workspace/workspace-settings";

export type AalLevel = "aal1" | "aal2";

export const MFA_REQUIRED_MESSAGE = "MFA verification required";

export class MfaRequiredError extends Error {
  constructor(message = MFA_REQUIRED_MESSAGE) {
    super(message);
    this.name = "MfaRequiredError";
  }
}

export function isAal2(level: string | null | undefined): boolean {
  return level === "aal2";
}

export async function getMfaAssuranceLevel(supabase: SupabaseClient) {
  // Pass the JWT explicitly. The no-arg MFA AAL path calls getSession() and then
  // reads session.user.factors, which trips auth-js's insecure-cookie user warning
  // on every createServerClient request (admin/workspace gates).
  const {
    data: { session },
    error: sessionError,
  } = await supabase.auth.getSession();
  if (sessionError) {
    throw sessionError;
  }

  const jwt = session?.access_token;
  if (!jwt) {
    return {
      currentLevel: null,
      nextLevel: null,
      currentAuthenticationMethods: [],
    };
  }

  const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel(jwt);
  if (error) {
    throw error;
  }
  return data;
}

export async function listTotpFactors(supabase: SupabaseClient) {
  const { data, error } = await supabase.auth.mfa.listFactors();
  if (error) {
    throw error;
  }
  return data?.totp ?? [];
}

export function hasVerifiedTotpFactor(factors: { status: string }[]): boolean {
  return factors.some((factor) => factor.status === "verified");
}

type Aal2GateOptions = {
  enrollPath?: string;
  verifyPath?: string;
  returnTo: string;
};

const DEFAULT_MFA_PATH = "/account/mfa";

/** Same-origin relative path for post-MFA redirect. Falls back when headers omit the URL. */
export async function getRequestReturnPath(fallback: string): Promise<string> {
  const headerList = await headers();
  const candidates = [
    headerList.get("x-invoke-path"),
    headerList.get("next-url"),
    headerList.get("x-middleware-request-url"),
  ];

  for (const candidate of candidates) {
    if (!candidate) {
      continue;
    }
    try {
      const pathname = candidate.startsWith("/")
        ? candidate
        : new URL(candidate).pathname;
      const safe = resolveSafeNextPath(toLogicalPathname(pathname));
      if (safe) {
        return safe;
      }
    } catch {
      continue;
    }
  }

  return fallback;
}

/** Page gates: redirect to enroll or verify when the session is aal1. */
export async function requireAal2OrRedirect(
  supabase: SupabaseClient,
  options: Aal2GateOptions,
): Promise<void> {
  const aal = await getMfaAssuranceLevel(supabase);
  if (isAal2(aal?.currentLevel)) {
    return;
  }

  const factors = await listTotpFactors(supabase);
  const hasVerifiedTotp = hasVerifiedTotpFactor(factors);
  const returnTo = encodeURIComponent(options.returnTo);
  const mode = hasVerifiedTotp ? "verify" : "enroll";
  const target = hasVerifiedTotp
    ? (options.verifyPath ?? DEFAULT_MFA_PATH)
    : (options.enrollPath ?? DEFAULT_MFA_PATH);

  redirect(`${target}?mode=${mode}&next=${returnTo}`);
}

/** Server actions and API routes: throw instead of redirect. */
export async function requireAal2OrThrow(supabase: SupabaseClient): Promise<void> {
  const aal = await getMfaAssuranceLevel(supabase);
  if (isAal2(aal?.currentLevel)) {
    return;
  }

  throw new MfaRequiredError();
}

export type WorkspaceMfaGateDecision = "ok" | "enroll" | "verify";

/**
 * Policy-aware MFA decision for workspace owner/admin gates.
 *
 * - AAL2 session → ok.
 * - Verified TOTP factor at AAL1 → verify (an enrolled factor must always be
 *   challenged, even when the workspace does not require MFA).
 * - No factor: enroll only when the workspace has `mfa_required` on; otherwise ok.
 */
export async function resolveWorkspaceMfaGate(
  supabase: SupabaseClient,
  organizationId: string,
): Promise<WorkspaceMfaGateDecision> {
  const aal = await getMfaAssuranceLevel(supabase);
  if (isAal2(aal?.currentLevel)) {
    return "ok";
  }

  const factors = await listTotpFactors(supabase);
  if (hasVerifiedTotpFactor(factors)) {
    return "verify";
  }

  const mfaRequired = await getWorkspaceMfaRequired(supabase, organizationId);
  return mfaRequired ? "enroll" : "ok";
}

type WorkspaceMfaGateOptions = Aal2GateOptions & { organizationId: string };

/** Page gates for workspace admins: redirect per workspace MFA policy. */
export async function requireWorkspaceMfaOrRedirect(
  supabase: SupabaseClient,
  options: WorkspaceMfaGateOptions,
): Promise<void> {
  const decision = await resolveWorkspaceMfaGate(supabase, options.organizationId);
  if (decision === "ok") {
    return;
  }

  const returnTo = encodeURIComponent(options.returnTo);
  const target =
    decision === "verify"
      ? (options.verifyPath ?? DEFAULT_MFA_PATH)
      : (options.enrollPath ?? DEFAULT_MFA_PATH);

  redirect(`${target}?mode=${decision}&next=${returnTo}`);
}

/** Server actions and API routes for workspace admins: throw per workspace MFA policy. */
export async function requireWorkspaceMfaOrThrow(
  supabase: SupabaseClient,
  organizationId: string,
): Promise<void> {
  const decision = await resolveWorkspaceMfaGate(supabase, organizationId);
  if (decision !== "ok") {
    throw new MfaRequiredError();
  }
}
