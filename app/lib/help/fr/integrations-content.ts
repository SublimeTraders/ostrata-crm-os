import type { HelpGuideSection } from "@/lib/help/types";

export function getIntegrationsSectionsFr(): HelpGuideSection[] {
  return [
    {
      id: "integrations-overview",
      title: "Intégrations",
      keywords: ["integrations", "intégrations", "connect", "connecter", "google", "telegram", "oauth"],
      paragraphs: ["Connectez des services externes pour étendre Pilot."],
      guideBlocks: [
        {
          title: "À quoi sert cette page",
          paragraphs: [
            "Choisissez les intégrations à configurer pour cet espace de travail. Chaque carte ouvre une page de configuration dédiée.",
          ],
        },
        {
          title: "Intégrations disponibles",
          listItems: [
            "Google — Drive de l'espace de travail (admin) plus Calendar et Gmail personnels (chaque membre)",
            "Telegram — activation du bot de l'espace de travail, puis liaison de compte par membre",
            "Registre français — enrichissement SIREN et BODACC à la demande pour les Sociétés (activation admin)",
            "MCP — les membres connectent Claude ou Cursor depuis Espace personnel → MCP (clés omk_ personnelles ; siège PRO requis pour ce membre)",
            "Webhooks — événements CRM sortants et points d'entrée JSON entrants (Setup → Webhooks) ; s'associe bien aux outils d'automatisation (ex. n8n)",
          ],
        },
        {
          title: "Espace de travail vs personnel",
          listItems: [
            "Espace de travail — l'administrateur connecte une fois ; s'applique à tous les membres (Google Drive, activation Telegram)",
            "Personnel — chaque membre se connecte via Espace personnel → Connexion (Calendar, Gmail, Telegram) ou Espace personnel → MCP (outils IA)",
          ],
          tip: "Ouvrez la carte d'intégration pour des instructions pas à pas propres à ce service.",
        },
      ],
      relatedLinks: [{ label: "Connecter Claude (MCP)", href: "#personal-mcp" }],
    },
    {
      id: "integrations-google",
      title: "Google",
      keywords: [
        "google",
        "drive",
        "calendar",
        "calendrier",
        "google calendar",
        "gmail",
        "oauth",
        "connect",
        "connecter",
        "actualiser",
        "index",
        "indexation",
        "cooldown",
      ],
      paragraphs: [
        "Connectez Google Drive de l'espace (jusqu'à deux comptes). Gmail et Calendar personnels se connectent séparément.",
      ],
      guideBlocks: [
        {
          title: "À quoi sert cette page",
          paragraphs: [
            "Autorisez Google Drive au niveau de l'espace pour que Pilot puisse rechercher les fichiers partagés avec le(s) compte(s) connecté(s).",
            "Les anciens liens Google Drive ont été déconnectés lors de la mise à jour des connexions — les admins doivent reconnecter Drive ici une fois.",
          ],
        },
        {
          title: "Google Drive (ici)",
          listItems: [
            "Connecter — l'administrateur se connecte avec un compte Google qui possède ou peut accéder aux fichiers d'équipe",
            "Jusqu'à deux comptes Drive par espace — Pilot recherche dans tous les Drives connectés",
            "Déconnecter — révoque cette connexion Drive pour l'espace",
            "Actualiser l'index — réindexe manuellement les fichiers Drive pour la recherche Pilot (administrateurs)",
          ],
        },
        {
          title: "Actualisation de l'index Drive (manuelle)",
          paragraphs: [
            "Une fois Drive connecté, OSTRATA construit un index consultable pour Pilot. Les administrateurs peuvent lancer une actualisation manuelle depuis cette page.",
            "Pendant l'indexation, le bouton d'actualisation reste visible mais n'est pas cliquable.",
            "Lorsque l'index est à jour, l'actualisation manuelle est limitée à une fois par heure. Le délai d'une heure commence à la fin réussie de l'indexation. Cliquez sur l'icône d'information à côté du bouton pour voir quand la prochaine actualisation sera possible.",
            "En cas d'échec d'indexation, vous pouvez forcer une actualisation immédiatement — la limite horaire ne s'applique pas après une erreur.",
          ],
        },
        {
          title: "Calendar et Gmail (pas ici)",
          listItems: [
            "Configurés par membre via Espace personnel → Connexion (Gmail, Google Calendar, Outlook)",
            "Pilot utilise le Calendar personnel pour la planification et Gmail pour la boîte de réception",
            "Gmail personnel n'accorde pas l'accès à Drive",
            "Après la mise à jour des connexions, les membres doivent reconnecter leurs comptes Google personnels une fois",
          ],
          tip: "Les membres peuvent utiliser Calendar et Gmail avant que Drive soit connecté, mais la recherche Drive nécessite la configuration admin sur cette page.",
        },
      ],
      relatedLinks: [{ label: "Connecter (personnel)", href: "#personal-connect" }],
    },
    {
      id: "integrations-telegram",
      title: "Telegram",
      keywords: ["telegram", "bot", "chat", "link", "lien", "webhook"],
      paragraphs: ["Activez Telegram pour cet espace de travail."],
      guideBlocks: [
        {
          title: "À quoi sert cette page",
          paragraphs: [
            "Activez ou désactivez Telegram pour l'espace de travail. Les membres lient leurs propres comptes après activation ici.",
          ],
        },
        {
          title: "Actions administrateur",
          listItems: [
            "Activer — permet aux membres de connecter Telegram depuis Espace personnel → Connecter",
            "Désactiver — bloque les nouvelles liaisons ; les liaisons existantes cessent de fonctionner",
            "Nécessite TELEGRAM_BOT_TOKEN et la configuration webhook sur le serveur",
          ],
        },
        {
          title: "Après activation",
          listItems: [
            "Chaque membre ouvre Espace personnel → Connecter → Connecter Telegram",
            "Il appuie sur Démarrer dans le chat du bot pour terminer la liaison",
            "Commandes du bot : /new, /history, /help, /guide, /app, /unlink",
          ],
          tip: "Si Telegram est désactivé ici, les membres ne peuvent pas lier leur compte même si le bot est configuré globalement.",
        },
      ],
    },
    {
      id: "integrations-registry",
      title: "Registre français",
      keywords: [
        "registry",
        "registre",
        "siren",
        "siret",
        "bodacc",
        "dirigeant",
        "enrichir",
        "enrichissement",
        "recherche entreprises",
        "société",
      ],
      paragraphs: ["Enrichissement à la demande des Sociétés depuis les sources officielles françaises."],
      guideBlocks: [
        {
          title: "À quoi sert cette page",
          paragraphs: [
            "Activez l'enrichissement registre français pour l'espace de travail. Une fois activé, les membres peuvent enrichir depuis Opérations (Pilot), via le bouton Enrichir sur une fiche Sociétés en vues standard, et les admins depuis cette page.",
            "La création d'une nouvelle société dans Pilot ou les vues standard propose création standard ou contexte enrichi registre (champs INSEE uniquement — pas de BODACC à la création).",
            "Désactivé par défaut — pas d'enrichissement automatique à la création sans choisir le parcours enrichi.",
          ],
        },
        {
          title: "Sources de données",
          listItems: [
            "recherche-entreprises — SIREN, adresse, forme juridique, NAF, dirigeants",
            "BODACC — annonces légales stockées en attente jusqu'à approbation",
            "VIES — validation TVA le cas échéant",
          ],
        },
        {
          title: "Approbation et conflits",
          listItems: [
            "Dans Opérations (Pilot), les champs modifiés manuellement ne sont pas écrasés — Pilot affiche les différences en attente",
            "En vues standard, Enrichir demande confirmation puis écrase les champs registre mappés sur la société",
            "Approuver ou ignorer BODACC / diffs Pilot depuis la bannière de la fiche société ou via Pilot",
            "Les données BODACC incluent l'attribution DILA / Etalab à l'affichage",
          ],
          tip: "Rouvrez la fiche société pour traiter les changements registre en attente — les diffs registre peuvent aussi apparaître dans la cloche de notifications.",
        },
        {
          title: "Import des dirigeants",
          listItems: [
            "Lister les dirigeants du registre, puis importer la sélection en Contacts",
            "Personnes physiques : prénom/nom ; personnes morales : raison sociale complète",
            "Les contacts registre n'ont jamais d'e-mail ni de téléphone",
          ],
        },
      ],
      relatedLinks: [
        { label: "Enrichissement registre dans Opérations", href: "#operations-registry-enrichment" },
        { label: "Enrichir depuis les vues standard", href: "#views-standard-registry-enrich" },
      ],
    },
  ];
}
