import type { AppLocale } from "@/i18n/config";
import { toApiName } from "@/lib/workspace/api-name";
import { DEFAULT_OBJECT_SCHEMAS } from "@/lib/workspace/default-object-schemas";

/** French display labels for standard object apiNames (from default-object-schemas). */
const FR_OBJECT_LABELS: Record<string, string> = {
  companies: "Entreprises",
  contacts: "Contacts",
  dashboards: "Tableaux de bord",
  leads: "Pistes",
  deals: "Opportunités",
  deal_products: "Produits de l'opportunité",
  products: "Produits",
  cases: "Cas",
  tasks: "Tâches",
  users: "Utilisateurs",
  events: "Événements",
  contracts: "Contrats",
  orders: "Commandes",
  order_products: "Produits de commande",
  quotes: "Devis",
  quote_items: "Lignes de devis",
};

/** French display labels for standard field apiNames, keyed by object apiName. */
const FR_FIELD_LABELS: Record<string, Record<string, string>> = {
  companies: {
    name: "Nom",
    type: "Type",
    industry: "Secteur",
    annual_revenue: "Chiffre d'affaires annuel",
    employee_count: "Effectif",
    website: "Site web",
    country: "Pays",
    address: "Adresse",
    phone: "Téléphone",
    parent_company: "Société mère",
    source: "Source",
    description: "Description",
    siren: "SIREN",
    siret: "SIRET",
    vat_number: "Numéro de TVA",
    legal_form: "Forme juridique",
    naf_code: "Code NAF",
    registration_date: "Date d'immatriculation",
    legal_status: "Statut légal",
    enrichment_date: "Date d'enrichissement",
    bodacc_last_event: "Dernier événement BODACC",
    bodacc_alert: "Alerte BODACC",
  },
  contacts: {
    first_name: "Prénom",
    last_name: "Nom",
    email: "E-mail",
    phone: "Téléphone",
    title: "Intitulé",
    company: "Entreprise",
    reports_to: "Supérieur hiérarchique",
    birthdate: "Date de naissance",
    address: "Adresse",
    lifecycle_stage: "Étape du cycle de vie",
    description: "Description",
    contact_source: "Source du contact",
    registry_role: "Rôle registre",
    registry_import_date: "Date d'import registre",
    is_registry_contact: "Contact registre",
  },
  leads: {
    first_name: "Prénom",
    last_name: "Nom",
    company_name: "Nom de l'entreprise",
    email: "E-mail",
    phone: "Téléphone",
    lead_source: "Source de piste",
    status: "Statut",
    description: "Description",
  },
  deals: {
    name: "Nom",
    amount: "Montant",
    stage: "Étape",
    probability: "Probabilité",
    close_date: "Date de clôture",
    primary_contact: "Contact principal",
    company: "Entreprise",
    description: "Description",
  },
  deal_products: {
    line_number: "Numéro de ligne",
    deal: "Opportunité",
    product: "Produit",
    quantity: "Quantité",
    unit_price: "Prix unitaire",
    discount: "Remise",
    description: "Description",
  },
  products: {
    name: "Nom",
    sku: "SKU",
    family: "Famille",
    list_price: "Prix catalogue",
    active: "Actif",
    description: "Description",
  },
  cases: {
    case_number: "Numéro de cas",
    subject: "Objet",
    company: "Entreprise",
    contact: "Contact",
    status: "Statut",
    priority: "Priorité",
    description: "Description",
  },
  tasks: {
    title: "Titre",
    assignee: "Assigné à",
    due_date: "Date d'échéance",
    status: "Statut",
    priority: "Priorité",
    related_to: "Lié à",
    comments: "Commentaires",
    set_reminder: "Définir un rappel",
    reminder_at: "Rappel le",
    reminder_sent_at: "Rappel envoyé le",
    owner: "Propriétaire",
  },
  users: {
    name: "Nom",
    email: "E-mail",
  },
  events: {
    subject: "Objet",
    start_datetime: "Début",
    end_datetime: "Fin",
    contact: "Contact",
    deal: "Opportunité",
    location: "Lieu",
    description: "Description",
    meeting_link: "Lien de réunion",
    google_calendar_event_id: "ID événement Google Calendar",
  },
  contracts: {
    contract_number: "Numéro de contrat",
    name: "Nom",
    company: "Entreprise",
    start_date: "Date de début",
    end_date: "Date de fin",
    status: "Statut",
  },
  dashboards: {
    name: "Titre",
    position: "Position",
    page_layout_id: "Identifiant de mise en page",
  },
  orders: {
    order_number: "Numéro de commande",
    name: "Nom",
    company: "Entreprise",
    contract: "Contrat",
    deal: "Opportunité",
    order_date: "Date de commande",
    status: "Statut",
  },
  order_products: {
    line_number: "Numéro de ligne",
    order: "Commande",
    product: "Produit",
    quantity: "Quantité",
    unit_price: "Prix unitaire",
  },
  quotes: {
    quote_number: "Numéro de devis",
    name: "Nom",
    deal: "Opportunité",
    company: "Entreprise",
    contact: "Contact",
    expiration_date: "Date d'expiration",
    address: "Adresse",
    status: "Statut",
    total: "Total",
  },
  quote_items: {
    line_number: "Numéro de ligne",
    quote: "Devis",
    product: "Produit",
    quantity: "Quantité",
    unit_price: "Prix unitaire",
    discount: "Remise",
    line_total: "Total ligne",
  },
};

const STANDARD_OBJECT_API_NAMES = new Set(
  DEFAULT_OBJECT_SCHEMAS.map((schema) => toApiName(schema.name)),
);

export function isStandardSchemaApiName(apiName: string): boolean {
  return STANDARD_OBJECT_API_NAMES.has(apiName);
}

export function getLocalizedSchemaObjectName(
  locale: AppLocale | string,
  apiName: string,
  fallback: string,
): string {
  if (locale !== "fr") {
    return fallback;
  }
  return FR_OBJECT_LABELS[apiName] ?? fallback;
}

export function getLocalizedSchemaFieldName(
  locale: AppLocale | string,
  objectApiName: string,
  fieldApiName: string,
  fallback: string,
): string {
  if (locale !== "fr") {
    return fallback;
  }
  if (fieldApiName === "owner") {
    return FR_FIELD_LABELS[objectApiName]?.[fieldApiName] ?? "Propriétaire";
  }
  return FR_FIELD_LABELS[objectApiName]?.[fieldApiName] ?? fallback;
}
