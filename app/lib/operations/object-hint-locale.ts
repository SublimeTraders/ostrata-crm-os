/** French colloquial object names → schema apiName slug (normalized, no accents). */
export const FR_OBJECT_HINT_SYNONYMS: Record<string, string> = {
  societe: "companies",
  societes: "companies",
  entreprise: "companies",
  entreprises: "companies",
  affaire: "deals",
  affaires: "deals",
  devis: "quotes",
  tache: "tasks",
  taches: "tasks",
  evenement: "events",
  evenements: "events",
  contact: "contacts",
  contacts: "contacts",
  commande: "orders",
  commandes: "orders",
  produit: "products",
  produits: "products",
  contrat: "contracts",
  contrats: "contracts",
  prospect: "leads",
  prospects: "leads",
  cas: "cases",
  opportunite: "deals",
  opportunites: "deals",
  pipeline: "deals",
  pipelines: "deals",
  siren: "companies",
  siret: "companies",
  registre: "companies",
  dirigeant: "contacts",
  dirigeants: "contacts",
  bodacc: "companies",
  enrichir: "companies",
};

export function normalizeObjectHintToken(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^a-z0-9]/g, "");
}

const VIEW_CREATE_PREFIX =
  /^(?:cree(?:r)?|créer|create|fais(?:-moi)?|fait(?:es)?|genere(?:r)?|génère(?:r)?|make|build|show|open|design)\s+(?:moi\s+)?(?:une?\s+)?(?:vue\s+)?/i;

const VIEW_LAYOUT_COMBO =
  /^(?:liste\s+et\s+kanban|kanban\s+et\s+liste|list\s+and\s+kanban|kanban\s+and\s+list|liste\s+et\s+tableau|tableau\s+et\s+liste)\s+/i;

/** "kanban et une liste pour…" / "une liste et un kanban pour…" */
const VIEW_LAYOUT_COMBO_WITH_ARTICLE =
  /^(?:kanban\s+et\s+(?:une\s+)?liste|(?:une\s+)?liste\s+et\s+(?:un\s+)?kanban)\s+/i;

const VIEW_LAYOUT_PREFIX =
  /^(?:kanban|liste(?:s)?|lists?|table(?:au)?x?|charts?|graph(?:ique)?s?|boards?|dashboards?|reports?|vues?|pipelines?|queues?)\s+/i;

const OBJECT_INTRO_PREFIX =
  /^(?:(?:pour|for|of)\s+(?:les?|l[ae]s?|mes|the|my)\s+|(?:des|de\s+mes)\s+|(?:les|des)\s+)/i;

const TRAILING_OBJECT_PHRASE =
  /(?:pour|for|sur|de)\s+(?:mes|my|les|the|des|de\s+mes|l[ae]s?)?\s*([\p{L}][\p{L}\p{N}'-]*)\s*$/iu;

/** Accent-insensitive tokens for synonym matching in free text. */
export function tokenizeObjectHintText(text: string): string[] {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

function extractTrailingObjectHint(text: string): string | null {
  const match = text.trim().match(TRAILING_OBJECT_PHRASE);
  return match?.[1]?.trim() ?? null;
}

function stripPossessiveIntro(text: string): string {
  return text.replace(/^(?:mes|my|les|the|des|de\s+mes)\s+/i, "").trim();
}

/** Strip view layout words and FR/EN object intro phrases (e.g. "kanban pour les "). */
export function stripViewCommandNoise(text: string): string {
  let remainder = text.trim();

  const createMatch = remainder.match(VIEW_CREATE_PREFIX);
  if (createMatch) {
    remainder = remainder.slice(createMatch[0].length).trim();
  }

  let changed = true;

  while (changed && remainder) {
    changed = false;
    const comboArticleMatch = remainder.match(VIEW_LAYOUT_COMBO_WITH_ARTICLE);
    if (comboArticleMatch) {
      remainder = remainder.slice(comboArticleMatch[0].length).trim();
      changed = true;
      continue;
    }
    const comboMatch = remainder.match(VIEW_LAYOUT_COMBO);
    if (comboMatch) {
      remainder = remainder.slice(comboMatch[0].length).trim();
      changed = true;
      continue;
    }
    const layoutMatch = remainder.match(VIEW_LAYOUT_PREFIX);
    if (layoutMatch) {
      remainder = remainder.slice(layoutMatch[0].length).trim();
      changed = true;
      continue;
    }
    const introMatch = remainder.match(OBJECT_INTRO_PREFIX);
    if (introMatch) {
      remainder = remainder.slice(introMatch[0].length).trim();
      changed = true;
    }
  }

  const trailing =
    extractTrailingObjectHint(remainder) ?? extractTrailingObjectHint(text);
  if (trailing) {
    return stripPossessiveIntro(trailing);
  }

  return stripPossessiveIntro(remainder);
}
