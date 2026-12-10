import type { AuthError, SupabaseClient, User } from "@supabase/supabase-js";

/**
 * Auth server rejected the JWT user (deleted account, revoked session, etc.).
 * Cookie `getSession()` can still decode the stale JWT — do not trust it.
 */
export function isAuthUserMissingError(error: AuthError | null | undefined): boolean {
  if (!error) {
    return false;
  }
  const code = "code" in error && typeof error.code === "string" ? error.code : "";
  const message = (error.message ?? "").toLowerCase();
  return (
    code === "user_not_found" ||
    code === "user_banned" ||
    message.includes("user from sub claim") ||
    message.includes("user not found")
  );
}

/**
 * Prefer getUser(); if that fails for a refresh race (common when middleware
 * just rotated tokens), fall back to the cookie session so onboarding does
 * not bounce to /login.
 *
 * Never fall back when Auth says the user is gone — that leaves a ghost
 * session that cannot write `profiles` (FK to auth.users).
 */
export async function resolveRequestUser(
  supabase: SupabaseClient,
): Promise<User | null> {
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (!error && user) {
    return user;
  }

  if (isAuthUserMissingError(error)) {
    await supabase.auth.signOut();
    return null;
  }

  // Refresh-race fallback only (triggers Supabase's getSession warning once).
  const {
    data: { session },
  } = await supabase.auth.getSession();

  return session?.user ?? null;
}
