/** Detect when the user wants a live view / generative UI — not a CRM record create. */

const VIEW_UI_PHRASE =
  /\b(kanban|pipeline\s+board|case\s+queue|live\s+view|mini\s*-?\s*app|list\s+view|interactive\s+(?:list\s+)?view|custom\s+view|specific\s+view|table\s+view|dashboard\s+view|data\s+table|data\s+grid|record\s+grid|spreadsheet\s+view|scatter\s*plot|scatterplot|bar\s+chart|pie\s+chart|line\s+chart|histogram|heatmap|funnel\s+chart)\b/;

const CREATE_VIEW_PHRASE =
  /\b(create|build|generate|make|design)\b[\s\S]{0,160}\b(live\s+view|kanban|dashboard(?:\s+view)?|report|board|(?:interactive\s+)?(?:list\s+)?view|table\s+view|chart|graph|visualization|scatter\s*plot|scatterplot|mini\s*-?\s*app|data\s+table|data\s+grid)\b/;

const ANALYTICS_LAYOUT_PHRASE =
  /\b(?:shows?|showing|with|include|add)\b[\s\S]{0,120}\b(?:scatter\s*plot|scatterplot|chart|graph|visualization|kpi|metric|breakdown|overview)\b/;

/** Filter-style chat list signals — not live views unless view language is also present. */
export const FILTERED_LIST_SIGNAL =
  /\b(?:without|with(?:out)?|missing|empty|blank|null|expiring|expires?|due|created|updated|this\s+month|last\s+month|this\s+week|last\s+week|today|yesterday|over|under|above|below|greater|less|at\s+least|stage|status|type|amount|sans|avec|vide|manquant|n[''](?:ont|a)\s+pas|n['']ayant\s+pas|pas\s+de|aucun|il\s+manque|d[eé]pourvu|expir|ce\s+mois|cette\s+semaine|mois\s+dernier|aujourd['']?hui|hier|plus\s+de|moins\s+de|sup[eé]rieur|inf[eé]rieur)\b/i;

function normalizeIntentText(text: string): string {
  return text
    .trim()
    .replace(/[.!?]+$/g, "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/\s+/g, " ")
    .toLowerCase();
}

/**
 * User explicitly asked to create/open a saved interactive view (kanban, vue,
 * dashboard, list view, etc.). Filter lists in chat do NOT qualify.
 */
export function isExplicitLiveViewRequest(text: string): boolean {
  const normalized = normalizeIntentText(text);
  if (!normalized) {
    return false;
  }

  if (VIEW_UI_PHRASE.test(normalized)) {
    return true;
  }

  if (/\b(cree(?:r)?|creer|fais(?:-moi)?|faites)\s+(?:une?\s+)?vue\b/.test(normalized)) {
    return true;
  }

  // FR open/show a view without create verb
  if (
    /\b(?:montre(?:[- ]moi)?|ouvre|afficher?|affiche)\s+(?:moi\s+)?(?:une?\s+)?(?:vue|kanban|tableau\s+de\s+bord)\b/.test(
      normalized,
    )
  ) {
    return true;
  }

  if (
    /\b(?:vue|kanban|tableau\s+de\s+bord)\s+(?:des?|de\s+mes|pour\s+(?:mes|les))\s+\w/.test(
      normalized,
    ) &&
    /\b(?:montre|ouvre|affiche|voir|gere|gerer|manage)\b/.test(normalized)
  ) {
    return true;
  }

  if (CREATE_VIEW_PHRASE.test(normalized)) {
    return true;
  }

  if (ANALYTICS_LAYOUT_PHRASE.test(normalized) && /\bview\b/.test(normalized)) {
    return true;
  }

  if (
    /\b(create|build|generate|make)\b[\s\S]{0,100}\b(by\s+stage|by\s+status|by\s+type|overview|breakdown)\b/.test(
      normalized,
    )
  ) {
    return true;
  }

  // Explicit "view for/of …" — not bare "list of contacts"
  if (
    /\b(?:interactive\s+)?(?:list\s+|table\s+)?view\s+(?:of|for)\s+(?:my\s+|all\s+(?:the\s+)?|the\s+)?\w/.test(
      normalized,
    )
  ) {
    return true;
  }

  if (
    /\b(?:table|list)\s+view\s+(?:of|for)\s+(?:my\s+|all\s+(?:the\s+)?|the\s+)?\w/.test(
      normalized,
    )
  ) {
    return true;
  }

  if (
    /\b(?:fields?\s+as\s+)?columns?\b/.test(normalized) &&
    /\b(?:list\s+view|table\s+view|view|grid|spreadsheet)\b/.test(normalized)
  ) {
    return true;
  }

  if (/\binteractive\b[\s\S]{0,60}\b(?:list|table|view|grid)\b/.test(normalized)) {
    return true;
  }

  if (
    /\b(tableau\s+de\s+bord|vue\s+dynamique|liste\s+interactive)\b/.test(normalized)
  ) {
    return true;
  }

  return false;
}

/**
 * True when the message asks for a table, list view, dashboard, kanban, report-as-view, etc.
 * Must run before record-create CRUD routing ("create a kanban of my deals" ≠ create deal).
 * Does NOT match ordinary filtered chat lists ("contacts without email").
 */
export function isLiveViewIntent(text: string): boolean {
  return isExplicitLiveViewRequest(text);
}
