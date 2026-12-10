import type { HelpGuideSection } from "@/lib/help/types";

/** Concepts du modèle de données CRM — centre d'aide public + référence pour les guides Configuration. */
export function getCrmBasicsSectionsFr(): HelpGuideSection[] {
  return [
    {
      id: "crm-objects-and-records",
      title: "Objets et enregistrements",
      keywords: [
        "crm",
        "object",
        "objet",
        "objects",
        "objets",
        "record",
        "enregistrement",
        "records",
        "enregistrements",
        "schema",
        "schéma",
        "contacts",
        "deals",
        "affaires",
        "data model",
        "modèle de données",
      ],
      paragraphs: [
        "OSTRATA stocke les données CRM sous forme d'enregistrements regroupés par type d'objet. Les objets sont les modèles ; les enregistrements sont les lignes.",
      ],
      guideBlocks: [
        {
          title: "Objets",
          paragraphs: [
            "Un objet est un type d'enregistrement — Contacts, Companies, Deals, Cases, et tout type personnalisé que votre administrateur crée. Chaque objet possède ses propres champs et permissions.",
          ],
          listItems: [
            "Objets standard — intégrés à OSTRATA (Contacts, Deals, etc.)",
            "Objets personnalisés — ajoutés dans Configuration → Objets pour des données spécifiques à votre secteur",
            "Nom API — identifiant stable utilisé par Pilot et l'API REST (ex. contacts, deals)",
          ],
        },
        {
          title: "Enregistrements",
          listItems: [
            "Chaque ligne est un enregistrement — un contact, une affaire, un cas",
            "Les enregistrements stockent des valeurs dans les champs définis sur cet objet",
            "Les notes et les pièces jointes sont des enfants de l'enregistrement, pas des champs de schéma",
            "Pilot crée, recherche, met à jour et liste les enregistrements dans Opérations",
            "Les vues dynamiques et les formulaires web lisent les enregistrements d'un objet à la fois",
          ],
        },
        {
          title: "Qui configure les objets",
          listItems: [
            "Les administrateurs de l'espace de travail définissent objets et champs dans Configuration",
            "Les membres travaillent avec les enregistrements dans Opérations et Vues — ils ne modifient pas le schéma",
            "L'import en masse (Configuration → Import de données) charge de nombreux enregistrements depuis CSV ou Excel",
          ],
          tip: "Pensez aux objets comme des tables et aux enregistrements comme des lignes. Les champs sont les colonnes.",
        },
      ],
    },
    {
      id: "crm-fields-and-types",
      title: "Champs et types de champs",
      keywords: [
        "field",
        "champ",
        "fields",
        "champs",
        "column",
        "colonne",
        "type",
        "types de champs",
        "picklist",
        "select",
        "currency",
        "devise",
        "lookup",
        "checkbox",
        "case à cocher",
        "auto number",
        "numéro auto",
        "ai field",
        "champ ia",
        "ai score",
        "schema",
        "schéma",
      ],
      paragraphs: [
        "Les champs sont les colonnes d'un objet. Chaque champ a un type qui contrôle la validation, l'affichage et la façon dont Pilot interprète les valeurs.",
      ],
      guideBlocks: [
        {
          title: "Champs",
          listItems: [
            "Chaque objet possède des champs — nom, e-mail, étape, montant, etc.",
            "Libellé — ce que les membres voient sur les fiches d'enregistrement et les formulaires",
            "Nom API — fixé après création ; Pilot fait correspondre le langage naturel à ce nom",
            "Ordre des champs — glissez pour réordonner sur l'objet ; affecte les fiches Opérations et les formulaires web",
          ],
        },
        {
          title: "Texte et contact",
          listItems: [
            "Texte (court) — texte sur une ligne, noms, titres",
            "Texte (long) — notes et descriptions multilignes",
            "E-mail — adresses e-mail validées",
            "Téléphone — numéros de téléphone",
            "URL — liens web",
          ],
        },
        {
          title: "Nombres et dates",
          listItems: [
            "Nombre — entiers ou décimaux",
            "Pourcentage — valeurs en pourcentage",
            "Devise — montants ; utilise la devise par défaut de l'espace de travail pour le formatage",
            "Date — date calendaire sans heure",
            "Date/heure — date et heure (affichage sensible au fuseau horaire)",
            "Numéro auto — identifiants séquentiels générés par le système",
          ],
        },
        {
          title: "Choix et localisation",
          listItems: [
            "Select (liste de valeurs) — liste fixe d'options ; l'ordre affecte les menus déroulants",
            "Case à cocher — indicateurs oui/non",
            "Pays — sélection de pays ISO",
            "Adresse — rue, ville, région, code postal, pays structurés",
          ],
        },
        {
          title: "Lookup (relations)",
          paragraphs: [
            "Lookup est un type de champ qui lie un enregistrement à un enregistrement sur un autre objet. Voir Relations entre objets pour le fonctionnement des liens dans Pilot et les panneaux d'enregistrements liés.",
          ],
          tip: "Utilisez des noms API explicites (deal_stage, pas field_3). Pilot les utilise lors de la création et du filtrage d'enregistrements.",
        },
        {
          title: "Types de champs IA",
          listItems: [
            "Champ IA (Texte long) — résumé et recommandation de prochaine action générés par l'IA à partir du contexte de l'enregistrement, rédigés dans la langue de l'espace de travail (Configuration → Paramètres)",
            "Champ IA (Score) — score de 0 à 100 généré par l'IA ; invite de scoring optionnelle sur le champ",
            "Lecture seule — les membres ne saisissent pas les valeurs ; génération à l'enregistrement (sauf import en masse) ou via actualisation manuelle",
            "Statut — en cours pendant l'exécution IA, prêt une fois terminé, erreur en cas d'échec",
            "Génération par lot — les administrateurs utilisent Configuration → IA et Agents pour remplir de nombreux enregistrements",
          ],
        },
        {
          title: "Tous les types de champs (référence)",
          paragraphs: [
            "OSTRATA prend en charge les types de champs suivants lors de la création de colonnes dans Configuration → Champs.",
          ],
          listItems: [
            "Texte (court) — texte sur une ligne",
            "Texte (long) — notes et descriptions multilignes",
            "E-mail — adresse e-mail validée",
            "Téléphone — numéro de téléphone",
            "URL — lien web",
            "Nombre — entier ou décimal",
            "Pourcentage — valeur en pourcentage",
            "Devise — montant ; utilise la devise par défaut de l'espace de travail",
            "Date — date calendaire sans heure",
            "Date/heure — date et heure",
            "Numéro auto — identifiant séquentiel en lecture seule assigné à la création",
            "Select — liste de valeurs fixe",
            "Case à cocher — indicateur vrai/faux",
            "Pays — sélection de pays ISO",
            "Adresse — rue, ville, région, code postal, pays",
            "Lookup — lien vers un enregistrement sur un autre objet",
            "Champ IA (Texte long) — résumé et prochaine action IA",
            "Champ IA (Score) — score IA de 0 à 100",
          ],
        },
      ],
      relatedLinks: [
        { label: "Configuration — Champs", href: "#setup-fields" },
        { label: "Configuration — IA et Agents", href: "#setup-ai-and-agents" },
        { label: "Relations entre objets", href: "#crm-relationships" },
      ],
    },
    {
      id: "crm-relationships",
      title: "Relations entre objets",
      keywords: [
        "relationship",
        "relation",
        "relationships",
        "relations",
        "lookup",
        "link",
        "lien",
        "relate",
        "related records",
        "enregistrements liés",
        "foreign key",
        "clé étrangère",
      ],
      paragraphs: ["Les relations connectent des enregistrements entre objets via des champs lookup."],
      guideBlocks: [
        {
          title: "Fonctionnement des lookups",
          listItems: [
            "Un champ lookup sur l'objet A pointe vers un enregistrement sur l'objet B",
            "Exemple — Case.Contact pointe vers un Contact ; Case.Company pointe vers une Company",
            "Lorsque vous définissez un lookup, OSTRATA stocke le lien et un nom d'affichage pour Pilot",
            "Effacer un lookup supprime le lien ; supprimer un enregistrement peut laisser des lookups orphelins qui pointaient vers lui",
          ],
        },
        {
          title: "Concevoir des relations",
          listItems: [
            "Ajoutez un champ lookup côté « plusieurs » — plusieurs Cases peuvent pointer vers un Contact",
            "Choisissez l'objet cible lors de la création du champ dans Configuration → Champs",
            "Nommez les champs clairement — contact, company, deal — pour que Pilot comprenne l'intention",
            "Un lookup = un enregistrement lié ; utilisez des champs séparés pour plusieurs types de relation",
          ],
        },
        {
          title: "Lookups inverses",
          listItems: [
            "En consultant un Contact, Opérations peut afficher les Cases qui pointent vers ce contact",
            "Les relations inverses sont découvertes automatiquement à partir des champs lookup sur d'autres objets",
            "Les panneaux d'enregistrements liés dans Opérations listent les enregistrements liés sans configuration manuelle",
          ],
        },
        {
          title: "Pilot et permissions",
          listItems: [
            "Pilot résout les valeurs lookup par nom d'affichage lors de la création d'enregistrements (ex. « contact : Sarah Chen »)",
            "Les membres ont besoin d'un accès en lecture sur les deux objets pour voir les enregistrements liés",
            "Les permissions au niveau champ peuvent masquer les colonnes lookup à certains profils",
          ],
          tip: "Définissez d'abord les objets, puis ajoutez des champs lookup pour les connecter. Pilot a besoin des deux côtés pour rechercher et relier des enregistrements. Utilisez un lookup Utilisateurs pour le Propriétaire ou toute assignation de membre.",
        },
        {
          title: "Propriété des enregistrements",
          listItems: [
            "Chaque enregistrement a un Propriétaire obligatoire (membre de l'espace), par défaut le créateur",
            "Réassignez le Propriétaire si votre profil de permissions autorise l'édition de ce champ",
            "La propriété est une métadonnée d'assignation — elle ne masque pas les enregistrements aux autres membres ayant accès à l'objet",
          ],
        },
        {
          title: "Tâches, assignés et rappels",
          listItems: [
            "Les tâches exigent un Assigné (lookup Utilisateurs)",
            "La date d'échéance est un date-heure",
            "Activez Définir un rappel pour choisir Rappel le — l'assigné reçoit une notification in-app",
          ],
        },
        {
          title: "Cloche de notifications",
          listItems: [
            "La cloche du tableau de bord affiche les notifications récentes avec un compteur non lus",
            "Sources : rappels de tâches, annonces plateforme et fin de jobs",
            "Effacer supprime les notifications (suppression, pas seulement marquage comme lues)",
          ],
        },
        {
          title: "Champs registre (Sociétés et Contacts)",
          listItems: [
            "SIREN / SIRET — identifiants société français pour la recherche registre",
            "legal_form — forme officielle du registre (distincte des listes type/stade CRM)",
            "registry_role, contact_source=registry — dirigeants importés depuis le registre français",
            "bodacc_alert — indicateur lorsque des annonces BODACC en attente nécessitent une revue",
          ],
        },
      ],
    },
    {
      id: "crm-data-import",
      title: "Import de données en masse",
      keywords: [
        "import",
        "bulk",
        "masse",
        "csv",
        "excel",
        "xlsx",
        "xls",
        "migrate",
        "migration",
        "external crm",
        "crm externe",
        "data load",
        "chargement",
        "related records",
        "enregistrements liés",
        "companies",
        "entreprises",
        "embedded",
        "intégré",
        "duplicate",
        "doublon",
        "limits",
        "limites",
      ],
      paragraphs: [
        "Les administrateurs de l'espace de travail peuvent importer des milliers d'enregistrements à la fois depuis CSV ou Excel — objets standard (Contacts, Companies, Deals, Events, Quotes, etc.), objets personnalisés, et enregistrements liés optionnels dans le même fichier.",
      ],
      relatedLinks: [
        { label: "Configuration — assistant d'import", href: "#setup-import" },
        { label: "Configuration — IA et Agents", href: "#setup-ai-and-agents" },
        { label: "Import — téléverser un fichier", href: "#setup-import-upload" },
        { label: "Import — enregistrements liés", href: "#setup-import-related" },
      ],
      guideBlocks: [
        {
          title: "Quand utiliser l'import",
          listItems: [
            "Migrer des données depuis un tableur ou un autre CRM vers OSTRATA",
            "Charger des centaines ou milliers de lignes en une seule tâche guidée",
            "Réimporter un export mis à jour pour actualiser les enregistrements existants (mode doublon Update)",
            "Créer des enregistrements principaux et liés depuis un seul export (ex. contacts avec colonnes entreprise)",
          ],
        },
        {
          title: "Types de fichiers pris en charge",
          listItems: [
            "CSV (.csv) — exports séparés par virgules ou tabulations",
            "Excel (.xlsx, .xls) — la première feuille est utilisée ; les feuilles supplémentaires sont ignorées",
            "La première ligne doit contenir les en-têtes de colonnes ; les lignes vides sont ignorées",
            "Les en-têtes de colonnes doivent être uniques dans le fichier",
          ],
        },
        {
          title: "Limites",
          listItems: [
            "Taille maximale du fichier : 10 Mo",
            "Lignes de données maximales : 10 000 (hors ligne d'en-tête)",
            "Un objet principal par tâche d'import",
            "Un objet lié intégré optionnel par tâche (ex. Companies lors d'un import Contacts)",
          ],
          tip: "Divisez les très grandes migrations en plusieurs fichiers ou tâches. Supprimez les lignes de synthèse, totaux et pieds de page avant l'export.",
        },
        {
          title: "Ce que les imports peuvent faire",
          listItems: [
            "Créer de nouveaux enregistrements sur tout objet standard ou personnalisé",
            "Mettre à jour des enregistrements existants lorsqu'une ligne correspond (e-mail, téléphone ou nom — voir gestion des doublons)",
            "Créer ou mettre à jour des enregistrements liés depuis le même fichier et les lier via un champ lookup",
            "Mapper les valeurs picklist/select par libellé ou valeur interne",
            "Importer dates, devises, URL, e-mail, téléphone et champs texte",
            "Synchroniser les Events importés avec Google Calendar lorsque l'administrateur importateur a le calendrier connecté",
          ],
        },
        {
          title: "Ce que les imports ne peuvent pas faire",
          listItems: [
            "Écrire dans les champs numéro auto — OSTRATA les génère ; mappez les ID hérités vers un champ texte",
            "Générer les valeurs des champs IA — l'import en masse ignore l'IA ; utilisez Configuration → IA et Agents après import",
            "Remplacer les totaux de devis calculés ou autres champs calculés en lecture seule",
            "Importer des données partielles en cas d'échec de validation — toutes les lignes doivent passer avant toute écriture",
            "Modifier le schéma d'objet en cours de tâche — la disposition des champs est figée à la validation",
          ],
        },
        {
          title: "Comment ça fonctionne",
          listItems: [
            "Téléverser → choisir le préréglage source → sélectionner l'objet principal → mapper les colonnes",
            "Mapper optionnellement un objet lié (intégré) depuis des colonnes supplémentaires dans le même fichier",
            "Choisir la gestion des doublons (Create, Skip ou Update)",
            "Valider chaque ligne — corriger toutes les erreurs avant l'exécution",
            "Exécuter en arrière-plan ; les administrateurs reçoivent une notification in-app à la fin",
          ],
        },
        {
          title: "Qui peut importer",
          listItems: [
            "Configuration → Import de données — propriétaires et administrateurs de l'espace de travail uniquement",
            "API REST — POST /api/v1/import/jobs avec une clé API administrateur de l'espace de travail (mêmes règles et limites)",
          ],
          tip: "Les membres créent des enregistrements individuellement dans Opérations, Vues ou les formulaires web. Le chargement en masse est une capacité administrateur.",
        },
      ],
    },
    {
      id: "crm-data-export",
      title: "Export de données en masse",
      keywords: [
        "export",
        "sauvegarde",
        "backup",
        "csv",
        "zip",
        "planification",
        "encodage",
        "export de données",
        "téléchargement",
      ],
      paragraphs: [
        "Les administrateurs de l'espace de travail peuvent exporter tout ou partie des objets CRM en CSV dans un ZIP — manuellement ou selon un planning récurrent. L'export complète l'import pour la sauvegarde et la migration.",
      ],
      relatedLinks: [
        { label: "Configuration — Export de données", href: "#setup-export" },
        { label: "Bases CRM — import de données en masse", href: "#crm-data-import" },
      ],
      guideBlocks: [
        {
          title: "Quand utiliser l'export",
          listItems: [
            "Sauvegarde périodique des enregistrements de l'espace de travail",
            "Transfert vers un tableur ou un autre système",
            "Audit des volumes d'enregistrements par objet à un instant donné",
          ],
        },
        {
          title: "Format de sortie",
          listItems: [
            "Un CSV par objet (noms de fichiers = noms d'API)",
            "Champs système (id, name, horodatages, auteurs) plus tous les champs personnalisés",
            "Encodage ZIP sélectionnable (UTF-8 par défaut avec BOM pour Excel)",
            "Les pièces jointes ne sont pas incluses en v1 — données uniquement",
          ],
        },
        {
          title: "Après l'export",
          listItems: [
            "E-mail et notification in-app à la fin de la tâche",
            "Téléchargement depuis Configuration → Export de données sous 48 heures",
            "Journal permanent de ce qui a été exporté, quand, et les volumes",
          ],
        },
      ],
    },
  ];
}
