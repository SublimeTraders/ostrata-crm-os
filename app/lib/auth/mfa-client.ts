import type { SupabaseClient } from "@supabase/supabase-js";

import { generateTotpQrDataUrl } from "@/lib/auth/totp-qr";

export type TotpEnrollmentPayload = {
  factorId: string;
  qrCode: string;
  secret: string;
  uri: string;
};

const TOTP_ENROLL_FRIENDLY_NAME = "Authenticator app";

type MfaFactor = {
  id: string;
  factor_type?: string;
  status?: string;
};

/** Supabase puts verified factors in `totp`; unverified ones only appear in `all`. */
function listUnverifiedTotpFactors(
  factorsData: { all?: MfaFactor[]; totp?: MfaFactor[] } | null | undefined,
): MfaFactor[] {
  return (
    factorsData?.all?.filter(
      (factor) => factor.factor_type === "totp" && factor.status === "unverified",
    ) ?? []
  );
}

async function unenrollTotpFactors(
  supabase: SupabaseClient,
  factors: MfaFactor[],
): Promise<string | null> {
  for (const factor of factors) {
    const { error: unenrollError } = await supabase.auth.mfa.unenroll({
      factorId: factor.id,
    });
    if (unenrollError) {
      return unenrollError.message;
    }
  }
  return null;
}

function isDuplicateFriendlyNameError(message: string): boolean {
  return message.toLowerCase().includes("already exists");
}

async function enrollTotpFactor(
  supabase: SupabaseClient,
): Promise<{ data: TotpEnrollmentPayload | null; error: string | null }> {
  const { data, error: enrollError } = await supabase.auth.mfa.enroll({
    factorType: "totp",
    friendlyName: TOTP_ENROLL_FRIENDLY_NAME,
  });

  if (enrollError) {
    return { data: null, error: enrollError.message };
  }

  const uri = data?.totp?.uri?.trim() ?? "";
  const secret = data?.totp?.secret?.trim() ?? "";

  if (!data?.id || !uri || !secret) {
    return { data: null, error: "missing_enrollment_payload" };
  }

  let qrCode: string;
  try {
    qrCode = await generateTotpQrDataUrl(uri);
  } catch {
    const fallback = data?.totp?.qr_code?.trim() ?? "";
    if (!fallback) {
      return { data: null, error: "missing_enrollment_payload" };
    }
    qrCode = fallback;
  }

  return {
    data: {
      factorId: data.id,
      qrCode,
      secret,
      uri,
    },
    error: null,
  };
}

export async function prepareTotpEnrollment(
  supabase: SupabaseClient,
): Promise<{ data: TotpEnrollmentPayload | null; error: string | null }> {
  const { data: factorsData, error: factorsError } = await supabase.auth.mfa.listFactors();
  if (factorsError) {
    return { data: null, error: factorsError.message };
  }

  const unenrollError = await unenrollTotpFactors(
    supabase,
    listUnverifiedTotpFactors(factorsData),
  );
  if (unenrollError) {
    return { data: null, error: unenrollError };
  }

  let enrollment = await enrollTotpFactor(supabase);
  if (enrollment.error && isDuplicateFriendlyNameError(enrollment.error)) {
    const { data: refreshedFactors, error: refreshError } =
      await supabase.auth.mfa.listFactors();
    if (refreshError) {
      return { data: null, error: refreshError.message };
    }

    const retryUnenrollError = await unenrollTotpFactors(
      supabase,
      listUnverifiedTotpFactors(refreshedFactors),
    );
    if (retryUnenrollError) {
      return { data: null, error: retryUnenrollError };
    }

    enrollment = await enrollTotpFactor(supabase);
  }

  return enrollment;
}
