import { registryFetchJson } from "./registry-fetch";
import {
  rechercheEntrepriseSearchResponseSchema,
  type RechercheEntrepriseCompany,
  type RechercheEntrepriseSearchResponse,
} from "./types";
import { normalizeSiren } from "./vies-client";

export const RECHERCHE_ENTREPRISES_SEARCH_URL =
  "https://recherche-entreprises.api.gouv.fr/search";

export type RechercheEntreprisesSearchFilters = {
  code_postal?: string;
  code_naf?: string;
  departement?: string;
  region?: string;
  code_commune?: string;
  epci?: string;
  tranche_effectif?: string;
  categorie_entreprise?: string;
  date_creation?: string;
  etat_administratif?: string;
};

export type SearchCompaniesInput = {
  query: string;
  page?: number;
  perPage?: number;
  filters?: RechercheEntreprisesSearchFilters;
  skipRateLimit?: boolean;
  timeoutMs?: number;
};

export type SearchCompaniesResult = {
  companies: RechercheEntrepriseCompany[];
  total: number;
  page: number;
  perPage: number;
  totalPages: number;
};

/** Opaque handle for dependency injection in enrichment service. */
export type RechercheEntreprisesClient = {
  readonly kind: "recherche-entreprises";
};

export function createRechercheEntreprisesClient(): RechercheEntreprisesClient {
  return { kind: "recherche-entreprises" };
}

/** Normalize a SIREN (9 digits) or SIRET (14 digits) to a 9-digit SIREN. */
export function normalizeSirenOrSiret(value: string | null | undefined): string | null {
  const digits = value?.replace(/\D/g, "") ?? "";
  if (digits.length === 9) return digits;
  if (digits.length === 14) return digits.slice(0, 9);
  return null;
}

function buildSearchUrl(input: SearchCompaniesInput): string {
  const url = new URL(RECHERCHE_ENTREPRISES_SEARCH_URL);
  url.searchParams.set("q", input.query.trim());
  url.searchParams.set("page", String(input.page ?? 1));
  url.searchParams.set("per_page", String(input.perPage ?? 10));

  for (const [key, value] of Object.entries(input.filters ?? {})) {
    const trimmed = value?.trim();
    if (trimmed) {
      url.searchParams.set(key, trimmed);
    }
  }

  return url.toString();
}

function toSearchResult(response: RechercheEntrepriseSearchResponse): SearchCompaniesResult {
  return {
    companies: response.results,
    total: response.total_results,
    page: response.page,
    perPage: response.per_page,
    totalPages: response.total_pages,
  };
}

/** Search companies by free text, SIREN, or SIRET. Empty results are not an error. */
export async function searchCompanies(input: SearchCompaniesInput): Promise<SearchCompaniesResult> {
  const query = input.query.trim();
  if (!query) {
    return { companies: [], total: 0, page: 1, perPage: input.perPage ?? 10, totalPages: 0 };
  }

  const response = await registryFetchJson({
    url: buildSearchUrl(input),
    skipRateLimit: input.skipRateLimit,
    timeoutMs: input.timeoutMs,
    parse: (json) => rechercheEntrepriseSearchResponseSchema.parse(json),
  });

  return toSearchResult(response);
}

async function lookupCompanyBySirenDigits(
  siren: string,
  options?: Omit<SearchCompaniesInput, "query">,
): Promise<RechercheEntrepriseCompany | null> {
  const normalized = normalizeSiren(siren);
  if (!normalized) return null;

  const result = await searchCompanies({
    ...options,
    query: normalized,
    perPage: 1,
  });

  const exact = result.companies.find((company) => company.siren === normalized);
  return exact ?? result.companies[0] ?? null;
}

/** Lookup a company by 9-digit SIREN. Returns null when no match. */
export async function searchCompanyBySiren(
  clientOrSiren: RechercheEntreprisesClient | string,
  sirenOrOptions?: string | Omit<SearchCompaniesInput, "query">,
  maybeOptions?: Omit<SearchCompaniesInput, "query">,
): Promise<RechercheEntrepriseCompany | null> {
  if (typeof clientOrSiren === "string") {
    return lookupCompanyBySirenDigits(clientOrSiren, sirenOrOptions as Omit<SearchCompaniesInput, "query"> | undefined);
  }

  const siren = typeof sirenOrOptions === "string" ? sirenOrOptions : null;
  if (!siren) return null;
  return lookupCompanyBySirenDigits(siren, maybeOptions);
}

/** Lookup a company by 14-digit SIRET. Returns null when no match. */
export async function searchCompanyBySiret(
  siret: string,
  options?: Omit<SearchCompaniesInput, "query">,
): Promise<RechercheEntrepriseCompany | null> {
  const digits = siret.replace(/\D/g, "");
  if (digits.length !== 14) return null;

  const result = await searchCompanies({
    ...options,
    query: digits,
    perPage: 1,
  });

  const exact = result.companies.find(
    (company) => company.siege?.siret?.replace(/\D/g, "") === digits,
  );
  return exact ?? result.companies[0] ?? null;
}

/** Search companies by legal name. Returns all matches (may be empty). */
export async function searchCompaniesByName(
  clientOrName: RechercheEntreprisesClient | string,
  nameOrOptions?: string | Omit<SearchCompaniesInput, "query">,
  maybeOptions?: Omit<SearchCompaniesInput, "query">,
): Promise<RechercheEntrepriseCompany[]> {
  if (typeof clientOrName === "string") {
    const result = await searchCompanies({
      ...(nameOrOptions as Omit<SearchCompaniesInput, "query"> | undefined),
      query: clientOrName,
    });
    return result.companies;
  }

  const name = typeof nameOrOptions === "string" ? nameOrOptions : "";
  if (!name.trim()) return [];

  const result = await searchCompanies({
    ...maybeOptions,
    query: name,
  });
  return result.companies;
}
