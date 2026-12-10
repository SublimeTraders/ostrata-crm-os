"use server";

import { redirect } from "next/navigation";

import { getTenantAccessBlockReason } from "@/lib/access-control";
import { resolveSafeNextPath } from "@/lib/auth/safe-next-url";
import { resolvePostAuthRedirectPath } from "@/lib/auth/post-auth-routing";
import { createActionClient } from "@/lib/supabase/server-action";
import {
  touchLastSeenAndLogActivity,
  USER_ACTIVITY_ACTION,
} from "@/lib/user-activity";

export async function signInWithPassword(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");

  if (!email || !password) {
    redirect("/login?error=missing");
  }

  const supabase = await createActionClient();

  const { error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error) {
    redirect("/login?error=credentials");
  }

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    redirect("/login?error=unknown");
  }

  await touchLastSeenAndLogActivity(supabase, user.id, {
    action: USER_ACTIVITY_ACTION.AUTH_SIGN_IN,
  });

  const block = await getTenantAccessBlockReason(supabase, user.id);
  if (block) {
    await supabase.auth.signOut();
    redirect(`/login?error=${block}`);
  }

  await supabase.auth.refreshSession();

  const next = resolveSafeNextPath(String(formData.get("next") ?? ""));
  redirect(next ?? (await resolvePostAuthRedirectPath(supabase, user.id)));
}
