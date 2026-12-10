import type { AppLocale } from "@/i18n/config";
import { helpDocumentationLinkMarkdown, helpPublicUrl } from "@/lib/help/constants";
import {
  getGuideUsageExamples,
  getOperationsHelpExamples,
} from "@/lib/help/examples";
import { getSlashCommands } from "@/lib/operations/slash-commands";

export function formatOperationsHelpMarkdown(locale: AppLocale = "en"): string {
  const commandLines = getSlashCommands(locale).map(
    (cmd) => `**/${cmd.name}** — ${cmd.description}\n  \`${cmd.example}\``,
  );

  if (locale === "fr") {
    return [
      "Posez vos questions en langage courant ou utilisez les commandes slash. Pilot s'appuie sur le schéma de votre espace pour rechercher et créer des enregistrements, puis affiche les résultats dans le fil.",
      "",
      "**Aide plateforme** — utilisez `/guide <question>` ou demandez « comment… ? » pour la configuration, les vues, les intégrations, les permissions et l'utilisation de Pilot.",
      "",
      ...commandLines,
      "",
      "Exemples :",
      ...getOperationsHelpExamples(locale).map((line) => `• ${line}`),
      "",
      helpDocumentationLinkMarkdown(locale),
    ].join("\n");
  }

  return [
    "Ask in plain language or use slash commands. Pilot uses your workspace schema to search and create records, then shows results in the thread.",
    "",
    "**Platform help** — use `/guide <question>` or ask “how do I…?” for setup, views, integrations, permissions, and how to use Pilot.",
    "",
    ...commandLines,
    "",
    "Examples:",
    ...getOperationsHelpExamples(locale).map((line) => `• ${line}`),
    "",
    helpDocumentationLinkMarkdown(locale),
  ].join("\n");
}

export function formatOperationsHelpPlainText(
  origin?: string,
  locale: AppLocale = "en",
): string {
  const docsUrl = helpPublicUrl(origin);
  const commandLines = getSlashCommands(locale).map(
    (cmd) => `/${cmd.name} — ${cmd.description}\n  ${cmd.example}`,
  );

  if (locale === "fr") {
    return [
      "Discutez avec Pilot en langage courant — recherche, création et mise à jour d'enregistrements CRM, calendrier et Gmail (si connecté).",
      "",
      "Aide plateforme : /guide <question> — configuration, vues, intégrations (sans affecter les requêtes CRM).",
      "",
      "Commandes :",
      ...commandLines,
      "",
      "Telegram :",
      "/new — nouveau fil",
      "/history — fils récents",
      "/app — ouvrir l'app OSTRATA",
      "/unlink — déconnecter Telegram",
      "/help — ce message",
      "",
      "Exemples :",
      ...getOperationsHelpExamples(locale).map((line) => `• ${line}`),
      "",
      `Documentation : ${docsUrl}`,
    ].join("\n");
  }

  return [
    "Chat with Pilot in plain language — search, create, and update CRM records, calendar, and Gmail (when connected).",
    "",
    "Platform help: /guide <question> — setup, views, integrations (without affecting CRM queries).",
    "",
    "Commands:",
    ...commandLines,
    "",
    "Telegram:",
    "/new — fresh thread",
    "/history — recent threads",
    "/app — open the OSTRATA app",
    "/unlink — disconnect Telegram",
    "/help — this message",
    "",
    "Examples:",
    ...getOperationsHelpExamples(locale).map((line) => `• ${line}`),
    "",
    `Documentation: ${docsUrl}`,
  ].join("\n");
}

export function formatGuideUsageMarkdown(locale: AppLocale = "en"): string {
  if (locale === "fr") {
    return [
      "**/guide** — demandez comment fonctionne OSTRATA (configuration, vues, intégrations, permissions).",
      "",
      "Usage : `/guide <votre question>`",
      "",
      "Exemples :",
      ...getGuideUsageExamples(locale).map((line) => `• ${line}`),
    ].join("\n");
  }

  return [
    "**/guide** — ask how OSTRATA works (setup, views, integrations, permissions).",
    "",
    "Usage: `/guide <your question>`",
    "",
    "Examples:",
    ...getGuideUsageExamples(locale).map((line) => `• ${line}`),
  ].join("\n");
}

export function formatRetrievedHelpForPrompt(
  sections: {
    id: string;
    title: string;
    body: string;
  }[],
  locale: AppLocale = "en",
): string {
  if (sections.length === 0) {
    return locale === "fr"
      ? "(Aucune section d'aide correspondante.)"
      : "(No matching help sections found.)";
  }

  return sections
    .map((section) => `### ${section.title} (#${section.id})\n${section.body}`)
    .join("\n\n");
}

/** Direct answer from retrieved docs when AI is unavailable or returns nothing. */
export function formatGuideAnswerFromSections(
  sections: { id: string; title: string; body: string }[],
): string {
  if (sections.length === 0) {
    return "";
  }

  const parts = sections.slice(0, 3).map((section) => {
    const excerpt =
      section.body.length > 900 ? `${section.body.slice(0, 897).trimEnd()}…` : section.body;
    return `**${section.title}**\n\n${excerpt}`;
  });

  return parts.join("\n\n");
}
