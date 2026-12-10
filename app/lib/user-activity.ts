import type { SupabaseClient } from "@supabase/supabase-js";
import type { NextRequest } from "next/server";

/** Domain events for `user_activity.action` (append-only log). */
export const USER_ACTIVITY_ACTION = {
  AUTH_SIGN_IN: "auth.sign_in",
  AUTH_SIGN_UP: "auth.sign_up",
  ORG_CREATE: "org.create",
  RECORD_CREATE: "record.create",
  SCHEMA_CREATE: "schema.create",
  LINK_CREATE: "link.create",
  INTEGRATION_GOOGLE_WORKSPACE_CONNECT: "integration.google.workspace_connect",
  INTEGRATION_GOOGLE_WORKSPACE_DISCONNECT: "integration.google.workspace_disconnect",
  INTEGRATION_GOOGLE_CALENDAR_CONNECT: "integration.google.calendar_connect",
  INTEGRATION_GOOGLE_CALENDAR_DISCONNECT: "integration.google.calendar_disconnect",
  INTEGRATION_TELEGRAM_CONNECT: "integration.telegram.connect",
  INTEGRATION_TELEGRAM_DISCONNECT: "integration.telegram.disconnect",
  INTEGRATION_TELEGRAM_ENABLE: "integration.telegram.enable",
  INTEGRATION_TELEGRAM_DISABLE: "integration.telegram.disable",
  INTEGRATION_TELEGRAM_REVOKE: "integration.telegram.revoke",
} as const;

export type UserActivityAction =
  (typeof USER_ACTIVITY_ACTION)[keyof typeof USER_ACTIVITY_ACTION];

export const OSTRATA_LAST_SEEN_COOKIE = "ostrata_last_seen_at";
/** Throttle DB writes for “last connection” during browsing. */
export const LAST_SEEN_INTERVAL_MS = 10 * 60 * 1000;

/**
 * Updates `profiles.last_seen_at` and appends one row to `user_activity`.
 * Best-effort: failures are logged and must not block redirects.
 */
export async function touchLastSeenAndLogActivity(
  supabase: SupabaseClient,
  userId: string,
  entry: {
    action: UserActivityAction;
    organizationId?: string | null;
    metadata?: Record<string, unknown>;
  },
): Promise<void> {
  const now = new Date().toISOString();

  const [profileResult, activityResult] = await Promise.all([
    supabase.from("profiles").upsert(
      {
        user_id: userId,
        last_seen_at: now,
        updated_at: now,
      },
      { onConflict: "user_id" },
    ),
    supabase.from("user_activity").insert({
      user_id: userId,
      organization_id: entry.organizationId ?? null,
      action: entry.action,
      metadata: entry.metadata ?? {},
    }),
  ]);

  if (profileResult.error ?? activityResult.error) {
    console.error("[user-activity]", profileResult.error ?? activityResult.error);
  }
}

/**
 * Refreshes `profiles.last_seen_at` at most once per {@link LAST_SEEN_INTERVAL_MS}
 * per browser cookie. Does not write `user_activity` rows (avoids noise).
 * Returns epoch ms to store in the throttle cookie, or `null` if skipped.
 */
export async function maybeRefreshLastSeenFromSession(
  supabase: SupabaseClient,
  request: NextRequest,
  userId: string,
): Promise<number | null> {
  const raw = request.cookies.get(OSTRATA_LAST_SEEN_COOKIE)?.value;
  const prev = raw ? Number(raw) : 0;
  const now = Date.now();
  if (prev > 0 && now - prev < LAST_SEEN_INTERVAL_MS) {
    return null;
  }

  const iso = new Date(now).toISOString();
  // Update only — never upsert. Creating a profile row for a JWT user that no
  // longer exists in auth.users violates profiles_user_id_fkey.
  const { error, count } = await supabase
    .from("profiles")
    .update(
      {
        last_seen_at: iso,
        updated_at: iso,
      },
      { count: "exact" },
    )
    .eq("user_id", userId);

  if (error) {
    console.error("[user-activity] last_seen refresh", error);
    return null;
  }

  // No profile row yet (brand-new signup) — skip quietly; touch on sign-in
  // / establish session creates the row.
  if (count === 0) {
    return null;
  }

  return now;
}

