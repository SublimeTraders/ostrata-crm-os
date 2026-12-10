import type { SupabaseClient } from "@supabase/supabase-js";

import { CRM_COUNTRIES } from "@/lib/workspace/country-field";

export type WorkspaceBillingProfile = {
  legalName: string;
  email: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  region: string;
  postalCode: string;
  countryCode: string;
  taxId: string;
};

const EMPTY_BILLING_PROFILE: WorkspaceBillingProfile = {
  legalName: "",
  email: "",
  addressLine1: "",
  addressLine2: "",
  city: "",
  region: "",
  postalCode: "",
  countryCode: "",
  taxId: "",
};

function trimOrEmpty(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function isValidBillingEmail(value: string): boolean {
  if (!value) {
    return true;
  }
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function isValidCountryCode(value: string): boolean {
  if (!value) {
    return true;
  }
  const code = value.trim().toUpperCase();
  return CRM_COUNTRIES.some((country) => country.apiName === code);
}

function normalizeCountryCode(value: string): string {
  return value.trim().toUpperCase();
}

export function rowToWorkspaceBillingProfile(row: {
  billing_legal_name?: string | null;
  billing_email?: string | null;
  billing_address_line1?: string | null;
  billing_address_line2?: string | null;
  billing_city?: string | null;
  billing_region?: string | null;
  billing_postal_code?: string | null;
  billing_country_code?: string | null;
  billing_tax_id?: string | null;
} | null): WorkspaceBillingProfile {
  if (!row) {
    return { ...EMPTY_BILLING_PROFILE };
  }

  return {
    legalName: trimOrEmpty(row.billing_legal_name),
    email: trimOrEmpty(row.billing_email),
    addressLine1: trimOrEmpty(row.billing_address_line1),
    addressLine2: trimOrEmpty(row.billing_address_line2),
    city: trimOrEmpty(row.billing_city),
    region: trimOrEmpty(row.billing_region),
    postalCode: trimOrEmpty(row.billing_postal_code),
    countryCode: normalizeCountryCode(trimOrEmpty(row.billing_country_code)),
    taxId: trimOrEmpty(row.billing_tax_id),
  };
}

export async function getWorkspaceBillingProfile(
  supabase: SupabaseClient,
  organizationId: string,
): Promise<WorkspaceBillingProfile> {
  const { data, error } = await supabase
    .from("organizations")
    .select(
      "billing_legal_name, billing_email, billing_address_line1, billing_address_line2, billing_city, billing_region, billing_postal_code, billing_country_code, billing_tax_id",
    )
    .eq("id", organizationId)
    .maybeSingle();

  if (error) {
    console.error("[workspace] getWorkspaceBillingProfile", error);
    return { ...EMPTY_BILLING_PROFILE };
  }

  return rowToWorkspaceBillingProfile(data);
}

export type UpdateWorkspaceBillingProfileResult =
  | { ok: true }
  | {
      ok: false;
      error: "invalid_email" | "invalid_country" | "not_found" | "unknown";
    };

export async function updateWorkspaceBillingProfile(
  supabase: SupabaseClient,
  organizationId: string,
  input: WorkspaceBillingProfile,
): Promise<UpdateWorkspaceBillingProfileResult> {
  const email = input.email.trim();
  const countryCode = normalizeCountryCode(input.countryCode);

  if (!isValidBillingEmail(email)) {
    return { ok: false, error: "invalid_email" };
  }

  if (!isValidCountryCode(countryCode)) {
    return { ok: false, error: "invalid_country" };
  }

  const { data, error } = await supabase
    .from("organizations")
    .update({
      billing_legal_name: input.legalName.trim() || null,
      billing_email: email || null,
      billing_address_line1: input.addressLine1.trim() || null,
      billing_address_line2: input.addressLine2.trim() || null,
      billing_city: input.city.trim() || null,
      billing_region: input.region.trim() || null,
      billing_postal_code: input.postalCode.trim() || null,
      billing_country_code: countryCode || null,
      billing_tax_id: input.taxId.trim() || null,
    })
    .eq("id", organizationId)
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("[workspace] updateWorkspaceBillingProfile", error);
    return { ok: false, error: "unknown" };
  }

  if (!data) {
    return { ok: false, error: "not_found" };
  }

  return { ok: true };
}
