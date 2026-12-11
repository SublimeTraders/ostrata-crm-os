// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-nocheck -- OSS stub: references stubbed FR marketing content with incomplete types
import type { AppLocale } from "@/i18n/config";
import { FR_MARKETING_OVERLAYS } from "@/lib/site/pages/content/fr/marketing-fr";
import type { SitePageSeoDefaults } from "@/lib/site/site-page-registry";

type LocaleSeoPatch = Partial<
  Pick<SitePageSeoDefaults, "title" | "description" | "ogTitle" | "ogDescription">
>;

const FR_SEO_BY_CANONICAL_KEY: Record<string, LocaleSeoPatch> = {
  "static:home": {
    title: "CRM conversationnel pour PME | OSTRATA",
    description:
      "Définissez votre schéma, travaillez avec Pilot : créez, recherchez, mettez à jour, épinglez des vues. Données workspace hébergées dans l'UE, exploitées depuis Paris.",
    ogTitle: "CRM conversationnel pour PME | OSTRATA",
    ogDescription:
      "Définissez votre schéma, travaillez avec Pilot : créez, recherchez, mettez à jour, épinglez des vues. Données workspace hébergées dans l'UE, exploitées depuis Paris.",
  },
  "static:blog": {
    title: "Actualités IA CRM — OSTRATA",
    description:
      "Actualités et analyses sur le CRM piloté par l'IA : mises à jour produit, guides et conseils de l'équipe OSTRATA.",
    ogTitle: "Actualités IA CRM — OSTRATA",
    ogDescription:
      "Actualités et analyses sur le CRM piloté par l'IA : mises à jour produit, guides et conseils de l'équipe OSTRATA.",
  },
  "static:help": {
    title: "Aide — OSTRATA",
    description:
      "Aide plateforme OSTRATA : Opérations, vues dynamiques, configuration, intégrations et commandes Pilot.",
    ogTitle: "Aide — OSTRATA",
    ogDescription:
      "Guides pour Opérations, vues dynamiques, configuration, permissions, intégrations et commandes slash.",
  },
  "static:privacy": {
    title: "Confidentialité — OSTRATA",
    description: "Politique de confidentialité d'OSTRATA.",
    ogTitle: "Confidentialité — OSTRATA",
    ogDescription: "Comment OSTRATA traite vos données personnelles.",
  },
  "static:terms": {
    title: "Conditions — OSTRATA",
    description: "Conditions d'utilisation d'OSTRATA.",
    ogTitle: "Conditions — OSTRATA",
    ogDescription: "Conditions générales d'utilisation de la plateforme OSTRATA.",
  },
  "static:docsApi": {
    title: "CRM API | OSTRATA",
    description:
      "API CRM headless : objets, champs et enregistrements via REST avec clés Bearer à périmètre. Même gouvernance que les membres en Opérations.",
    ogTitle: "CRM API | OSTRATA",
    ogDescription:
      "API CRM headless : objets, champs et enregistrements via REST avec clés Bearer à périmètre. Même gouvernance que les membres en Opérations.",
  },
  "static:docsMcp": {
    title: "Documentation MCP — OSTRATA",
    description:
      "Connectez Claude, ChatGPT et d'autres clients MCP à votre CRM avec des clés omk_ personnelles.",
    ogTitle: "Documentation MCP — OSTRATA",
    ogDescription:
      "Serveur MCP distant sur /api/mcp — clés membres, configuration Claude Code et référence des outils.",
  },
  "static:featuresIndex": {
    title: "CRM headless | OSTRATA",
    description:
      "CRM headless pour équipes : Opérations en chat, schéma personnalisé, vues dynamiques, API, MCP et intégrations. Toutes les capacités OSTRATA.",
    ogTitle: "CRM headless | OSTRATA",
    ogDescription:
      "CRM headless pour équipes : Opérations en chat, schéma personnalisé, vues dynamiques, API, MCP et intégrations. Toutes les capacités OSTRATA.",
  },
  "static:pricing": {
    title: "Offres | OSTRATA",
    description:
      "CRM gratuit {upToPeople}. PRO à partir de 17,10 € HT / siège / mois en annuel (205,20 € HT / an). Commencez gratuitement — sans carte. Sièges payants pour MCP, API et multi-comptes.",
    ogTitle: "Offres | OSTRATA",
    ogDescription:
      "CRM gratuit {upToPeople}. PRO à partir de 17,10 € HT / siège / mois en annuel (205,20 € HT / an). Commencez gratuitement — sans carte. Sièges payants pour MCP, API et multi-comptes.",
  },
  "static:guideConversationalCrm": {
    title: "CRM conversationnel pour PME — le guide complet | OSTRATA",
    description:
      "CRM conversationnel pour PME : pilotez fiches clients, relances et devis en langage naturel. Guide complet 2026 pour équipes commerciales industrielles.",
    ogTitle: "CRM conversationnel pour PME — le guide complet | OSTRATA",
    ogDescription:
      "CRM conversationnel pour PME : pilotez fiches clients, relances et devis en langage naturel. Guide complet 2026 pour équipes commerciales industrielles.",
  },
  "static:guideAiCrm": {
    title: "CRM IA pour PME — le guide complet | OSTRATA",
    description:
      "CRM IA pour PME : une IA qui crée les fiches, enrichit les données et prépare les relances à votre place. Guide complet 2026 — schéma flexible, hébergement UE.",
    ogTitle: "CRM IA pour PME — le guide complet | OSTRATA",
    ogDescription:
      "CRM IA pour PME : une IA qui crée les fiches, enrichit les données et prépare les relances à votre place. Guide complet 2026 — schéma flexible, hébergement UE.",
  },
  "static:guideSirenEnrichment": {
    title: "Enrichissement SIREN dans le CRM | OSTRATA",
    description:
      "Enrichissez contacts et entreprises avec SIREN/INSEE dans Ostrata. CRM schéma-flexible, Pilot IA, hébergé UE. Commencez gratuitement. PRO dès 17,10 € HT/siège/mois.",
    ogTitle: "Enrichissement SIREN dans le CRM | OSTRATA",
    ogDescription:
      "Enrichissez contacts et entreprises avec SIREN/INSEE dans Ostrata. CRM schéma-flexible, Pilot IA, hébergé UE. Commencez gratuitement. PRO dès 17,10 € HT/siège/mois.",
  },
  "static:guideCrmMcp": {
    title: "CRM MCP pour Claude et Cursor | OSTRATA",
    description:
      "Connectez Claude ou Cursor à Ostrata via MCP (siège PRO). CRM schéma-flexible, Pilot IA, SIREN, hébergé UE. Commencez gratuitement. PRO dès 17,10 € HT/siège/mois.",
    ogTitle: "CRM MCP pour Claude et Cursor | OSTRATA",
    ogDescription:
      "Connectez Claude ou Cursor à Ostrata via MCP (siège PRO). CRM schéma-flexible, Pilot IA, SIREN, hébergé UE. Commencez gratuitement. PRO dès 17,10 € HT/siège/mois.",
  },
  mcp: {
    title: "CRM MCP | OSTRATA",
    description:
      "CRM utilisable via MCP (Claude, ChatGPT, etc.) : clés personnelles pour rechercher et mettre à jour des enregistrements selon votre profil.",
    ogTitle: "CRM MCP | OSTRATA",
    ogDescription:
      "CRM utilisable via MCP (Claude, ChatGPT, etc.) : clés personnelles pour rechercher et mettre à jour des enregistrements selon votre profil.",
  },
  schema: {
    title: "CRM objets personnalisés | OSTRATA",
    description:
      "Schéma CRM flexible : objets personnalisés, champs custom et types riches. Pilot opère directement sur le modèle de votre espace de travail.",
    ogTitle: "CRM objets personnalisés | OSTRATA",
    ogDescription:
      "Schéma CRM flexible : objets personnalisés, champs custom et types riches. Pilot opère directement sur le modèle de votre espace de travail.",
  },
  "small-business": {
    title: "CRM PME français | OSTRATA",
    description:
      "CRM pour PME : pipeline partagé, chat Opérations et vues épinglées. Données workspace hébergées dans l'UE — sans admin CRM à plein temps.",
    ogTitle: "CRM PME français | OSTRATA",
    ogDescription:
      "CRM pour PME : pipeline partagé, chat Opérations et vues épinglées. Données workspace hébergées dans l'UE — sans admin CRM à plein temps.",
  },
  "french-registry": {
    title: "CRM SIREN | OSTRATA",
    description:
      "Enrichissement registre / SIREN : recherchez une société et appliquez les champs officiels INSEE depuis Opérations ou les vues standard.",
    ogTitle: "CRM SIREN | OSTRATA",
    ogDescription:
      "Enrichissement registre / SIREN : recherchez une société et appliquez les champs officiels INSEE depuis Opérations ou les vues standard.",
  },
};

export function applyLocaleSeoDefaults(
  canonicalKey: string,
  locale: AppLocale,
  seo: SitePageSeoDefaults,
): SitePageSeoDefaults {
  if (locale !== "fr") return seo;

  const staticPatch = FR_SEO_BY_CANONICAL_KEY[canonicalKey];
  const marketingPatch = FR_MARKETING_OVERLAYS[canonicalKey];
  const marketingTitle = marketingPatch?.headline
    ? `${marketingPatch.headline} | OSTRATA`
    : undefined;
  const marketingDescription = marketingPatch?.lede;

  const patch = staticPatch ?? {
    title: marketingTitle,
    description: marketingDescription,
    ogTitle: marketingTitle,
    ogDescription: marketingDescription,
  };

  if (!patch.title && !patch.description && !patch.ogTitle && !patch.ogDescription) {
    return seo;
  }

  return {
    ...seo,
    title: patch.title ?? seo.title,
    description: patch.description ?? seo.description,
    ogTitle: patch.ogTitle ?? seo.ogTitle,
    ogDescription: patch.ogDescription ?? seo.ogDescription,
  };
}
