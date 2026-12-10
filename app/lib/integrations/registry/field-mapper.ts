import { addressSubfieldKey } from "@/lib/workspace/address-field";
import { COMPANIES_SIREN_FIELD_API } from "@/lib/workspace/contacts-schema";

import { legalFormLabelFromCode } from "./legal-form-labels";
import { industryApiNameFromNaf } from "./naf-industry-map";
import type { EnrichmentPatch, RechercheEntrepriseCompany } from "./types";
import { deriveFrVatFromSiren, validateVatNumber } from "./vies-client";
import { normalizeSirenOrSiret } from "./recherche-entreprises-client";

const ADDRESS_FIELD_API = "address";

const EMPLOYEE_BAND_MIDPOINT: Record<string, number> = {
  NN: 0,
  "00": 0,
  "01": 2,
  "02": 4,
  "03": 8,
  "11": 15,
  "12": 35,
  "21": 75,
  "22": 150,
  "31": 225,
  "32": 375,
  "41": 750,
  "42": 1500,
  "51": 3500,
  "52": 7500,
  "53": 10000,
};

function mapLegalStatus(etat: string | undefined): string | null {
  const code = etat?.trim().toUpperCase();
  if (code === "A") {
    return "active";
  }
  if (code === "C") {
    return "closed";
  }
  if (code) {
    return "inactive";
  }
  return null;
}

function mapEmployeeCount(band: string | undefined): string | null {
  if (!band?.trim()) {
    return null;
  }
  const midpoint = EMPLOYEE_BAND_MIDPOINT[band.trim()];
  return midpoint != null ? String(midpoint) : null;
}

function buildStreetLine(siege: NonNullable<RechercheEntrepriseCompany["siege"]>): string {
  if (siege.adresse?.trim()) {
    return siege.adresse.trim();
  }
  const parts = [siege.numero_voie, siege.type_voie, siege.libelle_voie]
    .map((part) => (typeof part === "string" ? part.trim() : ""))
    .filter(Boolean);
  return parts.join(" ");
}

function mapAddressPatch(company: RechercheEntrepriseCompany): EnrichmentPatch {
  const siege = company.siege;
  if (!siege) {
    return {};
  }

  const patch: EnrichmentPatch = {};
  const street = buildStreetLine(siege);
  if (street) {
    patch[addressSubfieldKey(ADDRESS_FIELD_API, "street")] = street;
  }
  const complement =
    typeof siege.complement_adresse === "string" ? siege.complement_adresse.trim() : "";
  if (complement) {
    patch[addressSubfieldKey(ADDRESS_FIELD_API, "street2")] = complement;
  }
  const postal = siege.code_postal?.trim();
  if (postal) {
    patch[addressSubfieldKey(ADDRESS_FIELD_API, "postal_code")] = postal;
  }
  const city = siege.libelle_commune?.trim() || siege.commune?.trim();
  if (city) {
    patch[addressSubfieldKey(ADDRESS_FIELD_API, "city")] = city;
  }
  patch[addressSubfieldKey(ADDRESS_FIELD_API, "country")] = "FR";
  return patch;
}

function latestRevenue(company: RechercheEntrepriseCompany): string | null {
  const finances = company.finances;
  if (!finances) {
    return null;
  }

  const years = Object.keys(finances)
    .map((year) => Number.parseInt(year, 10))
    .filter((year) => Number.isFinite(year))
    .sort((a, b) => b - a);

  for (const year of years) {
    const ca = finances[String(year)]?.ca;
    if (typeof ca === "number" && Number.isFinite(ca)) {
      return String(Math.round(ca));
    }
  }

  return null;
}

function formatIsoDateOnly(raw: string | undefined): string | null {
  if (!raw?.trim()) {
    return null;
  }
  const parsed = Date.parse(raw);
  if (!Number.isFinite(parsed)) {
    return raw.trim();
  }
  return new Date(parsed).toISOString().slice(0, 10);
}

export type MapCompanyRegistryOptions = {
  includeIndustry?: boolean;
  enrichmentDate?: string;
};

/**
 * Map a recherche-entreprises company payload to a Companies custom_data patch.
 */
export async function mapRechercheCompanyToPatch(
  company: RechercheEntrepriseCompany,
  options?: MapCompanyRegistryOptions,
): Promise<EnrichmentPatch> {
  const siren = normalizeSirenOrSiret(company.siren);
  const patch: EnrichmentPatch = {};
  if (siren) {
    patch[COMPANIES_SIREN_FIELD_API] = siren;
  }

  const name = company.nom_complet?.trim() || company.nom_raison_sociale?.trim();
  if (name) {
    patch.name = name;
  }

  const siretRaw = company.siege?.siret?.trim();
  if (siretRaw) {
    const normalizedSiret = normalizeSirenOrSiret(siretRaw);
    if (normalizedSiret) {
      patch.siret = normalizedSiret;
    }
  }

  const naf = company.activite_principale?.trim();
  if (naf) {
    patch.naf_code = naf;
    if (options?.includeIndustry !== false) {
      const industry = industryApiNameFromNaf(naf);
      if (industry) {
        patch.industry = industry;
      }
    }
  }

  const legalForm = legalFormLabelFromCode(company.nature_juridique);
  if (legalForm) {
    patch.legal_form = legalForm;
  }

  const registrationDate = formatIsoDateOnly(company.date_creation ?? undefined);
  if (registrationDate) {
    patch.registration_date = registrationDate;
  }

  const legalStatus = mapLegalStatus(company.etat_administratif ?? undefined);
  if (legalStatus) {
    patch.legal_status = legalStatus;
  }

  const employeeCount = mapEmployeeCount(company.tranche_effectif_salarie ?? undefined);
  if (employeeCount) {
    patch.employee_count = employeeCount;
  }

  const revenue = latestRevenue(company);
  if (revenue) {
    patch.annual_revenue = revenue;
  }

  if (siren) {
    const vat = deriveFrVatFromSiren(siren);
    if (vat) {
      const validation = await validateVatNumber(vat);
      if (validation?.valid !== false) {
        patch.vat_number = vat;
      }
    }
  }

  Object.assign(patch, mapAddressPatch(company));
  patch.country = "FR";

  if (options?.enrichmentDate) {
    patch.enrichment_date = options.enrichmentDate;
  }

  patch.source = "registry";

  return patch;
}
