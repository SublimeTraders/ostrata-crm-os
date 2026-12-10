import type { SupabaseClient } from "@supabase/supabase-js";

const FALLBACK_TIMEZONE = "UTC";

let cachedSupportedTimezones: string[] | null = null;

export function getSupportedTimezones(): string[] {
  if (cachedSupportedTimezones) {
    return cachedSupportedTimezones;
  }

  if (typeof Intl !== "undefined" && "supportedValuesOf" in Intl) {
    try {
      cachedSupportedTimezones = Intl.supportedValuesOf("timeZone");
      return cachedSupportedTimezones;
    } catch {
      // fall through
    }
  }

  cachedSupportedTimezones = [FALLBACK_TIMEZONE, "Europe/Paris", "America/New_York"];
  return cachedSupportedTimezones;
}

export function isValidIanaTimezone(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) {
    return false;
  }

  if (getSupportedTimezones().includes(trimmed)) {
    return true;
  }

  try {
    Intl.DateTimeFormat(undefined, { timeZone: trimmed });
    return true;
  } catch {
    return false;
  }
}

export function resolveMemberTimezone(
  stored: string | null | undefined,
  fallback: string = FALLBACK_TIMEZONE,
): string {
  const trimmed = stored?.trim();
  if (trimmed && isValidIanaTimezone(trimmed)) {
    return trimmed;
  }
  return fallback;
}

export async function getMemberTimezone(
  supabase: SupabaseClient,
  organizationId: string,
  userId: string,
): Promise<string | null> {
  const { data, error } = await supabase
    .from("organization_members")
    .select("timezone")
    .eq("organization_id", organizationId)
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    console.error("[workspace] getMemberTimezone", error);
    return null;
  }

  const trimmed = data?.timezone?.trim();
  return trimmed || null;
}

export async function getResolvedMemberTimezone(
  supabase: SupabaseClient,
  organizationId: string,
  userId: string,
): Promise<string> {
  const stored = await getMemberTimezone(supabase, organizationId, userId);
  return resolveMemberTimezone(stored);
}
