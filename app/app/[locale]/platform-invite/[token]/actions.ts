"use server";

import { redirect } from "next/navigation";

import { validatePasswordPair } from "@/lib/auth/sign-up-error";
import {
  acceptPlatformAdminInvite,
  getPlatformAdminInviteByToken,
} from "@/lib/admin/platform-admin-invites";
import { getAuthRedirectOrigin } from "@/lib/auth/redirect-origin";
import { setPlatformAdminInviteOAuthCookie } from "@/lib/auth/platform-admin-invite-oauth";
import { clearRegisterTermsOAuthCookie } from "@/lib/auth/register-terms-oauth";
import { createActionClient } from "@/lib/supabase/server-action";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import {
  touchLastSeenAndLogActivity,
  USER_ACTIVITY_ACTION,
} from "@/lib/user-activity";

export async function completePlatformAdminInviteAction(
  token: string,
  formData: FormData,
): Promise<void> {
  const firstName = String(formData.get("firstName") ?? "").trim();
  const lastName = String(formData.get("lastName") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const passwordConfirm = String(formData.get("passwordConfirm") ?? "");

  if (!firstName || !lastName) {
    redirect(`/platform-invite/${token}?error=name`);
  }

  const passwordError = validatePasswordPair(password, passwordConfirm);
  if (passwordError) {
    redirect(`/platform-invite/${token}?error=${passwordError}`);
  }

  const service = createServiceRoleClient();
  const invite = await getPlatformAdminInviteByToken(service, token);

  if (!invite) {
    redirect(`/platform-invite/${token}?error=invalid_invite`);
  }

  const result = await acceptPlatformAdminInvite(service, {
    token,
    firstName,
    lastName,
    password,
  });

  if (!result.ok) {
    redirect(`/platform-invite/${token}?error=${result.error}`);
  }

  const actionSupabase = await createActionClient();
  const { error: signInError } = await actionSupabase.auth.signInWithPassword({
    email: invite.email,
    password,
  });

  if (signInError) {
    console.error("[platform-invite] signIn after accept", signInError);
    redirect(`/platform-invite/${token}?error=unknown`);
  }

  await touchLastSeenAndLogActivity(actionSupabase, result.userId, {
    action: USER_ACTIVITY_ACTION.AUTH_SIGN_IN,
    metadata: { via: "platform_admin_invite" },
  });

  redirect("/admin");
}

export async function completePlatformAdminInviteWithGoogleAction(token: string): Promise<void> {
  const service = createServiceRoleClient();
  const invite = await getPlatformAdminInviteByToken(service, token);

  if (!invite || invite.effectiveStatus !== "pending") {
    redirect(`/platform-invite/${token}?error=invalid_invite`);
  }

  await clearRegisterTermsOAuthCookie();
  await setPlatformAdminInviteOAuthCookie(token);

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
    console.error("[platform-invite] signInWithGoogle", error);
    redirect(`/platform-invite/${token}?error=oauth_start`);
  }

  redirect(data.url);
}
