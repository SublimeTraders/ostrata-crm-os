import type { AppLocale } from "@/i18n/config";
import type { SlashCommand } from "@/lib/operations/types";

/** Zero-LLM slash commands kept after Pilot rewrite. Others → natural language + skills. */
const EN_SLASH_COMMANDS: readonly SlashCommand[] = [
  {
    id: "create",
    name: "create",
    label: "Create",
    description: "Add a new record on any object",
    usage: "/create <object>",
    example: "/create contact name: Sarah Chen email: sarah@acme.com",
  },
  {
    id: "list",
    name: "list",
    label: "List",
    description: "List records for an object type, with optional filters",
    usage: "/list <object> [filters]",
    example: "/list deals in stage negotiation",
  },
  {
    id: "find",
    name: "find",
    label: "Find",
    description: "Search records with filters (natural language works too)",
    usage: "/find <object> <filters>",
    example: "/find contacts created this month",
  },
  {
    id: "guide",
    name: "guide",
    label: "Guide",
    description: "Ask how the platform works — setup, views, integrations, permissions",
    usage: "/guide <your question>",
    example: "/guide how do I connect Google Calendar?",
  },
] as const;

const FR_SLASH_OVERRIDES: Record<
  SlashCommand["id"],
  Pick<SlashCommand, "label" | "description" | "example">
> = {
  create: {
    label: "Créer",
    description: "Ajouter un enregistrement sur n'importe quel objet",
    example: "/create contact prénom: Sarah nom: Chen courriel: sarah@acme.com",
  },
  list: {
    label: "Lister",
    description: "Lister les enregistrements d'un type d'objet, avec filtres optionnels",
    example: "/list affaires",
  },
  find: {
    label: "Rechercher",
    description: "Rechercher des enregistrements avec filtres (le langage naturel fonctionne aussi)",
    example: "/find contacts créés ce mois-ci",
  },
  guide: {
    label: "Guide",
    description: "Demander comment fonctionne la plateforme — configuration, vues, intégrations, permissions",
    example: "/guide comment connecter Google Calendar ?",
  },
};

/** @deprecated Use `getSlashCommands(locale)` for localized labels. */
export const PILOT_SLASH_COMMANDS = EN_SLASH_COMMANDS;

export function getSlashCommands(locale: AppLocale = "en"): SlashCommand[] {
  if (locale !== "fr") {
    return [...EN_SLASH_COMMANDS];
  }

  return EN_SLASH_COMMANDS.map((cmd) => ({
    ...cmd,
    ...FR_SLASH_OVERRIDES[cmd.id],
  }));
}

export function filterSlashCommands(
  query: string,
  locale: AppLocale = "en",
): SlashCommand[] {
  const commands = getSlashCommands(locale);
  const q = query.trim().toLowerCase();
  if (!q) return commands;
  return commands.filter(
    (cmd) =>
      cmd.name.includes(q) ||
      cmd.label.toLowerCase().includes(q) ||
      cmd.description.toLowerCase().includes(q),
  );
}

export function findSlashCommand(
  name: string,
  locale: AppLocale = "en",
): SlashCommand | undefined {
  const normalized = name.replace(/^\//, "").toLowerCase();
  // Soft alias: /help → /guide
  const key = normalized === "help" ? "guide" : normalized;
  return getSlashCommands(locale).find((c) => c.name === key || c.id === key);
}
