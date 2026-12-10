import type { HelpGuideSection } from "@/lib/help/types";

export function getGettingStartedSectionsFr(): HelpGuideSection[] {
  return [
    {
      id: "getting-started",
      title: "Premiers pas avec OSTRATA",
      keywords: [
        "démarrage",
        "introduction",
        "aperçu",
        "espace de travail",
        "pilot",
        "crm",
        "start",
        "intro",
        "guide",
        "configuration",
        "wizard",
      ],
      paragraphs: [
        "OSTRATA est un espace de travail CRM où vous gérez des enregistrements (contacts, affaires, objets personnalisés) et travaillez avec Pilot — un assistant IA — dans Opérations.",
        "Les administrateurs configurent le modèle de données et les accès dans Configuration. Les membres passent la plupart de leur temps dans Opérations (chat) et Vues (vues dynamiques).",
        "À la première connexion, un guide de configuration vous accompagne (intégrations d’espace pour les admins, connexions personnelles pour tous). Rouvrez-le à tout moment via la pastille Config. à côté de Aide dans la barre du haut.",
        "Utilisez un langage naturel pour les tâches CRM (recherche, création, mise à jour). Utilisez /guide pour apprendre comment la plateforme fonctionne.",
      ],
      listItems: [
        "Opérations — discutez avec Pilot ; fils de discussion, commandes slash, fiches d'enregistrement",
        "Vues — mini-applications générées par l'IA à partir de vos données",
        "Configuration (admin) — objets, champs, permissions, intégrations, clés API",
        "Espace personnel — connectez votre calendrier, Gmail et Telegram",
        "Guide de configuration — checklist + conseils ; pastille de progression dans la nav",
      ],
      relatedLinks: [
        { label: "Objets et enregistrements", href: "#crm-objects-and-records" },
        { label: "Champs et types de champs", href: "#crm-fields-and-types" },
        { label: "Relations", href: "#crm-relationships" },
        { label: "Guide Opérations", href: "#operations-overview" },
        { label: "Vues dynamiques", href: "#views-overview" },
      ],
    },
  ];
}
