import type { SupabaseClient } from "@supabase/supabase-js";

type RawAdminFactor = {
  id: string;
  factor_type?: string;
  status?: string;
  friendly_name?: string | null;
};

function isTotpFactor(factor: RawAdminFactor): boolean {
  return factor.factor_type === "totp";
}

function isVerifiedTotpFactor(factor: RawAdminFactor): boolean {
  return isTotpFactor(factor) && factor.status === "verified";
}

/** Users with at least one verified TOTP factor (batch for accounts table). */
export async function loadVerifiedTotpUserIds(
  service: SupabaseClient,
  userIds: string[],
): Promise<Set<string>> {
  const enrolled = new Set<string>();
  const chunkSize = 12;

  for (let index = 0; index < userIds.length; index += chunkSize) {
    const chunk = userIds.slice(index, index + chunkSize);
    const results = await Promise.all(
      chunk.map(async (userId) => {
        const { data, error } = await service.auth.admin.mfa.listFactors({ userId });
        if (error) {
          console.error("[admin/mfa] listFactors", userId, error);
          return null;
        }
        const factors = (data?.factors ?? []) as RawAdminFactor[];
        return factors.some(isVerifiedTotpFactor) ? userId : null;
      }),
    );

    for (const userId of results) {
      if (userId) {
        enrolled.add(userId);
      }
    }
  }

  return enrolled;
}

/** Deletes all TOTP factors for a user (verified and unverified). */
export async function deleteAllTotpFactorsForUser(
  service: SupabaseClient,
  userId: string,
): Promise<number> {
  const { data, error } = await service.auth.admin.mfa.listFactors({ userId });
  if (error) {
    throw error;
  }

  const totpFactors = ((data?.factors ?? []) as RawAdminFactor[]).filter(isTotpFactor);
  for (const factor of totpFactors) {
    const { error: deleteError } = await service.auth.admin.mfa.deleteFactor({
      id: factor.id,
      userId,
    });
    if (deleteError) {
      throw deleteError;
    }
  }

  return totpFactors.length;
}
