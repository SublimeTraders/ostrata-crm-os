"use server";

import { redirect } from "next/navigation";

import { validatePasswordPair } from "@/lib/auth/sign-up-error";
import {
  acceptPlatformOwnerInvite,
  getPlatformOwnerInviteByToken,
} from "@/lib/admin/platform-owner-invites";
import { getAuthRedirectOrigin } from "@/lib/auth/redirect-origin";
import { setOwnerInviteOAuthCookie } from "@/lib/auth/owner-invite-oauth";
import { clearRegisterTermsOAuthCookie } from "@/lib/auth/register-terms-oauth";
import { createActionClient } from "@/lib/supabase/server-action";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import {
  touchLastSeenAndLogActivity,
  USER_ACTIVITY_ACTION,
} from "@/lib/user-activity";

export async function completeOwnerInviteAction(
  token: string,
  formData: FormData,
): Promise<void> {
  const firstName = String(formData.get("firstName") ?? "").trim();
  const lastName = String(formData.get("lastName") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const passwordConfirm = String(formData.get("passwordConfirm") ?? "");

  if (!firstName || !lastName) {
    redirect(`/welcome/${token}?error=name`);
  }

  const passwordError = validatePasswordPair(password, passwordConfirm);
  if (passwordError) {
    redirect(`/welcome/${token}?error=${passwordError}`);
  }

  const service = createServiceRoleClient();
  const invite = await getPlatformOwnerInviteByToken(service, token);

  if (!invite) {
    redirect(`/welcome/${token}?error=invalid_invite`);
  }

  const result = await acceptPlatformOwnerInvite(service, {
    token,
    firstName,
    lastName,
    password,
  });

  if (!result.ok) {
    redirect(`/welcome/${token}?error=${result.error}`);
  }

  const actionSupabase = await createActionClient();
  const { error: signInError } = await actionSupabase.auth.signInWithPassword({
    email: invite.email,
    password,
  });

  if (signInError) {
    console.error("[welcome] signIn after accept", signInError);
    redirect(`/welcome/${token}?error=unknown`);
  }

  await touchLastSeenAndLogActivity(actionSupabase, result.userId, {
    action: USER_ACTIVITY_ACTION.ORG_CREATE,
    organizationId: result.organizationId,
    metadata: { via: "platform_owner_invite", organization_name: invite.companyName },
  });

  redirect("/dashboard/operations");
}

export async function completeOwnerInviteWithGoogleAction(token: string): Promise<void> {
  const service = createServiceRoleClient();
  const invite = await getPlatformOwnerInviteByToken(service, token);

  if (!invite || invite.effectiveStatus !== "pending") {
    redirect(`/welcome/${token}?error=invalid_invite`);
  }

  await clearRegisterTermsOAuthCookie();
  await setOwnerInviteOAuthCookie(token);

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
    console.error("[welcome] signInWithGoogle", error);
    redirect(`/welcome/${token}?error=oauth_start`);
  }

  redirect(data.url);
}
