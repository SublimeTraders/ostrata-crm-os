/**
 * Instance legal identity for Ostrata CRM OS.
 * Operators should override via env; defaults are placeholders only.
 */
export const LEGAL_COMPANY = {
  name: process.env.INSTANCE_LEGAL_NAME?.trim() || "Example Operator",
  brand: process.env.INSTANCE_BRAND_NAME?.trim() || "Ostrata CRM OS",
  addressLine:
    process.env.INSTANCE_LEGAL_ADDRESS?.trim() ||
    "Set INSTANCE_LEGAL_ADDRESS in your environment",
  siren: process.env.INSTANCE_SIREN?.trim() || "",
  siret: process.env.INSTANCE_SIRET?.trim() || "",
  vat: process.env.INSTANCE_VAT?.trim() || "",
  legalForm: process.env.INSTANCE_LEGAL_FORM?.trim() || "",
  contactEmail:
    process.env.INSTANCE_CONTACT_EMAIL?.trim() ||
    process.env.SMTP_FROM?.trim() ||
    "admin@example.com",
  governingLaw: process.env.INSTANCE_GOVERNING_LAW?.trim() || "Your jurisdiction",
} as const;
