import type { AppLocale } from "@/i18n/config";
import type { HelpSuggestion } from "@/lib/help/types";

export type PilotEmptyStateCopy = {
  lead: string;
  tryAsking: string;
  commands: string;
  suggestions: readonly HelpSuggestion[];
};

const EN_COPY: PilotEmptyStateCopy = {
  lead: "Ask in plain language or use slash commands. {pilotName} reads your schema, searches and creates records, opens live views, and answers platform questions with /guide.",
  tryAsking: "Try asking",
  commands: "Commands",
  suggestions: [
    { label: "Create contact", text: "/create Annie Moreau as a contact" },
    { label: "List contacts", text: "/list contacts" },
    { label: "Live view", text: "Create a kanban of my deals by stage" },
    { label: "Find this month", text: "Find contacts created this month" },
    { label: "Platform help", text: "/guide how do permissions work?" },
    {
      label: "Create with fields",
      text: "/create contact name: Sarah Chen email: sarah@acme.com",
    },
  ],
};

const FR_COPY: PilotEmptyStateCopy = {
  lead: "Posez vos questions en langage naturel ou utilisez les commandes slash. {pilotName} lit votre schéma, recherche et crée des enregistrements, ouvre des vues live et répond aux questions plateforme avec /guide.",
  tryAsking: "Essayez par exemple",
  commands: "Commandes",
  suggestions: [
    { label: "Créer un contact", text: "/create Annie Moreau comme contact" },
    { label: "Lister les contacts", text: "/list contacts" },
    { label: "Vue live", text: "Crée un kanban de mes affaires par étape" },
    { label: "Ce mois-ci", text: "Trouver les contacts créés ce mois-ci" },
    { label: "Aide plateforme", text: "/guide comment fonctionnent les permissions ?" },
    {
      label: "Créer avec champs",
      text: "/create contact prénom: Sarah nom: Chen courriel: sarah@acme.com",
    },
  ],
};

export function getPilotEmptyStateCopy(locale: AppLocale): PilotEmptyStateCopy {
  return locale === "fr" ? FR_COPY : EN_COPY;
}
