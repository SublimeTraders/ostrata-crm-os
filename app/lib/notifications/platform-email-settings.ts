import type { SupabaseClient } from "@supabase/supabase-js";

export type PlatformEmailKey =
  | "paid_welcome"
  | "trial_expiry_reminder"
  | "trial_deletion_reminder";

export const PLATFORM_EMAIL_TYPES: {
  key: PlatformEmailKey;
  label: string;
  description: string;
}[] = [
  {
    key: "paid_welcome",
    label: "New customer welcome",
    description:
      "Sent once, when a workspace's Stripe subscription first becomes trialing or active (first conversion only — renewals and plan changes never re-trigger it). lib/billing/stripe-webhook.ts.",
  },
  {
    key: "trial_expiry_reminder",
    label: "Trial expiry reminder",
    description:
      "Sent 3 days before billing_trial_end for trialing workspaces. Warns that the workspace will be suspended. lib/billing/trial-lifecycle.ts.",
  },
  {
    key: "trial_deletion_reminder",
    label: "Trial deletion reminder",
    description:
      "Sent 3 days before trial_scheduled_deletion_at for suspended trial workspaces. Warns of permanent deletion. lib/billing/trial-lifecycle.ts.",
  },
];

export type PlatformEmailSetting = {
  key: PlatformEmailKey;
  label: string;
  description: string;
  enabled: boolean;
  updatedAt: string | null;
};

function isKnownKey(value: string): value is PlatformEmailKey {
  return PLATFORM_EMAIL_TYPES.some((t) => t.key === value);
}

/**
 * Read gate for actually sending an email — used at the send call site.
 * Fails CLOSED on a read error (this is a kill switch; a DB hiccup must not
 * silently let emails through). Missing row still defaults to enabled, same
 * convention as lib/admin/platform-settings.ts's signup toggle.
 */
export async function isPlatformEmailEnabled(
  supabase: SupabaseClient,
  key: PlatformEmailKey,
): Promise<boolean> {
  const { data, error } = await supabase
    .from("platform_email_settings")
    .select("enabled")
    .eq("email_key", key)
    .maybeSingle();

  if (error) {
    console.error("[platform-email-settings] read", key, error);
    return false;
  }

  return data?.enabled ?? true;
}

export async function listPlatformEmailSettings(
  supabase: SupabaseClient,
): Promise<PlatformEmailSetting[]> {
  const { data, error } = await supabase
    .from("platform_email_settings")
    .select("email_key, enabled, updated_at");

  if (error) {
    console.error("[platform-email-settings] list", error);
  }

  const rowByKey = new Map(
    (data ?? []).map((row) => [
      row.email_key as string,
      { enabled: row.enabled as boolean, updatedAt: row.updated_at as string | null },
    ]),
  );

  return PLATFORM_EMAIL_TYPES.map((type) => {
    const row = rowByKey.get(type.key);
    return {
      key: type.key,
      label: type.label,
      description: type.description,
      enabled: row?.enabled ?? true,
      updatedAt: row?.updatedAt ?? null,
    };
  });
}

export async function setPlatformEmailEnabled(
  supabase: SupabaseClient,
  input: { key: string; enabled: boolean; updatedBy: string },
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!isKnownKey(input.key)) {
    return { ok: false, error: "Unknown email type." };
  }

  const { error } = await supabase.from("platform_email_settings").upsert(
    {
      email_key: input.key,
      enabled: input.enabled,
      updated_by: input.updatedBy,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "email_key" },
  );

  if (error) {
    console.error("[platform-email-settings] set", input.key, error);
    return { ok: false, error: error.message };
  }

  return { ok: true };
}
