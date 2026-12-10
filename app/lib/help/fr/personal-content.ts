import type { HelpGuideSection } from "@/lib/help/types";
import { HELP_CLAUDE_CUSTOM_CONNECTOR_IMAGE } from "@/lib/help/constants";

export function getPersonalSectionsFr(): HelpGuideSection[] {
  return [
    {
      id: "personal-settings",
      title: "Paramètres personnels",
      keywords: [
        "personnel",
        "personal",
        "settings",
        "paramètres",
        "profile",
        "profil",
        "name",
        "nom",
        "email",
        "password",
        "mot de passe",
        "timezone",
        "fuseau horaire",
        "avatar",
      ],
      paragraphs: [
        "Votre profil, vos identifiants de connexion et votre fuseau horaire pour cet espace de travail.",
      ],
      guideBlocks: [
        {
          title: "À quoi sert cette page",
          paragraphs: [
            "Les paramètres personnels vous appartiennent — pas à l'espace de travail. Les modifications ici affectent votre apparence auprès des collègues et l'affichage des horodatages pour vous.",
          ],
        },
        {
          title: "Photo de profil",
          listItems: [
            "Téléversez ou supprimez votre avatar — affiché dans Opérations et les listes de membres",
            "Si vous vous êtes connecté avec Google, votre photo de profil OAuth peut déjà être utilisée",
            "L'avatar est lié à votre appartenance à l'espace de travail, pas global sur tous les comptes OSTRATA",
          ],
        },
        {
          title: "Nom et contact",
          listItems: [
            "Prénom et nom — visibles par les administrateurs de l'espace de travail et dans les fils partagés",
            "Téléphone — optionnel ; stocké sur votre profil de membre",
            "E-mail — votre adresse de connexion ; la modifier pourra nécessiter une confirmation dans une version ultérieure",
          ],
        },
        {
          title: "Fuseau horaire",
          listItems: [
            "Utilisé pour afficher les dates et heures dans Opérations et les fiches d'enregistrement",
            "Par défaut, celui de votre navigateur lorsqu'il n'est pas défini",
            "N'affecte pas les paramètres globaux de l'espace de travail ni les fuseaux horaires des autres membres",
          ],
        },
        {
          title: "Mot de passe",
          listItems: [
            "Affiché uniquement lorsque votre compte utilise une connexion e-mail/mot de passe",
            "Saisissez le mot de passe actuel avant d'en définir un nouveau",
            "Les comptes OAuth uniquement (ex. Google) gèrent les mots de passe via ce fournisseur",
          ],
          tip: "Pour Google Calendar, Gmail et Telegram, utilisez Espace personnel → Connecter — pas cette page.",
        },
        {
          title: "Badge Invité",
          paragraphs: [
            "Si vous n'avez pas de siège dans cet espace de travail, un badge Invité s'affiche ici. Demandez à un admin de l'espace de vous attribuer un siège pour un accès complet.",
          ],
        },
      ],
    },
    {
      id: "personal-connect",
      title: "Connecter",
      keywords: [
        "personnel",
        "personal",
        "connect",
        "connecter",
        "calendar",
        "calendrier",
        "gmail",
        "guest",
        "invité",
        "siège",
        "telegram",
        "my account",
        "mon compte",
      ],
      paragraphs: ["Liez vos comptes Google et Telegram personnels à Pilot."],
      guideBlocks: [
        {
          title: "À quoi sert cette page",
          paragraphs: [
            "Les connexions personnelles vous appartiennent — pas à l'ensemble de l'espace de travail. Pilot les utilise uniquement dans vos fils Opérations et vos conversations Telegram.",
          ],
          listItems: [
            "Gmail, Google Calendar et Outlook — connexion pour la planification et le mail",
            "Telegram — liez votre compte après activation du bot par un administrateur",
          ],
          tip: "Les invités (sans siège attribué) ne peuvent pas connecter d'intégrations personnelles. Les sièges gratuits autorisent 1 e-mail (Gmail ou Outlook), 1 calendrier et 1 Drive ; un second compte nécessite PRO. Demandez à un admin de l'espace de vous attribuer un siège.",
        },
        {
          title: "Gmail, Calendar et Outlook",
          listItems: [
            "Connecter — connexion avec votre compte Google ou Microsoft",
            "Plusieurs comptes possibles en PRO — définissez un compte principal pour l'envoi et l'écriture",
            "Calendrier — Pilot vérifie vos disponibilités et planifie en votre nom",
            "Gmail — Pilot recherche et envoie des e-mails depuis votre boîte connectée",
            "Les anciens liens Google ont été déconnectés — reconnectez-les une fois sur cette page",
          ],
        },
        {
          title: "Telegram",
          listItems: [
            "Nécessite que l'administrateur active Telegram dans Configuration → Intégrations",
            "Connecter — ouvre un lien profond vers le bot de l'espace de travail ; appuyez sur Démarrer pour terminer",
            "Déconnecter — supprime l'accès de Pilot à votre compte Telegram",
          ],
        },
        {
          title: "Confidentialité",
          listItems: [
            "Les autres membres de l'espace de travail ne peuvent pas voir vos jetons personnels",
            "Google Drive de l'espace de travail est distinct — l'administrateur le connecte dans Configuration → Intégrations → Google",
          ],
          tip: "L'accès Gmail personnel n'inclut pas Google Drive.",
        },
      ],
      relatedLinks: [
        { label: "Connecter des outils IA (MCP)", href: "#personal-mcp" },
        { label: "Intégrations Google", href: "#integrations-google" },
        { label: "Telegram", href: "#integrations-telegram" },
      ],
    },
    {
      id: "personal-mcp",
      title: "Connecter des outils IA (MCP)",
      keywords: [
        "mcp",
        "claude",
        "claude desktop",
        "claude code",
        "cursor",
        "omk",
        "connect ai",
        "connecter ia",
        "model context protocol",
        "chatgpt",
      ],
      paragraphs: [
        "Connectez Claude, Cursor ou d'autres clients MCP pour lire et écrire des données CRM dans les limites de votre profil de permissions. MCP nécessite un siège payant ou plateforme (PRO) assigné à vous.",
      ],
      guideBlocks: [
        {
          title: "À quoi sert cette page",
          paragraphs: [
            "Créez et gérez vos connexions MCP personnelles pour que Claude, Cursor et d'autres outils IA puissent lire et écrire des données CRM dans les limites de votre profil de permissions.",
            "Chaque membre dispose de ses propres clés omk_ — distinctes des clés API REST administrateur (osk_) dans Configuration → API. MCP et clés API REST nécessitent un siège PRO pour le propriétaire de la clé.",
            "Sur un siège gratuit, passez en PRO (ou demandez à un admin de vous attribuer un siège payant) avant de créer une connexion.",
          ],
        },
        {
          title: "Rôle du MCP",
          paragraphs: [
            "MCP (Model Context Protocol) permet à des outils IA externes d'appeler OSTRATA en votre nom — rechercher des enregistrements, créer des contacts, mettre à jour des affaires — avec le même accès aux objets et champs que dans Opérations.",
          ],
        },
        {
          title: "Étape 1 — Créer une connexion",
          listItems: [
            "Ouvrez Espace personnel → MCP",
            "Nommez votre connecteur et créez une connexion",
            "Copiez immédiatement la clé omk_ et l'OAuth Client ID + Secret — OSTRATA ne pourra plus les afficher",
            "Conservez les identifiants dans un gestionnaire de mots de passe — ne les collez jamais dans un chat",
          ],
        },
        {
          title: "Étape 2 — URL du serveur",
          listItems: [
            "Utilisez https://VOTRE_APP/api/mcp (HTTPS requis en production)",
            "Copiez l'URL depuis la page MCP — elle correspond à l'hôte de votre espace de travail",
          ],
        },
        {
          title: "Étape 3 — Claude (connecteur personnalisé)",
          listItems: [
            "Claude : Réglages → Connecteurs → Ajouter un connecteur personnalisé",
            "Nom — nom du connecteur de l'étape 1 (ex. OSTRATA)",
            "URL du serveur MCP distant — copiez depuis l'étape 2",
            "Réglages avancés — OAuth Client ID et OAuth Client Secret de l'étape 1",
            "Lors de la connexion, connectez-vous avec le compte OSTRATA qui a créé cette connexion",
          ],
          image: {
            src: HELP_CLAUDE_CUSTOM_CONNECTOR_IMAGE,
            alt: "Boîte de dialogue Claude Ajouter un connecteur personnalisé avec Nom, URL du serveur MCP distant et champs OAuth dans les réglages avancés",
          },
        },
        {
          title: "Claude Code ou Cursor",
          listItems: [
            "Claude Code — commande terminal avec clé Bearer omk_ (onglet Claude Code)",
            "Cursor — configuration JSON avec en-tête Authorization et clé omk_",
          ],
          tip: "Claude Desktop/web utilise les identifiants OAuth. Claude Code et Cursor utilisent directement la clé omk_.",
        },
        {
          title: "Outils",
          listItems: [
            "search_records — requête texte, filtres structurés et pagination (offset + limit, 50 max par page)",
            "count_records — COUNT(*) SQL exact pour un objet (totaux / « combien » ; search est plafonné à l'affichage)",
            "list_objects / describe_object — découvrir les apiNames d'objets et de champs avant de rechercher",
            "add_field — lookup.targetObjectApiName pour les relations ; options [{ label, apiName }] pour les listes de sélection",
            "list_notes / query_notes / create_note / delete_note — timeline de notes (create_note avec source=system pour la prise de notes)",
          ],
        },
        {
          title: "Sécurité",
          listItems: [
            "Révoquez une connexion immédiatement si la clé est exposée",
            "Les clés MCP héritent de votre profil de permissions actuel — les changements s'appliquent à la requête suivante",
            "Les clés omk_ fonctionnent uniquement sur /api/mcp ; les clés osk_ administrateur uniquement sur /api/v1",
          ],
        },
        {
          title: "Dépannage",
          listItems: [
            "401 — vérifiez le préfixe Bearer, que la clé n'est pas révoquée et l'URL HTTPS",
            "Mauvaises données d'espace — confirmez l'URL de production de votre espace de travail",
            "Claude Desktop ne se connecte pas — vérifiez que le nom et l'URL correspondent aux étapes 1 et 2",
            "Outils d'import indisponibles — l'import en masse nécessite un profil administrateur de l'espace de travail",
          ],
        },
      ],
      relatedLinks: [
        { label: "Documentation MCP", href: "/docs/api#mcp-overview" },
        { label: "Connexion (personnel)", href: "#personal-connect" },
      ],
    },
  ];
}
