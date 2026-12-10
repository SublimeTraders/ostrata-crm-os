import { buildLiveViewDesignVerificationBlock } from "@/lib/ai/live-view-design-modification";
import { buildLiveViewInteractionVerificationBlock } from "@/lib/ai/live-view-interaction-verification";
import type { AppLocale } from "@/i18n/config";
import { inferLiveViewFiltersFromPrompt } from "@/lib/live-views/live-view-prompt-filters";

export const LIVE_VIEW_CHART_KEY_HINTS = `
Dataset keys follow \`<schema_api_prefix>_<suffix>\` using the object's **api name** (singular), e.g. \`company_by_created_date\` not \`companies_...\`.
Bind with \`data-key\` + \`data-chart\` on \`.ostrata-chart\`, or \`OSTRATA.renderDataset(el, 'key', 'donut')\`.
**Never** put query strings in \`data-key\` (wrong: \`company_by_created_date?from=...\`). For from/to date filters use \`data-live-chart="created_date"\` — see binding instructions.
Runtime also builds missing keys from seeded records via \`OSTRATA.resolveDataset(key)\`.
Chart kinds: bar, horizontal, stacked-bar, line, area, pie, donut, funnel, scatter, waterfall, treemap, gauge.
`.trim();

const LIVE_VIEW_FR_USER_INSTRUCTION =
  "Rédigez tout le contenu visible de la vue (titres, libellés, boutons, messages d'état vide) en français (fr-FR).";

function generationLabels(locale: AppLocale) {
  if (locale === "fr") {
    return {
      userRequest: "Demande utilisateur",
      filterPrefix: "Filtre de date appliqué : créé",
      chartSection: "## Clés graphiques et jeux de données",
      datasetSection:
        "## Catalogue de jeux de données pré-agrégés (lier les widgets via OSTRATA.renderDataset)",
      emptyDatasets: "(aucun jeu de données — l'espace de travail peut être vide pour ce filtre)",
      closing: "Générez maintenant le document HTML complet de la vue live.",
      frenchInstruction: LIVE_VIEW_FR_USER_INSTRUCTION,
    };
  }
  return {
    userRequest: "User request",
    filterPrefix: "Date filter applied: created",
    chartSection: "## Chart & dataset keys",
    datasetSection:
      "## Pre-aggregated dataset catalog (bind widgets to these keys via OSTRATA.renderDataset)",
    emptyDatasets: "(no datasets — workspace may be empty for this filter)",
    closing: "Generate the complete HTML live view document now.",
    frenchInstruction: null,
  };
}

export function buildGenerationUserPrompt(input: {
  locale?: AppLocale;
  userPrompt: string;
  datasetCatalog: string;
  bindingInstructions: string;
}): string {
  const locale = input.locale ?? "en";
  const labels = generationLabels(locale);
  const inferred = inferLiveViewFiltersFromPrompt(input.userPrompt);
  const filterNote = inferred?.created_date_range
    ? `${labels.filterPrefix} ${inferred.created_date_range.replace(/_/g, " ")}`
    : null;

  const interactionVerify = buildLiveViewInteractionVerificationBlock(input.userPrompt);
  const designVerify = buildLiveViewDesignVerificationBlock(input.userPrompt);

  return [
    labels.frenchInstruction,
    `${labels.userRequest}: ${input.userPrompt.trim()}`,
    filterNote,
    interactionVerify,
    designVerify,
    "",
    labels.chartSection,
    LIVE_VIEW_CHART_KEY_HINTS,
    "",
    labels.datasetSection,
    input.datasetCatalog || labels.emptyDatasets,
    "",
    input.bindingInstructions,
    "",
    labels.closing,
  ]
    .filter(Boolean)
    .join("\n");
}

function modifyLabels(locale: AppLocale) {
  if (locale === "fr") {
    return {
      originalPrompt: "Demande initiale",
      regenerate: "Régénérez la vue à partir de la demande initiale.",
      changeRequest: "Demande de modification",
      chartSection: "## Clés graphiques et jeux de données",
      datasetSection:
        "## Catalogue de jeux de données pré-agrégés (lier les widgets via OSTRATA.renderDataset)",
      emptyDatasets: "(aucun jeu de données — l'espace de travail peut être vide pour ce filtre)",
      currentHtml: "## HTML actuel",
      closing: "Retournez le document HTML complet mis à jour.",
      frenchInstruction: LIVE_VIEW_FR_USER_INSTRUCTION,
      trailing: [
        "Appliquez la demande de modification à la lettre — ex. icônes crayon par ligne, noms d'entreprise via OSTRATA.displayValue, lignes modifiables via data-edit-record / data-row-record (édition par défaut), détail lecture seule uniquement si demandé.",
        "Si les colonnes de recherche affichent des UUID, corrigez avec displayValue ou customData.<field>__display.",
        "Pour le kanban : modifiez le HTML/JS existant sur place — ajoutez des champs aux cartes, corrigez les gestionnaires de dépôt, utilisez updateRecord avec les api names des listes ; ne remplacez pas par un widget data-kanban vide.",
        "Pour les graphiques : liez data-key + data-chart (donut, pie, bar, line, etc.) sur les conteneurs .ostrata-chart — utilisez les clés exactes du catalogue ; mettez les titres dans des <h3> HTML, pas dans le renderer.",
        "Pour les boutons de création : data-create-record + data-schema-id (ou data-schema) — ouvre la barre latérale de création à gauche ; jamais de bouton mort ou placeholder onclick.",
        "Pour les boutons de suppression : data-delete-record + data-record-id + data-schema-id par ligne — ouvre la boîte de dialogue de confirmation via le runtime.",
        "Pour les enregistrements liés/enfants : data-toggle-related sur les boutons Afficher/Masquer les liés avec data-record-id + data-schema-id — le runtime rend les tableaux imbriqués via OSTRATA.fetchRelatedRecords.",
        "Pour le design visuel (taille, couleur, espacement, mise en page) : utilisez <style id=\"live-view-user-styles\">, data-metric-size, data-chart-colors et/ou le CSS de mise en page. Appliquez chaque partie de la demande.",
      ],
    };
  }
  return {
    originalPrompt: "Original prompt",
    regenerate: "Regenerate the view from the original prompt.",
    changeRequest: "Change request",
    chartSection: "## Chart & dataset keys",
    datasetSection:
      "## Pre-aggregated dataset catalog (bind widgets to these keys via OSTRATA.renderDataset)",
    emptyDatasets: "(no datasets — workspace may be empty for this filter)",
    currentHtml: "## Current HTML",
    closing: "Return the complete updated HTML document.",
    frenchInstruction: null,
    trailing: [
      "Apply the change request literally — e.g. pencil icons per row, company names via OSTRATA.displayValue, editable rows via data-edit-record / data-row-record (edit default), read-only detail only when requested.",
      "If lookup columns show UUIDs, fix them using displayValue or customData.<field>__display.",
      "For kanban: edit the existing board HTML/JS in place — add fields to cards, fix drop handlers, use updateRecord with picklist api names; do not replace with an empty data-kanban widget.",
      "For charts: wire `data-key` + `data-chart` (e.g. donut, pie, bar, line) on `.ostrata-chart` containers — use exact keys from the dataset catalog; put titles in HTML `<h3>` not inside the chart renderer.",
      "For create buttons: use `data-create-record` + `data-schema-id` (or `data-schema` api name) — opens the runtime create sidebar on the left; never a dead button or `onclick` placeholder.",
      "For delete buttons: use `data-delete-record` + `data-record-id` + `data-schema-id` per row — opens confirm dialog via runtime.",
      "For related/child records under a parent row: use `data-toggle-related` on Show/Hide related buttons with `data-record-id` + `data-schema-id` on the row or button — runtime renders nested related tables via `OSTRATA.fetchRelatedRecords`. Do not write custom expand JS that only toggles label text.",
      'For visual design (size, color, spacing, layout): use `<style id="live-view-user-styles">`, `data-metric-size`, `data-chart-colors`, and/or layout CSS — see Visual design section above. Apply every part of the change request.',
    ],
  };
}

export function buildModifyUserPrompt(input: {
  locale?: AppLocale;
  originalPrompt: string;
  changeRequest: string;
  regenerateFromPrompt: boolean;
  designModifyHint: string;
  interactionVerify: string | null;
  designVerify: string | null;
  datasetCatalog: string;
  bindingInstructions: string;
  currentHtml: string;
}): string {
  const locale = input.locale ?? "en";
  const labels = modifyLabels(locale);

  return [
    labels.frenchInstruction,
    `${labels.originalPrompt}: ${input.originalPrompt}`,
    input.regenerateFromPrompt
      ? labels.regenerate
      : `${labels.changeRequest}: ${input.changeRequest}`,
    input.designModifyHint,
    input.interactionVerify,
    input.designVerify,
    "",
    labels.chartSection,
    LIVE_VIEW_CHART_KEY_HINTS,
    "",
    labels.datasetSection,
    input.datasetCatalog || labels.emptyDatasets,
    "",
    input.bindingInstructions,
    "",
    labels.currentHtml,
    input.currentHtml.slice(0, 120000),
    "",
    labels.closing,
    ...labels.trailing,
  ]
    .filter(Boolean)
    .join("\n");
}
