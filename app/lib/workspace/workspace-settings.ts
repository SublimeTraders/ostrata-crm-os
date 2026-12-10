import type { SupabaseClient } from "@supabase/supabase-js";

import { defaultLocale, isAppLocale, type AppLocale } from "@/i18n/config";
import {
  FALLBACK_CURRENCY_CODE,
  isValidCurrencyCode,
  normalizeCurrencyCode,
} from "@/lib/workspace/currency-field";

export const FALLBACK_WORKSPACE_LOCALE: AppLocale = defaultLocale;

export function isValidWorkspaceLocale(value: unknown): value is AppLocale {
  return typeof value === "string" && isAppLocale(value);
}

export function normalizeWorkspaceLocale(value: unknown): AppLocale {
  return isValidWorkspaceLocale(value) ? value : FALLBACK_WORKSPACE_LOCALE;
}

export async function getWorkspaceDefaultCurrency(
  supabase: SupabaseClient,
  organizationId: string,
): Promise<string> {
  const { data, error } = await supabase
    .from("organizations")
    .select("default_currency_code")
    .eq("id", organizationId)
    .maybeSingle();

  if (error) {
    console.error("[workspace] getWorkspaceDefaultCurrency", error);
    return FALLBACK_CURRENCY_CODE;
  }

  const raw = data?.default_currency_code;
  if (typeof raw === "string" && isValidCurrencyCode(raw)) {
    return raw.trim().toUpperCase();
  }

  return FALLBACK_CURRENCY_CODE;
}

export async function getWorkspaceDefaultLocale(
  supabase: SupabaseClient,
  organizationId: string,
): Promise<AppLocale> {
  const { data, error } = await supabase
    .from("organizations")
    .select("default_locale")
    .eq("id", organizationId)
    .maybeSingle();

  if (error) {
    console.error("[workspace] getWorkspaceDefaultLocale", error);
    return FALLBACK_WORKSPACE_LOCALE;
  }

  return normalizeWorkspaceLocale(data?.default_locale);
}

export type UpdateWorkspaceDefaultCurrencyResult =
  | { ok: true; currencyCode: string }
  | { ok: false; error: "invalid_currency" | "not_found" | "unknown" };

export async function updateWorkspaceDefaultCurrency(
  supabase: SupabaseClient,
  organizationId: string,
  currencyCode: string,
): Promise<UpdateWorkspaceDefaultCurrencyResult> {
  if (!isValidCurrencyCode(currencyCode)) {
    return { ok: false, error: "invalid_currency" };
  }

  const normalized = normalizeCurrencyCode(currencyCode, FALLBACK_CURRENCY_CODE);

  const { data, error } = await supabase
    .from("organizations")
    .update({ default_currency_code: normalized })
    .eq("id", organizationId)
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("[workspace] updateWorkspaceDefaultCurrency", error);
    return { ok: false, error: "unknown" };
  }

  if (!data) {
    return { ok: false, error: "not_found" };
  }

  return { ok: true, currencyCode: normalized };
}

/**
 * Workspace MFA policy: when true, owners/admins must pass AAL2 to use Setup
 * and admin APIs. Defaults to false (errors also fall back to false so a
 * transient read failure never locks admins out).
 */
export async function getWorkspaceMfaRequired(
  supabase: SupabaseClient,
  organizationId: string,
): Promise<boolean> {
  const { data, error } = await supabase
    .from("organizations")
    .select("mfa_required")
    .eq("id", organizationId)
    .maybeSingle();

  if (error) {
    console.error("[workspace] getWorkspaceMfaRequired", error);
    return false;
  }

  return data?.mfa_required === true;
}

export type UpdateWorkspaceMfaRequiredResult =
  | { ok: true; mfaRequired: boolean }
  | { ok: false; error: "not_found" | "unknown" };

export async function updateWorkspaceMfaRequired(
  supabase: SupabaseClient,
  organizationId: string,
  mfaRequired: boolean,
): Promise<UpdateWorkspaceMfaRequiredResult> {
  const { data, error } = await supabase
    .from("organizations")
    .update({ mfa_required: mfaRequired })
    .eq("id", organizationId)
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("[workspace] updateWorkspaceMfaRequired", error);
    return { ok: false, error: "unknown" };
  }

  if (!data) {
    return { ok: false, error: "not_found" };
  }

  return { ok: true, mfaRequired };
}

export type UpdateWorkspaceDefaultLocaleResult =
  | { ok: true; locale: AppLocale }
  | { ok: false; error: "invalid_locale" | "not_found" | "unknown" };

export async function updateWorkspaceDefaultLocale(
  supabase: SupabaseClient,
  organizationId: string,
  locale: string,
): Promise<UpdateWorkspaceDefaultLocaleResult> {
  if (!isValidWorkspaceLocale(locale)) {
    return { ok: false, error: "invalid_locale" };
  }

  const { data, error } = await supabase
    .from("organizations")
    .update({ default_locale: locale })
    .eq("id", organizationId)
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("[workspace] updateWorkspaceDefaultLocale", error);
    return { ok: false, error: "unknown" };
  }

  if (!data) {
    return { ok: false, error: "not_found" };
  }

  return { ok: true, locale };
}
