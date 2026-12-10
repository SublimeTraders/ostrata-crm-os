import { normalizeSirenOrSiret } from "@/lib/integrations/registry/recherche-entreprises-client";
import type { RechercheEntrepriseCompany } from "@/lib/integrations/registry/types";
import type { PilotCompanyCreateFlowMatch } from "@/lib/operations/types";

export function formatCompanySearchRow(
  company: RechercheEntrepriseCompany,
  index: number,
): PilotCompanyCreateFlowMatch & { index: number } {
  const siren = normalizeSirenOrSiret(company.siren) ?? company.siren;
  const label =
    company.nom_complet?.trim() ||
    company.nom_raison_sociale?.trim() ||
    company.sigle?.trim() ||
    siren;
  const address = [
    company.siege?.adresse,
    company.siege?.code_postal,
    company.siege?.libelle_commune,
  ]
    .filter(Boolean)
    .join(", ");
  return {
    index,
    siren,
    name: label,
    address: address || null,
  };
}

export function formatCompanySearchRows(
  companies: RechercheEntrepriseCompany[],
): PilotCompanyCreateFlowMatch[] {
  return companies.map((company, index) => {
    const row = formatCompanySearchRow(company, index);
    return { siren: row.siren, name: row.name, address: row.address };
  });
}
