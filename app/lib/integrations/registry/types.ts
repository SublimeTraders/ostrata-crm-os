import { z } from "zod";

/** Head office establishment from recherche-entreprises. */
export const rechercheEntrepriseSiegeSchema = z
  .object({
    siret: z.string().optional().nullable(),
    adresse: z.string().optional().nullable(),
    code_postal: z.string().optional().nullable(),
    commune: z.string().optional().nullable(),
    libelle_commune: z.string().optional().nullable(),
    departement: z.string().optional().nullable(),
    region: z.string().optional().nullable(),
    activite_principale: z.string().optional().nullable(),
    date_creation: z.string().optional().nullable(),
    date_debut_activite: z.string().optional().nullable(),
    date_fermeture: z.string().optional().nullable(),
    etat_administratif: z.string().optional().nullable(),
    tranche_effectif_salarie: z.string().optional().nullable(),
    est_siege: z.boolean().optional().nullable(),
  })
  .passthrough();

export type RechercheEntrepriseSiege = z.infer<typeof rechercheEntrepriseSiegeSchema>;

const dirigeantBaseSchema = z
  .object({
    type_dirigeant: z.string().optional().nullable(),
    type: z.string().optional().nullable(),
    nom: z.string().optional().nullable(),
    prenom: z.string().optional().nullable(),
    prenoms: z.string().optional().nullable(),
    qualite: z.string().optional().nullable(),
    fonction: z.string().optional().nullable(),
    date_de_naissance: z.string().optional().nullable(),
    date_naissance: z.string().optional().nullable(),
    annee_de_naissance: z.string().optional().nullable(),
    nationalite: z.string().optional().nullable(),
    siren: z.string().optional().nullable(),
    denomination: z.string().optional().nullable(),
    raison_sociale: z.string().optional().nullable(),
  })
  .passthrough();

/** Natural person officer (dirigeant PP). */
export const dirigeantPersonnePhysiqueSchema = dirigeantBaseSchema;
/** Legal entity officer (dirigeant PM). */
export const dirigeantPersonneMoraleSchema = dirigeantBaseSchema;

export const dirigeantSchema = dirigeantBaseSchema;

export type DirigeantPersonnePhysique = z.infer<typeof dirigeantPersonnePhysiqueSchema>;
export type DirigeantPersonneMorale = z.infer<typeof dirigeantPersonneMoraleSchema>;
export type Dirigeant = z.infer<typeof dirigeantSchema>;

/** Dirigeant row from recherche-entreprises (alias used by import service). */
export type RechercheDirigeant = Dirigeant;

export function isDirigeantPersonnePhysique(
  dirigeant: Dirigeant,
): dirigeant is DirigeantPersonnePhysique {
  if (
    dirigeant.type_dirigeant === "personne physique" ||
    dirigeant.type_dirigeant === "PP" ||
    dirigeant.type === "PP"
  ) {
    return true;
  }
  if (
    dirigeant.type_dirigeant === "personne morale" ||
    dirigeant.type_dirigeant === "PM" ||
    dirigeant.type === "PM"
  ) {
    return false;
  }
  return Boolean(dirigeant.nom?.trim()) && !dirigeant.denomination?.trim() && !dirigeant.raison_sociale?.trim();
}

export function isDirigeantPersonneMorale(
  dirigeant: Dirigeant,
): dirigeant is DirigeantPersonneMorale {
  return !isDirigeantPersonnePhysique(dirigeant);
}

const financesYearSchema = z
  .object({
    ca: z.number().optional().nullable(),
    resultat_net: z.number().optional().nullable(),
  })
  .passthrough();

/** Single company result from recherche-entreprises. */
export const rechercheEntrepriseCompanySchema = z
  .object({
    siren: z.string(),
    nom_complet: z.string().optional().nullable(),
    nom_raison_sociale: z.string().optional().nullable(),
    sigle: z.string().optional().nullable(),
    nombre_etablissements: z.number().optional().nullable(),
    nombre_etablissements_ouverts: z.number().optional().nullable(),
    siege: rechercheEntrepriseSiegeSchema.optional().nullable(),
    activite_principale: z.string().optional().nullable(),
    activite_principale_naf25: z.string().optional().nullable(),
    nature_juridique: z.string().optional().nullable(),
    section_activite_principale: z.string().optional().nullable(),
    date_creation: z.string().optional().nullable(),
    date_fermeture: z.string().optional().nullable(),
    etat_administratif: z.string().optional().nullable(),
    tranche_effectif_salarie: z.string().optional().nullable(),
    annee_tranche_effectif_salarie: z.string().optional().nullable(),
    categorie_entreprise: z.string().optional().nullable(),
    dirigeants: z.array(dirigeantSchema).optional().nullable(),
    finances: z.record(financesYearSchema).optional().nullable(),
    tva: z.array(z.string()).optional().nullable(),
    statut_diffusion: z.string().optional().nullable(),
  })
  .passthrough();

export type RechercheEntrepriseCompany = z.infer<typeof rechercheEntrepriseCompanySchema>;

export const rechercheEntrepriseSearchResponseSchema = z.object({
  results: z.array(rechercheEntrepriseCompanySchema),
  total_results: z.number(),
  page: z.number(),
  per_page: z.number(),
  total_pages: z.number(),
});

export type RechercheEntrepriseSearchResponse = z.infer<
  typeof rechercheEntrepriseSearchResponseSchema
>;

const bodaccRecordFieldsSchema = z
  .object({
    numerosiren: z.string().optional().nullable(),
    typeavis: z.string().optional().nullable(),
    typeavis_lib: z.string().optional().nullable(),
    dateparution: z.string().optional().nullable(),
    familleavis_lib: z.string().optional().nullable(),
  })
  .passthrough();

/** BODACC commercial announcement record (OpenDataSoft v2.1). */
export const bodaccRecordSchema = z
  .object({
    id: z.string().optional(),
    recordid: z.string().optional(),
    publicationavis: z.string().optional().nullable(),
    parution: z.string().optional().nullable(),
    dateparution: z.string().optional().nullable(),
    numeroannonce: z.number().optional().nullable(),
    typeavis: z.string().optional().nullable(),
    typeavis_lib: z.string().optional().nullable(),
    familleavis: z.string().optional().nullable(),
    familleavis_lib: z.string().optional().nullable(),
    numerodepartement: z.string().optional().nullable(),
    departement_nom_officiel: z.string().optional().nullable(),
    region_code: z.number().optional().nullable(),
    region_nom_officiel: z.string().optional().nullable(),
    tribunal: z.string().optional().nullable(),
    commercant: z.string().optional().nullable(),
    ville: z.string().optional().nullable(),
    registre: z.array(z.string()).optional().nullable(),
    cp: z.string().optional().nullable(),
    url_complete: z.string().optional().nullable(),
    listepersonnes: z.string().optional().nullable(),
    depot: z.string().optional().nullable(),
    jugement: z.string().optional().nullable(),
    acte: z.string().optional().nullable(),
    modificationsgenerales: z.string().optional().nullable(),
    radiationaurcs: z.string().optional().nullable(),
    fields: bodaccRecordFieldsSchema.optional().nullable(),
  })
  .passthrough()
  .refine((record) => Boolean(record.id?.trim() || record.recordid?.trim()), {
    message: "BODACC record requires id or recordid",
  });

export type BodaccRecord = z.infer<typeof bodaccRecordSchema>;

export const bodaccRecordsResponseSchema = z.object({
  total_count: z.number(),
  results: z.array(bodaccRecordSchema),
});

export type BodaccRecordsResponse = z.infer<typeof bodaccRecordsResponseSchema>;

export const viesCheckResponseSchema = z
  .object({
    countryCode: z.string().optional(),
    vatNumber: z.string().optional(),
    requestDate: z.string().optional(),
    valid: z.boolean().optional(),
    requestIdentifier: z.string().optional(),
    name: z.string().optional().nullable(),
    address: z.string().optional().nullable(),
    userError: z.string().optional().nullable(),
  })
  .passthrough();

export type ViesCheckResponse = z.infer<typeof viesCheckResponseSchema>;

export type RegistryFieldSource = "manual" | "registry";

export type RegistryEnrichmentMode = "auto" | "manual" | "approved";

export type EnrichmentPatch = Record<string, string>;

export type EnrichmentDiffField = {
  fieldApiName: string;
  current: string | null;
  incoming: string;
};

export type EnrichmentDiffResult = {
  applied: EnrichmentDiffField[];
  skipped: EnrichmentDiffField[];
  pending: EnrichmentDiffField[];
};

export type RegistryEnrichmentContext = {
  organizationId: string;
  userId: string;
  supabase: import("@supabase/supabase-js").SupabaseClient;
};
