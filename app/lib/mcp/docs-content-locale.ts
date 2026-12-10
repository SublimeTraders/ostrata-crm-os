import type { AppLocale } from "@/i18n/config";
import { HELP_CLAUDE_CUSTOM_CONNECTOR_IMAGE } from "@/lib/help/constants";

import {
  getMcpDocsGuideSections,
  MCP_TOOLS,
  type McpDocsGuideSection,
} from "@/lib/mcp/docs-content";

export const API_DOCS_NAV_MCP_TITLE = "MCP";

export const API_DOCS_NAV_MCP_TITLE_FR = "MCP";

const MCP_TOOL_DESCRIPTIONS_FR: Record<string, string> = {
  list_notes: "Lister les notes d'un enregistrement (plus récentes d'abord).",
  query_notes: "Rechercher le texte des notes, ou lister toutes les notes d'un enregistrement si query est omis et recordId est fourni.",
  create_note: "Ajouter une note à un enregistrement (source=system pour la prise de notes).",
  delete_note: "Supprimer une note par identifiant.",
  add_field:
    "Ajouter un champ. Lookup : lookup.targetObjectApiName. Select : options [{ label, apiName }].",
  update_field: "Mettre à jour une définition de champ, y compris les options de liste de sélection.",
};

export function getMcpDocsGuideSectionsForLocale(
  baseUrl: string,
  locale: AppLocale,
): McpDocsGuideSection[] {
  const sections = getMcpDocsGuideSections(baseUrl);
  if (locale !== "fr") {
    return sections;
  }

  return sections.map((section) => {
    if (section.id === "mcp-overview") {
      return {
        ...section,
        title: "Vue d'ensemble",
        keywords: ["mcp", "claude", "cursor", "protocole", "aperçu", "omk"],
        paragraphs: [
          "OSTRATA expose un serveur MCP distant pour que Claude, Cursor et d'autres clients MCP puissent rechercher et mettre à jour vos données CRM.",
          "Chaque membre crée sa propre connexion depuis Espace personnel → MCP. Les clés utilisent le préfixe omk_ et héritent du profil de permissions du membre — les mêmes limites qu'Opérations.",
        ],
      };
    }
    if (section.id === "mcp-authentication") {
      return {
        ...section,
        title: "Authentification",
        keywords: ["mcp", "auth", "oauth", "omk", "bearer", "claude desktop"],
        paragraphs: [
          "Envoyez Authorization: Bearer omk_VOTRE_CLE pour Claude Code ou Cursor.",
          "Claude Desktop et Claude web utilisent OAuth : collez OAuth Client ID et Secret dans les réglages avancés, puis connectez-vous lorsque Claude le demande.",
          "Les clés MCP membre (omk_) fonctionnent uniquement sur /api/mcp. Les clés d'intégration REST admin (osk_) fonctionnent uniquement sur /api/v1 — produits séparés.",
        ],
      };
    }
    if (section.id === "mcp-claude-code") {
      return {
        ...section,
        title: "Claude Code",
        paragraphs: ["Transport HTTP natif — aucun proxy requis."],
      };
    }
    if (section.id === "mcp-claude") {
      return {
        ...section,
        title: "Claude (connecteur personnalisé)",
        paragraphs: [
          "Dans Claude Desktop ou Claude web : Réglages → Connecteurs → Ajouter un connecteur personnalisé. Collez le nom, l'URL, l'OAuth Client ID et l'OAuth Client Secret depuis Espace personnel → MCP.",
          "Lors de la connexion, Claude ouvre le navigateur pour vous connecter à OSTRATA — même compte membre que celui qui a créé la connexion.",
        ],
        image: {
          src: HELP_CLAUDE_CUSTOM_CONNECTOR_IMAGE,
          alt: "Boîte de dialogue Claude Ajouter un connecteur personnalisé avec Nom, URL du serveur MCP distant et champs OAuth dans les réglages avancés",
        },
        codeBlocks: section.codeBlocks?.map((block) => ({
          ...block,
          label: "Exemple",
          code: `Nom : OSTRATA\nURL du serveur MCP distant : ${baseUrl.replace(/\/$/, "")}/api/mcp\nOAuth Client ID : omc_…\nOAuth Client Secret : ocs_…`,
        })),
      };
    }
    if (section.id === "mcp-cursor") {
      return {
        ...section,
        title: "Cursor",
        paragraphs: ["Ajoutez dans Réglages Cursor → MCP."],
      };
    }
    if (section.id === "mcp-tools") {
      return {
        ...section,
        title: "Outils",
        keywords: ["mcp", "outils", "list_objects", "search_records", "count_records", "enregistrements"],
        paragraphs: [
          "Appelez list_objects en premier pour découvrir les apiNames. search_records accepte query (recherche texte), des filtres structurés comme Pilot, et la pagination via offset + limit (50 max par page). Pour les totaux exacts, utilisez count_records — search est plafonné à l'affichage.",
          "add_field : pour un lookup, passez lookup.targetObjectApiName (lookupTargetObjectApiName à plat aussi). Pour une picklist, passez options avec label et apiName (name est un alias de label). Un select sans options est rejeté.",
        ],
        listItems: MCP_TOOLS.map((tool) => {
          const description = MCP_TOOL_DESCRIPTIONS_FR[tool.name] ?? tool.description;
          return `${tool.name} — ${description}`;
        }),
      };
    }
    return section;
  });
}
