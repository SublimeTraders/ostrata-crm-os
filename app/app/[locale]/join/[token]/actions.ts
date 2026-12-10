"use server";

import { redirect } from "next/navigation";

import { validatePasswordPair } from "@/lib/auth/sign-up-error";
import { getAuthRedirectOrigin } from "@/lib/auth/redirect-origin";
import { setMemberInviteOAuthCookie } from "@/lib/auth/member-invite-oauth";
import { clearRegisterTermsOAuthCookie } from "@/lib/auth/register-terms-oauth";
import { createActionClient } from "@/lib/supabase/server-action";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import {
  acceptWorkspaceMemberInvite,
  getWorkspaceMemberInviteByToken,
} from "@/lib/workspace/member-invites";
import {
  touchLastSeenAndLogActivity,
  USER_ACTIVITY_ACTION,
} from "@/lib/user-activity";

export async function completeMemberJoinAction(
  token: string,
  formData: FormData,
): Promise<void> {
  const firstName = String(formData.get("firstName") ?? "").trim();
  const lastName = String(formData.get("lastName") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim() || null;
  const password = String(formData.get("password") ?? "");
  const passwordConfirm = String(formData.get("passwordConfirm") ?? "");

  if (!firstName || !lastName) {
    redirect(`/join/${token}?error=name`);
  }

  const passwordError = validatePasswordPair(password, passwordConfirm);
  if (passwordError) {
    redirect(`/join/${token}?error=${passwordError}`);
  }

  const service = createServiceRoleClient();
  const invite = await getWorkspaceMemberInviteByToken(service, token);

  if (!invite) {
    redirect(`/join/${token}?error=invalid_invite`);
  }

  const result = await acceptWorkspaceMemberInvite(service, {
    token,
    firstName,
    lastName,
    phone,
    password,
    organizationName: invite.organizationName,
  });

  if (!result.ok) {
    redirect(`/join/${token}?error=${result.error}`);
  }

  const actionSupabase = await createActionClient();
  const { error: signInError } = await actionSupabase.auth.signInWithPassword({
    email: invite.email,
    password,
  });

  if (signInError) {
    console.error("[join] signIn after accept", signInError);
    redirect(`/join/${token}?error=unknown`);
  }

  await touchLastSeenAndLogActivity(actionSupabase, result.userId, {
    action: USER_ACTIVITY_ACTION.AUTH_SIGN_IN,
    organizationId: invite.organizationId,
    metadata: { via: "workspace_invite" },
  });

  redirect("/dashboard/operations");
}

export async function completeMemberJoinWithGoogleAction(token: string): Promise<void> {
  const service = createServiceRoleClient();
  const invite = await getWorkspaceMemberInviteByToken(service, token);

  if (!invite || invite.effectiveStatus !== "pending") {
    redirect(`/join/${token}?error=invalid_invite`);
  }

  await clearRegisterTermsOAuthCookie();
  await setMemberInviteOAuthCookie(token);

  const supabase = await createActionClient();
  const origin = await getAuthRedirectOrigin();
  const redirectTo = origin ? `${origin}/auth/callback` : undefined;

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo,
      queryParams: {
        prompt: "select_account",
      },
    },
  });

  if (error || !data.url) {
    console.error("[join] signInWithGoogle", error);
    redirect(`/join/${token}?error=oauth_start`);
  }

  redirect(data.url);
}
