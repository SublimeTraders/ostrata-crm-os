import type { AppLocale } from "@/i18n/config";
import type { HelpSuggestion } from "@/lib/help/types";

export const PILOT_EMPTY_STATE_LEAD =
  "Ask in plain language or use slash commands. Pilot reads your schema, searches and creates records, opens live views, and answers platform questions with /guide.";

export const PILOT_EMPTY_STATE_SUGGESTIONS: readonly HelpSuggestion[] = [
  { label: "Create contact", text: "/create Annie Moreau as a contact" },
  { label: "List contacts", text: "/list contacts" },
  { label: "Live view", text: "Create a kanban of my deals by stage" },
  { label: "Find this month", text: "Find contacts created this month" },
  { label: "Platform help", text: "/guide how do permissions work?" },
  { label: "Create with fields", text: "/create contact name: Sarah Chen email: sarah@acme.com" },
] as const;

export const OPERATIONS_HELP_EXAMPLES: readonly string[] = [
  "/create contact — empty form to fill in",
  "/create Annie Moreau as a contact",
  "/create company Acme SAS",
  "/create contact first name: Annie last name: Moreau email: annie@acme.com",
  "/list contacts",
  "/find contacts created this month",
  "/list deals in stage negotiation",
  "Create a table of contacts created this month",
  "Create a kanban of my deals by stage",
  "/guide how do I connect Google Calendar?",
  "/guide how do I enrich a company from the French registry?",
  "/guide how do I enrich a company from Standard views?",
  "/guide how do I add a note on a contact?",
] as const;

const OPERATIONS_HELP_EXAMPLES_FR: readonly string[] = [
  "/create contact — formulaire vide à remplir",
  "/create Annie Moreau comme contact",
  "/create company Acme SAS",
  "/create contact prénom: Annie nom: Moreau courriel: annie@acme.com",
  "/list contacts",
  "/find contacts créés ce mois-ci",
  "/list affaires",
  "Crée un tableau des contacts créés ce mois-ci",
  "Crée un kanban de mes affaires par étape",
  "/guide comment connecter Google Calendar ?",
  "/guide comment enrichir une société depuis le registre français ?",
  "/guide comment enrichir une société depuis les vues standard ?",
  "/guide comment ajouter une note sur un contact ?",
] as const;

export const GUIDE_USAGE_EXAMPLES: readonly string[] = [
  "/guide how do permissions work?",
  "/guide how do I create a contact?",
  "/guide how do I connect Google Calendar?",
  "/guide how do I enrich a company from the French registry?",
  "/guide how do I enrich a company from Standard views?",
  "/guide what are live views?",
  "/guide how do I invite a member?",
  "/guide how do I add a note on a contact?",
] as const;

const GUIDE_USAGE_EXAMPLES_FR: readonly string[] = [
  "/guide comment fonctionnent les permissions ?",
  "/guide comment créer un contact ?",
  "/guide comment connecter Google Calendar ?",
  "/guide comment enrichir une société depuis le registre français ?",
  "/guide comment enrichir une société depuis les vues standard ?",
  "/guide que sont les vues dynamiques ?",
  "/guide comment inviter un membre ?",
  "/guide comment ajouter une note sur un contact ?",
] as const;

export function getOperationsHelpExamples(locale: AppLocale = "en"): readonly string[] {
  return locale === "fr" ? OPERATIONS_HELP_EXAMPLES_FR : OPERATIONS_HELP_EXAMPLES;
}

export function getGuideUsageExamples(locale: AppLocale = "en"): readonly string[] {
  return locale === "fr" ? GUIDE_USAGE_EXAMPLES_FR : GUIDE_USAGE_EXAMPLES;
}
