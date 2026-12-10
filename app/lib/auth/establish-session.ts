import { getAuthRedirectOrigin } from "@/lib/auth/redirect-origin";
import { createActionClient } from "@/lib/supabase/server-action";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import {
  touchLastSeenAndLogActivity,
  USER_ACTIVITY_ACTION,
} from "@/lib/user-activity";

export type EstablishSessionVia = "signup_email_verify";

/** Creates a browser session for an email user via admin magiclink + verifyOtp. */
export async function establishPostVerifySession(
  email: string,
  via: EstablishSessionVia = "signup_email_verify",
): Promise<{ ok: true } | { ok: false }> {
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail) {
    return { ok: false };
  }

  const service = createServiceRoleClient();
  const origin = await getAuthRedirectOrigin();
  const { data: linkData, error: linkError } = await service.auth.admin.generateLink({
    type: "magiclink",
    email: normalizedEmail,
    options: origin ? { redirectTo: `${origin}/auth/callback` } : undefined,
  });

  const tokenHash = linkData?.properties?.hashed_token;
  if (linkError || !tokenHash) {
    console.error("[auth] establishPostVerifySession generateLink", linkError);
    return { ok: false };
  }

  const supabase = await createActionClient();
  const { error: otpError } = await supabase.auth.verifyOtp({
    type: "magiclink",
    token_hash: tokenHash,
  });

  if (otpError) {
    console.error("[auth] establishPostVerifySession verifyOtp", otpError);
    return { ok: false };
  }

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { ok: false };
  }

  // Ensure profile exists (trigger can lag) via service role — avoids a false
  // "inactive" from getTenantAccessBlockReason when the RLS profile read fails.
  const { error: profileEnsureError } = await service.from("profiles").upsert(
    { user_id: user.id },
    { onConflict: "user_id" },
  );
  if (profileEnsureError) {
    console.error("[auth] establishPostVerifySession ensure profile", profileEnsureError);
  }

  const { data: profile } = await service
    .from("profiles")
    .select("status")
    .eq("user_id", user.id)
    .maybeSingle();
  if (profile?.status === "inactive") {
    await supabase.auth.signOut();
    return { ok: false };
  }

  await touchLastSeenAndLogActivity(supabase, user.id, {
    action: USER_ACTIVITY_ACTION.AUTH_SIGN_IN,
    metadata: { via },
  });

  // Do NOT refreshSession() here: verifyOtp already issued a fresh session,
  // and a second rotation in the same action response writes two overlapping
  // auth-cookie states (chunked vs unchunked). Browsers can end up with a
  // corrupt mix, after which getUser() intermittently fails and the freshly
  // verified user is bounced to /login?error=callback.

  return { ok: true };
}
