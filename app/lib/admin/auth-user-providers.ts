import type { User } from "@supabase/supabase-js";

const PROVIDER_LABELS: Record<string, string> = {
  email: "Email & password",
  google: "Google",
  apple: "Apple",
  azure: "Microsoft",
  github: "GitHub",
};

/** Linked auth providers for an auth user (from identities or app metadata). */
export function getAuthProvidersFromUser(user: User): string[] {
  const fromIdentities = (user.identities ?? [])
    .map((identity) => identity.provider?.trim())
    .filter((provider): provider is string => Boolean(provider));

  if (fromIdentities.length > 0) {
    return [...new Set(fromIdentities)].sort();
  }

  const providers = user.app_metadata?.providers;
  if (Array.isArray(providers)) {
    const normalized = providers
      .filter((value): value is string => typeof value === "string" && value.trim().length > 0)
      .map((value) => value.trim());
    if (normalized.length > 0) {
      return [...new Set(normalized)].sort();
    }
  }

  const single = user.app_metadata?.provider;
  if (typeof single === "string" && single.trim()) {
    return [single.trim()];
  }

  return [];
}

export function formatAuthProviderLabel(provider: string): string {
  return PROVIDER_LABELS[provider] ?? provider;
}

export function userHasGoogleSignIn(providers: string[]): boolean {
  return providers.includes("google");
}

/** True when the user has an email/password identity and can set a new password. */
export function userCanChangePassword(providers: string[]): boolean {
  return providers.includes("email");
}
