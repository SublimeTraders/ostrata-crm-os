import type { User } from "@supabase/supabase-js";

import type { createServiceRoleClient } from "@/lib/supabase/service-role";

type ServiceClient = ReturnType<typeof createServiceRoleClient>;

export function normalizeInviteEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Gmail treats dots in the local part as equivalent; googlemail.com aliases gmail.com. */
export function normalizeEmailForInviteMatch(email: string): string {
  const normalized = normalizeInviteEmail(email);
  const at = normalized.lastIndexOf("@");
  if (at <= 0) {
    return normalized;
  }

  let local = normalized.slice(0, at);
  let domain = normalized.slice(at + 1);
  if (domain === "googlemail.com") {
    domain = "gmail.com";
  }
  if (domain === "gmail.com") {
    local = local.replace(/\./g, "");
  }

  return `${local}@${domain}`;
}

export function emailsMatchForInvite(inviteEmail: string, authEmail: string): boolean {
  return (
    normalizeEmailForInviteMatch(inviteEmail) === normalizeEmailForInviteMatch(authEmail)
  );
}

export function readEmailFromUser(
  user: Pick<User, "email" | "identities" | "user_metadata">,
): string | null {
  const direct = user.email?.trim();
  if (direct) {
    return normalizeInviteEmail(direct);
  }

  for (const identity of user.identities ?? []) {
    const raw = identity.identity_data?.email;
    if (typeof raw === "string" && raw.trim()) {
      return normalizeInviteEmail(raw);
    }
  }

  const metadataEmail = user.user_metadata?.email;
  if (typeof metadataEmail === "string" && metadataEmail.trim()) {
    return normalizeInviteEmail(metadataEmail);
  }

  return null;
}

/** Resolves the canonical auth email after OAuth (session JWT may omit it). */
export async function resolveAuthUserEmail(
  service: ServiceClient,
  userId: string,
  sessionUser?: Pick<User, "email" | "identities" | "user_metadata"> | null,
): Promise<string | null> {
  const { data, error } = await service.auth.admin.getUserById(userId);
  if (!error && data.user) {
    const fromAdmin = readEmailFromUser(data.user);
    if (fromAdmin) {
      return fromAdmin;
    }
  }

  if (sessionUser) {
    return readEmailFromUser(sessionUser);
  }

  return null;
}
