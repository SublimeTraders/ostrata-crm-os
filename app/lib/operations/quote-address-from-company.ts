import {
  lookupDisplayKey,
  lookupSchemaIdKey,
} from "@/lib/operations/record-display";
import {
  mergeAddressIntoValues,
  readAddressParts,
  writeAddressParts,
} from "@/lib/workspace/address-field";
import { getPilotRecord } from "@/lib/workspace/pilot-records";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import type { SupabaseClient } from "@supabase/supabase-js";

const QUOTE_ADDRESS_FIELD = "address";
const QUOTE_COMPANY_FIELD = "company";
const QUOTE_CONTACT_FIELD = "contact";
const DEAL_COMPANY_FIELD = "company";

export function applyQuoteAddressFromCompanyParts(
  values: Record<string, string>,
  companyAddress: Partial<ReturnType<typeof readAddressParts>>,
  options?: { overwrite?: boolean },
): Record<string, string> {
  return mergeAddressIntoValues(QUOTE_ADDRESS_FIELD, values, companyAddress, options);
}

export function applyQuoteCompanyLookup(
  values: Record<string, string>,
  input: {
    companyId: string;
    companyName: string;
    companiesSchemaId: string;
    overwrite?: boolean;
  },
): Record<string, string> {
  const companyId = input.companyId.trim();
  if (!companyId) {
    return values;
  }

  const overwrite = input.overwrite ?? false;
  const next = { ...values };

  if (overwrite || !next[QUOTE_COMPANY_FIELD]?.trim()) {
    next[QUOTE_COMPANY_FIELD] = companyId;
    next[lookupDisplayKey(QUOTE_COMPANY_FIELD)] = input.companyName.trim();
    next[lookupSchemaIdKey(QUOTE_COMPANY_FIELD)] = input.companiesSchemaId;
  }

  return next;
}

function addressPartsFromRecordCustomData(
  customData: Record<string, unknown>,
): Partial<ReturnType<typeof readAddressParts>> {
  const asStrings = Object.fromEntries(
    Object.entries(customData).map(([key, value]) => [key, String(value ?? "")]),
  ) as Record<string, string>;

  const parts = readAddressParts(QUOTE_ADDRESS_FIELD, asStrings);
  const countryFromField = asStrings.country?.trim();
  if (countryFromField && !parts.country) {
    parts.country = countryFromField;
  }
  return parts;
}

function companyAddressFromCustomData(
  companyCustomData: Record<string, unknown>,
): Partial<ReturnType<typeof readAddressParts>> {
  return addressPartsFromRecordCustomData(companyCustomData);
}

export function applyQuoteContactLookup(
  values: Record<string, string>,
  input: {
    contactId: string;
    contactName: string;
    contactsSchemaId: string;
    overwrite?: boolean;
  },
): Record<string, string> {
  const contactId = input.contactId.trim();
  if (!contactId) {
    return values;
  }

  const overwrite = input.overwrite ?? false;
  const next = { ...values };

  if (overwrite || !next[QUOTE_CONTACT_FIELD]?.trim()) {
    next[QUOTE_CONTACT_FIELD] = contactId;
    next[lookupDisplayKey(QUOTE_CONTACT_FIELD)] = input.contactName.trim();
    next[lookupSchemaIdKey(QUOTE_CONTACT_FIELD)] = input.contactsSchemaId;
  }

  return next;
}

/**
 * Copies company lookup + address onto a quote from a company record id.
 */
export async function resolveQuoteFieldsFromCompany(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    schemas: CustomObjectSchemaListItem[];
    companyRecordId: string;
    values: Record<string, string>;
    overwrite?: boolean;
  },
): Promise<{ ok: true; values: Record<string, string> } | { ok: false; error: string }> {
  const companyId = input.companyRecordId.trim();
  if (!companyId) {
    return { ok: true, values: input.values };
  }

  const companiesSchema = input.schemas.find((schema) => schema.name === "Companies");
  if (!companiesSchema) {
    return { ok: true, values: input.values };
  }

  const companyResult = await getPilotRecord(supabase, {
    organizationId: input.organizationId,
    schema: companiesSchema,
    recordId: companyId,
  });

  if (!companyResult.ok) {
    return { ok: false, error: companyResult.error };
  }

  let next = applyQuoteCompanyLookup(input.values, {
    companyId,
    companyName: companyResult.record.name,
    companiesSchemaId: companiesSchema.id,
    overwrite: input.overwrite,
  });

  next = applyQuoteAddressFromCompanyParts(
    next,
    companyAddressFromCustomData(companyResult.record.customData),
    { overwrite: input.overwrite },
  );

  return { ok: true, values: next };
}

/**
 * Copies contact lookup + address onto a quote from a contact record id.
 */
export async function resolveQuoteFieldsFromContact(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    schemas: CustomObjectSchemaListItem[];
    contactRecordId: string;
    values: Record<string, string>;
    overwrite?: boolean;
  },
): Promise<{ ok: true; values: Record<string, string> } | { ok: false; error: string }> {
  const contactId = input.contactRecordId.trim();
  if (!contactId) {
    return { ok: true, values: input.values };
  }

  const contactsSchema = input.schemas.find((schema) => schema.name === "Contacts");
  if (!contactsSchema) {
    return { ok: true, values: input.values };
  }

  const contactResult = await getPilotRecord(supabase, {
    organizationId: input.organizationId,
    schema: contactsSchema,
    recordId: contactId,
  });

  if (!contactResult.ok) {
    return { ok: false, error: contactResult.error };
  }

  let next = applyQuoteContactLookup(input.values, {
    contactId,
    contactName: contactResult.record.name,
    contactsSchemaId: contactsSchema.id,
    overwrite: input.overwrite,
  });

  next = applyQuoteAddressFromCompanyParts(
    next,
    addressPartsFromRecordCustomData(contactResult.record.customData),
    { overwrite: input.overwrite },
  );

  return { ok: true, values: next };
}

/**
 * Copies company lookup + address onto a quote (via deal → company).
 */
export async function resolveQuoteAddressFromDeal(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    schemas: CustomObjectSchemaListItem[];
    dealRecordId: string;
    values: Record<string, string>;
    overwrite?: boolean;
  },
): Promise<{ ok: true; values: Record<string, string> } | { ok: false; error: string }> {
  const dealId = input.dealRecordId.trim();
  if (!dealId) {
    return { ok: true, values: input.values };
  }

  const dealsSchema = input.schemas.find((schema) => schema.name === "Deals");
  const companiesSchema = input.schemas.find((schema) => schema.name === "Companies");
  if (!dealsSchema || !companiesSchema) {
    return { ok: true, values: input.values };
  }

  const dealResult = await getPilotRecord(supabase, {
    organizationId: input.organizationId,
    schema: dealsSchema,
    recordId: dealId,
  });

  if (!dealResult.ok) {
    return { ok: false, error: dealResult.error };
  }

  const companyId = String(dealResult.record.customData[DEAL_COMPANY_FIELD] ?? "").trim();
  if (!companyId) {
    return { ok: true, values: input.values };
  }

  const companyResult = await getPilotRecord(supabase, {
    organizationId: input.organizationId,
    schema: companiesSchema,
    recordId: companyId,
  });

  if (!companyResult.ok) {
    return { ok: false, error: companyResult.error };
  }

  let next = applyQuoteCompanyLookup(input.values, {
    companyId,
    companyName: companyResult.record.name,
    companiesSchemaId: companiesSchema.id,
    overwrite: input.overwrite,
  });

  next = applyQuoteAddressFromCompanyParts(
    next,
    companyAddressFromCustomData(companyResult.record.customData),
    { overwrite: input.overwrite },
  );

  return { ok: true, values: next };
}

export function extractCompanyAddressForQuote(
  companyCustomData: Record<string, unknown>,
): Record<string, string> {
  const asStrings = Object.fromEntries(
    Object.entries(companyCustomData).map(([key, value]) => [key, String(value ?? "")]),
  ) as Record<string, string>;
  const parts = readAddressParts(QUOTE_ADDRESS_FIELD, asStrings);
  const countryFromField = asStrings.country?.trim();
  if (countryFromField && !parts.country) {
    parts.country = countryFromField;
  }
  return writeAddressParts(QUOTE_ADDRESS_FIELD, parts);
}
