import type { HelpGuideSection } from "@/lib/help/types";

export function getSetupSectionsFr(): HelpGuideSection[] {
  return [
    {
      id: "setup-overview",
      title: "Configuration",
      keywords: ["setup", "configuration", "admin", "administrateur", "configure", "configurer", "workspace", "espace de travail"],
      paragraphs: ["Zone d'administration de l'espace de travail pour le schéma, les accès et les intégrations."],
      guideBlocks: [
        {
          title: "À quoi sert cette page",
          paragraphs: [
            "Choisissez une section dans la barre latérale Configuration. Le panneau de guide se met à jour selon la page où vous vous trouvez.",
          ],
          listItems: [
            "Objets et champs — définir les types d'enregistrements et les colonnes",
            "Import de données — charger en masse des enregistrements depuis CSV ou Excel",
            "IA et Agents — générer en masse les champs IA Insights et AI Score",
            "Membres et permissions — contrôler qui peut accéder aux données",
            "Journaux — auditer les modifications, les tours Pilot et l'usage MCP (conservation 14 jours)",
          ],
        },
      ],
    },
    {
      id: "setup-settings",
      title: "Paramètres de l'espace de travail",
      keywords: [
        "settings",
        "paramètres",
        "workspace settings",
        "name",
        "nom",
        "pilot name",
        "nom pilot",
        "avatar",
        "join code",
        "code d'accès",
        "currency",
        "devise",
        "language",
        "langue",
        "locale",
        "ai insights",
        "insights IA",
        "billing",
        "facturation",
      ],
      paragraphs: [
        "Configurez l'identité de l'espace de travail, la façon dont les nouveaux membres rejoignent, les valeurs par défaut régionales et les coordonnées de facturation.",
      ],
      guideBlocks: [
        {
          title: "À quoi sert cette page",
          paragraphs: [
            "Les paramètres de l'espace de travail contrôlent l'image de marque, l'intégration et les valeurs par défaut de l'organisation. Tout sur cette page s'applique à l'ensemble de l'espace de travail — pas aux membres individuellement.",
          ],
        },
        {
          title: "Nom de l'espace de travail",
          paragraphs: [
            "Le libellé que les membres voient pour votre organisation. Il ne modifie pas les données CRM ni les noms d'objets.",
          ],
          listItems: [
            "Affiché dans l'en-tête de la barre latérale Configuration et les surfaces de changement d'espace de travail",
            "Utilisé dans les e-mails de demande d'accès et d'approbation lorsque quelqu'un demande à rejoindre cet espace de travail",
            "Visible dans l'en-tête de la mini-app Telegram lorsque les membres ouvrent OSTRATA depuis Telegram",
          ],
          tip: "Renommer l'espace de travail met à jour les libellés immédiatement après enregistrement. Les enregistrements, permissions et intégrations existants restent inchangés.",
        },
        {
          title: "Nom et avatar Pilot",
          paragraphs: [
            "Pilot est l'assistant IA dans Opérations. Une image d'avatar est partagée pour l'espace de travail et Pilot.",
          ],
          listItems: [
            "Nom Pilot — apparaît sur les messages de l'assistant, les états vides et l'interface des fils dans Opérations",
            "Avatar — affiché à côté de Pilot dans le chat et dans Configuration ; téléversez JPEG, PNG, WebP ou GIF",
            "Enregistrer les noms — cliquez sur Enregistrer l'identité après modification du nom de l'espace de travail ou de Pilot",
          ],
          tip: "Changer le nom ou l'avatar de Pilot n'affecte que les libellés de l'interface. Cela ne réentraîne pas Pilot ni ne modifie l'historique des conversations.",
        },
        {
          title: "Rejoindre cet espace de travail",
          paragraphs: [
            "Le code de l'espace de travail est la façon dont les nouveaux utilisateurs demandent l'accès après création de compte.",
          ],
          listItems: [
            "Copiez le code depuis le panneau en haut de cette page et partagez-le avec vos collègues",
            "Les nouveaux utilisateurs saisissent le code lors de l'intégration ; leur demande apparaît dans Configuration → Approbations",
            "Vous approuvez ou rejetez là-bas et assignez un profil de permissions à l'approbation",
          ],
        },
        {
          title: "Devise par défaut",
          paragraphs: [
            "Le code devise ISO utilisé pour les champs monétaires dans l'espace de travail.",
          ],
          listItems: [
            "Contrôle le formatage des montants dans les fiches d'enregistrement Opérations et les vues dynamiques",
            "S'applique aux nouveaux champs monétaires créés après le changement",
            "Ne convertit pas les montants stockés existants — uniquement le formatage d'affichage et les valeurs par défaut pour les nouvelles colonnes",
          ],
          tip: "Choisissez la devise avant de définir des champs monétaires si vous opérez dans une seule région. Changer plus tard ne réécrit pas les valeurs historiques.",
        },
        {
          title: "Langue de l'espace de travail",
          paragraphs: [
            "La langue utilisée lorsque les insights IA sont générés pour les enregistrements de cet espace de travail.",
          ],
          listItems: [
            "S'applique aux résumés et prochaines actions des insights IA pour tous les membres",
            "Ne change pas les menus, libellés ni le chat Pilot — ceux-ci suivent la langue d'interface de chaque membre sous Personnel",
            "Changer la langue ne réécrit pas les insights existants tant que vous ne régénérez pas un enregistrement ou un lot",
          ],
          tip: "Choisissez la langue dans laquelle l'équipe lit les fiches. Les membres peuvent garder une autre langue d'interface.",
        },
        {
          title: "Panneau Détails",
          listItems: [
            "Instantané en lecture seule : votre rôle, statut de l'espace de travail, nombre de membres, date de création",
            "Utile pour confirmer que vous êtes dans le bon espace de travail avant de faire des modifications",
          ],
        },
        {
          title: "Entreprise et facturation",
          paragraphs: [
            "Raison sociale, adresse et e-mail de facturation pour les factures et enregistrements de paiement. Distinct de l'image de marque de l'espace de travail et n'apparaît pas dans Opérations.",
          ],
          listItems: [
            "Raison sociale et adresse — utilisées sur les documents de facturation",
            "E-mail de facturation — où sont envoyées les notifications de facture",
            "Numéro fiscal / TVA — optionnel ; incluez-le si requis pour votre région",
          ],
        },
        {
          title: "Lorsque vous enregistrez des modifications",
          listItems: [
            "Identité (nom, Pilot, avatar) — visible par tous les membres au prochain chargement de page",
            "Devise — affecte le formatage à partir de ce moment ; revoyez les champs monétaires après changement",
            "Langue — les nouveaux insights IA sont générés dans la langue choisie ; régénérez les insights existants pour les réécrire",
            "Facturation — stockée pour les dossiers de compte uniquement ; aucun impact sur le CRM ou le comportement de Pilot",
            "Code d'accès — lié au slug de l'espace de travail ; partagez le code actuel après tout changement de slug",
          ],
        },
      ],
    },
    {
      id: "setup-seats",
      title: "Sièges",
      keywords: [
        "seat",
        "seats",
        "siège",
        "sièges",
        "guest",
        "invité",
        "licence",
        "license",
        "gratuit",
        "pro",
        "payant",
        "plateforme",
      ],
      paragraphs: [
        "Un utilisateur = un siège. L’accès suit les sièges, pas Stripe seul. Les nouveaux espaces démarrent en Gratuit avec {upToFreeSeats}. Les sièges payants (PRO) et octroyés par la plateforme débloquent multi-comptes, MCP, clés API et l’automatisation associée pour la personne assignée.",
      ],
      guideBlocks: [
        {
          title: "Sièges Gratuit vs PRO",
          paragraphs: [
            "Sièges gratuits ({upToSeats} sur les nouveaux espaces Gratuit) : accès CRM — Opérations, vues, tableaux de bord, import, plugins. Limites personnelles : 1 e-mail (Gmail ou Outlook), 1 calendrier, 1 Drive. Pas de MCP, clés API REST, Telegram, webhooks, ni {overflowMember} membre sans siège payant.",
            "Sièges payants (PRO via Stripe) et sièges plateforme (octroi admin) : comptent comme pro. L’utilisateur assigné peut utiliser MCP, les clés API REST et le contexte IA Drive. Au moins un siège pro dans l’espace débloque plusieurs comptes e-mail/calendrier, un 2ᵉ Drive, Telegram et les webhooks.",
            "Sans siège, le membre est invité.",
          ],
          listItems: [
            "Acheter ou modifier les sièges payants dans Configuration → Facturation (même résultat que Tarifs ; max 50 sièges payants en libre-service)",
            "Invitation ou approbation avec « Attribuer un siège » — un siège gratuit ou payant est consommé à l’acceptation",
            "Activer/désactiver le siège par membre (siège disponible requis ; une {overflowMember} personne nécessite PRO)",
            "Résilier PRO : les sièges payants sont retirés ; le pool Gratuit ({upToSeats}) est rétabli pour les espaces modèle Gratuit ; les connexions au-delà des limites Gratuit sont déconnectées",
            "Impayé (past due) verrouille l’accès payant jusqu’à mise à jour de la carte ; les sièges plateforme conservent les droits pro tant qu’ils sont actifs",
          ],
          tip: "Limites invité : objets standard en lecture seule (max 25 enregistrements), Operations non interactif, pas d’intégrations, pas de partage de vues live.",
        },
      ],
    },
    {
      id: "setup-billing",
      title: "Facturation",
      keywords: [
        "billing",
        "facturation",
        "stripe",
        "abonnement",
        "tva",
        "carte",
        "tarifs",
        "pro",
        "gratuit",
        "crédit ia",
      ],
      paragraphs: [
        "Abonnement Stripe sièges PRO optionnel, moyen de paiement et infos société / TVA. Le CRM Gratuit ne nécessite pas de carte. Les sièges octroyés par la plateforme non plus.",
      ],
      guideBlocks: [
        {
          title: "Facturation",
          paragraphs: [
            "Configuration → Facturation montre le statut d’abonnement lorsqu’il y en a un, plus le profil facture et la carte.",
            "Pas d’essai carte. Commencez en Gratuit ({upToPeople}, 3 € de crédit IA une fois). Passez en PRO pour les sièges payants et 5 € d’allocation IA par mois tant que l’abonnement est actif. Prix HT ; TVA calculée au paiement. Les recharges IA fonctionnent en Gratuit et en PRO.",
          ],
          listItems: [
            "Modifier la quantité de sièges payants avec le curseur (pas en dessous des sièges payants assignés)",
            "Mettre à jour la carte en cas d’échec de paiement",
            "Résilier en fin de période ou reprendre avant la fin — les limites Gratuit s’appliquent après résiliation",
          ],
        },
      ],
    },
    {
      id: "setup-members",
      title: "Membres",
      keywords: ["members", "membres", "invite", "inviter", "invite members", "email invite", "invitation e-mail", "deactivate", "désactiver"],
      paragraphs: ["Invitez des personnes par e-mail et gérez qui appartient à cet espace de travail."],
      guideBlocks: [
        {
          title: "À quoi sert cette page",
          paragraphs: [
            "Membres liste toutes les personnes ayant accès. Utilisez les invitations par e-mail pour les personnes que vous connaissez ; les demandes par code d'accès sont traitées sur la page Approbations.",
          ],
        },
        {
          title: "Inviter par e-mail",
          listItems: [
            "Ouvrez le flux d'invitation et saisissez une adresse e-mail",
            "Choisissez un profil de permissions avant l'envoi — cela définit leur accès dès le premier jour",
            "Cochez « Attribuer un siège » pour leur donner un accès complet à l'acceptation ; laissez décoché pour les ajouter comme invité",
            "Le destinataire reçoit un lien d'adhésion par e-mail",
            "Les invitations en attente apparaissent dans la liste des membres jusqu'à acceptation ou expiration",
          ],
        },
        {
          title: "Gérer les membres",
          listItems: [
            "Voir le rôle, le profil de permissions et le statut de chaque personne",
            "Changer de profil — réassigner l'accès sans retirer le membre",
            "Basculez le siège pour l'attribuer ou le retirer (un siège disponible est requis pour l'activer)",
            "Désactiver — révoque la connexion et l'accès Pilot ; les enregistrements qu'ils ont créés restent dans le CRM",
          ],
        },
        {
          title: "Rôles sur cette page",
          listItems: [
            "Propriétaire / Admin — peut ouvrir Configuration",
            "Membre — Opérations et Vues uniquement",
            "Invité — aucun siège attribué ; objets standard en lecture seule, pas d'interaction avec Opérations",
          ],
          tip: "Les demandes par code d'accès (quelqu'un qui s'est inscrit et a saisi votre code) sont examinées sous Configuration → Approbations, pas ici.",
        },
      ],
    },
    {
      id: "setup-approvals",
      title: "Approbations",
      keywords: ["approvals", "approbations", "join request", "demande d'accès", "pending", "en attente", "approve", "approuver", "reject", "rejeter"],
      paragraphs: ["Examinez les personnes qui ont demandé l'accès avec votre code d'accès de l'espace de travail."],
      guideBlocks: [
        {
          title: "À quoi sert cette page",
          paragraphs: [
            "Lorsqu'un nouvel utilisateur s'inscrit et saisit votre code d'accès, sa demande arrive ici jusqu'à ce que vous l'approuviez ou la rejetiez.",
          ],
        },
        {
          title: "Examiner une demande",
          listItems: [
            "Chaque ligne affiche le nom, l'e-mail et la date de la demande du demandeur",
            "Sélectionnez un profil de permissions avant d'approuver — requis pour que l'accès commence",
            "« Attribuer un siège » est cochée par défaut — décochez-la pour l'ajouter comme invité",
            "Approuver — l'ajoute comme membre ; il reçoit un e-mail de confirmation",
            "Rejeter — rejette la demande ; il reçoit un e-mail de notification",
          ],
        },
        {
          title: "Badge et état vide",
          listItems: [
            "Un badge de comptage sur Approbations dans la barre latérale affiche les demandes en attente",
            "Lorsqu'aucune demande n'est en attente, la liste est vide — rien à traiter",
          ],
          tip: "Les invitations par e-mail envoyées depuis Membres contournent cette page car vous pré-assignez un profil lors de l'envoi.",
        },
      ],
    },
    {
      id: "setup-permissions",
      title: "Permissions",
      keywords: ["permissions", "profile", "profil", "access", "accès", "read", "lecture", "edit", "édition", "create", "création", "delete", "suppression"],
      paragraphs: ["Les profils de permissions contrôlent ce que les membres et les clés API peuvent voir et modifier."],
      guideBlocks: [
        {
          title: "À quoi sert cette page",
          paragraphs: [
            "Les profils sont des modèles d'accès réutilisables. Assignez-les lors d'invitations de membres, d'approbations de demandes d'accès ou de création de clés API.",
          ],
        },
        {
          title: "Liste des profils",
          listItems: [
            "Chaque profil affiche combien de membres et de clés API l'utilisent",
            "Ouvrez un profil pour modifier les règles d'objets et de champs",
            "Créer un profil — partir de zéro avec un nom descriptif (ex. Commercial, Lecture seule)",
            "Profil Admin — accès complet verrouillé ; ne peut pas être supprimé",
          ],
        },
        {
          title: "Ce que contrôlent les profils",
          listItems: [
            "Accès aux objets — voir, créer, mettre à jour, supprimer par type d'enregistrement",
            "Accès aux champs — surcharges optionnelles de lecture/édition par colonne",
            "Pilot et l'API REST appliquent tous deux le profil du membre ou de la clé actif",
          ],
          tip: "Créez des profils restrictifs avant d'inviter des personnes ou d'émettre des clés API. Vous pourrez élargir l'accès plus tard.",
        },
        {
          title: "Notes d'enregistrement",
          listItems: [
            "Voir sur un objet inclut la lecture de ses notes",
            "Mettre à jour inclut la création et la suppression des notes (pas de permission notes séparée)",
            "Les invités en lecture seule peuvent lire les notes, pas les écrire",
          ],
        },
      ],
      relatedLinks: [{ label: "Notes dans Opérations", href: "#operations-notes" }],
    },
    {
      id: "setup-permissions-new",
      title: "Créer un profil de permissions",
      keywords: ["permissions", "create profile", "créer profil", "new profile", "nouveau profil"],
      paragraphs: ["Définir l'accès aux objets et champs pour un nouveau profil de permissions."],
      guideBlocks: [
        {
          title: "À quoi sert cette page",
          paragraphs: [
            "Construire un nouveau modèle d'accès avant de l'assigner à des membres ou des clés API.",
          ],
        },
        {
          title: "Nommage",
          listItems: [
            "Utilisez un nom clair — ex. Commercial, Analyste lecture seule, Bot d'intégration",
            "Les membres voient les noms de profil lorsque les administrateurs assignent l'accès",
          ],
        },
        {
          title: "Définir les règles",
          listItems: [
            "Commencez par les règles au niveau objet — quels types d'enregistrements peuvent être consultés ou modifiés",
            "Ajoutez des surcharges de champs uniquement là où vous devez masquer ou verrouiller des colonnes spécifiques",
            "Voir inclut les notes ; Mettre à jour inclut création et suppression des notes",
            "Enregistrez le profil, puis assignez-le depuis Membres, Approbations ou Clés API",
          ],
          tip: "Privilège minimum d'abord. Refusez la suppression sur les objets où les membres ne doivent que lire ou mettre à jour.",
        },
      ],
    },
    {
      id: "setup-permissions-edit",
      title: "Modifier un profil de permissions",
      keywords: ["permissions", "edit profile", "modifier profil", "object access", "accès objet", "field access", "accès champ"],
      paragraphs: ["Mettre à jour les règles d'un profil de permissions existant."],
      guideBlocks: [
        {
          title: "À quoi sert cette page",
          paragraphs: [
            "Les modifications s'appliquent immédiatement à chaque membre et clé API utilisant ce profil.",
          ],
        },
        {
          title: "Règles d'objets",
          listItems: [
            "Activer/désactiver voir / créer / mettre à jour / supprimer par type d'objet",
            "Voir inclut la lecture des notes ; Mettre à jour inclut création et suppression des notes",
            "Les membres perdent l'accès aux objets retirés de leur profil à la prochaine requête",
          ],
        },
        {
          title: "Règles de champs",
          listItems: [
            "Surcharges optionnelles de lecture et d'édition par champ",
            "Utile pour masquer des champs internes à certains rôles",
          ],
        },
        {
          title: "Avant de supprimer",
          listItems: [
            "Réassignez les membres et révoquez ou réémettez les clés API utilisant ce profil",
            "Le profil Admin verrouillé ne peut pas être supprimé",
          ],
          tip: "Pilot respecte ces règles en temps réel — testez avec un compte membre après des changements majeurs.",
        },
      ],
    },
    {
      id: "setup-objects",
      title: "Objets",
      keywords: ["objects", "objets", "contacts", "deals", "affaires", "custom object", "objet personnalisé", "api name", "nom api", "schema", "schéma"],
      paragraphs: ["Types d'enregistrements dans votre CRM — objets standard et personnalisés."],
      guideBlocks: [
        {
          title: "À quoi sert cette page",
          paragraphs: [
            "Les objets définissent quels types d'enregistrements existent : Contacts, Deals, Companies, et tout type personnalisé que vous ajoutez.",
          ],
        },
        {
          title: "Liste des objets",
          listItems: [
            "Objets standard — types CRM intégrés ; ne peuvent pas être supprimés",
            "Objets personnalisés — créer pour des types d'enregistrements spécifiques à votre secteur",
            "Ouvrir un objet pour gérer ses champs, ordre et paramètres",
          ],
        },
        {
          title: "Créer un objet personnalisé",
          listItems: [
            "Choisissez un nom d'affichage et un nom API à la création",
            "Le nom API est utilisé par Pilot et l'API REST — évitez de le modifier après mise en production",
            "Ajoutez des champs sur la page Champs ou depuis la vue détail de l'objet",
          ],
          tip: "Définissez les objets avant les champs. Ajoutez des champs lookup pour connecter les objets — voir Champs pour les types de relation.",
        },
      ],
      relatedLinks: [{ label: "Bases CRM — objets", href: "#crm-objects-and-records" }],
    },
    {
      id: "setup-objects-detail",
      title: "Paramètres d'objet",
      keywords: ["object detail", "détail objet", "rename object", "renommer objet", "attachments", "pièces jointes", "api name", "nom api"],
      paragraphs: ["Configurer un type d'objet unique."],
      guideBlocks: [
        {
          title: "À quoi sert cette page",
          paragraphs: [
            "Gérer le nom d'affichage, le nom API, les pièces jointes, la liste des champs et l'ordre des champs d'un objet.",
          ],
        },
        {
          title: "Renommer et nom API",
          listItems: [
            "Nom d'affichage — met à jour les libellés dans Opérations, Vues et les formulaires",
            "Nom API — identifiant stable pour Pilot et les intégrations ; le modifier casse les appels API existants",
          ],
        },
        {
          title: "Champs sur cet objet",
          listItems: [
            "Glisser pour réordonner — affecte les fiches d'enregistrement Opérations et les formulaires web",
            "Afficher dans la mise en page — masquer les champs optionnels dans Opérations, Vues live et Telegram tout en les gardant recherchables",
            "Les champs obligatoires ne peuvent pas être masqués de la mise en page",
            "Ajouter un champ — créer une nouvelle colonne sur cet objet",
            "Ouvrir un champ — modifier le type, les valeurs picklist ou supprimer",
          ],
        },
        {
          title: "Pièces jointes",
          listItems: [
            "Activer lorsque les membres doivent téléverser des fichiers sur les enregistrements de ce type",
            "Désactiver pour masquer l'interface de pièces jointes pour cet objet",
          ],
          tip: "Supprimer un objet personnalisé est irréversible et supprime tous ses enregistrements et champs.",
        },
      ],
    },
    {
      id: "setup-fields",
      title: "Champs",
      keywords: [
        "fields",
        "champs",
        "column",
        "colonne",
        "picklist",
        "select",
        "lookup",
        "type",
        "relationship",
        "relation",
        "order",
        "ordre",
      ],
      paragraphs: ["Colonnes de schéma regroupées par objet."],
      guideBlocks: [
        {
          title: "À quoi sert cette page",
          paragraphs: [
            "Les champs sont les colonnes de chaque objet. Pilot lit les types de champs et les noms API lors de la recherche, du filtrage, de la création et de la mise à jour d'enregistrements.",
          ],
        },
        {
          title: "Parcourir les champs",
          listItems: [
            "Les champs sont regroupés par objet — développez un objet pour voir ses colonnes",
            "Ouvrez un champ pour modifier le libellé, les options spécifiques au type ou supprimer",
            "Créer un champ — ajouter une colonne à l'objet sélectionné",
          ],
        },
        {
          title: "Types texte et contact",
          listItems: [
            "Texte (court) — noms, titres, valeurs sur une ligne",
            "Texte (long) — notes et descriptions",
            "E-mail, Téléphone, URL — formats validés pour les données de contact",
          ],
        },
        {
          title: "Nombres et dates",
          listItems: [
            "Nombre, Pourcentage — valeurs numériques",
            "Devise — montants ; formatés avec la devise par défaut de l'espace de travail",
            "Date, Date/heure — planification et filtres",
            "Numéro auto — identifiants séquentiels en lecture seule générés par le système",
          ],
        },
        {
          title: "Types choix et localisation",
          listItems: [
            "Select — liste de valeurs fixes ; glissez pour réordonner les options",
            "Case à cocher — indicateurs oui/non",
            "Pays — menu déroulant de pays ISO",
            "Adresse — rue, ville, région, code postal structurés",
          ],
        },
        {
          title: "Lookup — lier des objets",
          paragraphs: [
            "Les champs lookup connectent un enregistrement à un enregistrement sur un autre objet. C'est ainsi que les relations sont modélisées dans OSTRATA.",
          ],
          listItems: [
            "Exemple — Case.Contact → un Contact ; Case.Company → une Company",
            "Choisissez l'objet cible lors de la création du champ lookup — y compris Utilisateurs pour les membres",
            "Propriétaire est un lookup Utilisateurs obligatoire sur chaque objet ; les nouveaux enregistrements prennent le créateur",
            "Pilot définit les lookups par nom d'affichage (ex. « contact : Sarah Chen » ou le nom d'un membre)",
            "Les enregistrements liés apparaissent sur les fiches lorsque d'autres objets pointent en retour",
          ],
          tip: "Voir Bases CRM → Relations dans le centre d'aide pour le modèle de données complet. Utilisez des noms API explicites — deal_stage, pas field_3.",
        },
        {
          title: "Lookups Utilisateurs",
          listItems: [
            "Utilisateurs est un objet standard qui représente les membres de l'espace (comme User Salesforce)",
            "Créez un lookup et sélectionnez Utilisateurs comme cible — Propriétaire, Assigné, ou champs personnalisés",
            "Les Utilisateurs ne se créent pas comme enregistrements CRM ; les membres se gèrent dans Configuration → Membres",
          ],
        },
        {
          title: "Types de champs IA",
          listItems: [
            "Champ IA (Texte long) — génère un résumé et une recommandation de prochaine action à partir du contexte de l'enregistrement, dans la langue de l'espace de travail (Configuration → Paramètres)",
            "Champ IA (Score) — génère un score de 0 à 100 ; invite de scoring optionnelle sur le champ",
            "Lecture seule dans les formulaires — les valeurs sont remplies par l'IA, pas saisies par les membres",
            "Statut — en cours de génération, prêt ou erreur ; Opérations affiche une icône étincelle pour actualiser un enregistrement",
            "L'import en masse ignore la génération IA — utilisez Configuration → IA et Agents après import",
          ],
        },
      ],
      relatedLinks: [{ label: "Bases CRM — tous les types de champs", href: "#crm-fields-and-types" }],
    },
    {
      id: "setup-fields-detail",
      title: "Paramètres de champ",
      keywords: ["field detail", "détail champ", "picklist", "select", "lookup", "relationship", "relation", "api name", "nom api"],
      paragraphs: ["Configurer un champ unique sur un objet."],
      guideBlocks: [
        {
          title: "À quoi sert cette page",
          paragraphs: [
            "Modifier le libellé, le texte d'aide, les options spécifiques au type et le nom API d'un champ.",
          ],
        },
        {
          title: "Libellé et texte d'aide",
          listItems: [
            "Libellé — ce que les membres voient sur les fiches d'enregistrement et les formulaires",
            "Texte d'aide — indication optionnelle affichée lors de la saisie",
          ],
        },
        {
          title: "Select (liste de valeurs)",
          listItems: [
            "Ajouter, réordonner ou désactiver des options",
            "L'ordre des options affecte les menus déroulants et filtres dans Opérations",
            "Les noms API des options sont fixés après création",
          ],
        },
        {
          title: "Lookup (relation)",
          listItems: [
            "Objet cible — vers quel type d'enregistrement ce champ peut pointer",
            "Chaque lookup stocke un ID d'enregistrement lié plus un nom d'affichage",
            "Changer l'objet cible après l'existence de données peut invalider les liens existants — planifiez avant mise en production",
            "Lookups inverses — les autres objets qui pointent ici s'affichent automatiquement comme enregistrements liés",
          ],
        },
        {
          title: "Autres types",
          listItems: [
            "Devise — hérite de la devise par défaut de l'espace de travail pour l'affichage",
            "Adresse — sous-champs pour rue, ville, région, code postal, pays",
            "Nom API — fixé après création ; utilisé par Pilot et l'API REST",
          ],
        },
        {
          title: "Supprimer un champ",
          paragraphs: [
            "Supprime les données de cette colonne sur chaque enregistrement de cet objet. Action irréversible.",
          ],
          tip: "Pour masquer un champ à certains rôles sans supprimer les données, utilisez plutôt les règles de permissions au niveau champ.",
        },
      ],
    },
    {
      id: "setup-forms",
      title: "Formulaires web",
      keywords: ["forms", "formulaires", "embed", "intégrer", "public", "submission", "soumission", "web form"],
      paragraphs: ["Formulaires intégrables qui créent des enregistrements CRM."],
      guideBlocks: [
        {
          title: "À quoi sert cette page",
          paragraphs: [
            "Les formulaires web permettent aux visiteurs externes de soumettre des données qui créent des enregistrements sur un objet choisi.",
          ],
        },
        {
          title: "Liste des formulaires",
          listItems: [
            "Chaque formulaire cible un type d'objet",
            "Ouvrez un formulaire pour modifier les champs, publier le code d'intégration ou consulter les soumissions",
            "Créer un formulaire — démarrer un nouveau formulaire public",
          ],
        },
        {
          title: "Flux typique",
          listItems: [
            "Créer le formulaire → mapper les champs → publier le snippet d'intégration",
            "Les soumissions créent des enregistrements ; supprimer un formulaire ne supprime pas les enregistrements déjà créés",
          ],
          tip: "Assurez-vous que les profils de permissions de votre équipe autorisent la création sur l'objet cible.",
        },
      ],
    },
    {
      id: "setup-forms-new",
      title: "Créer un formulaire web",
      keywords: ["forms", "formulaires", "create form", "créer formulaire", "new form", "nouveau formulaire"],
      paragraphs: ["Démarrer un nouveau formulaire intégrable."],
      guideBlocks: [
        {
          title: "À quoi sert cette page",
          paragraphs: ["Définir un nouveau formulaire public et choisir quel objet reçoit les soumissions."],
        },
        {
          title: "Étapes de configuration",
          listItems: [
            "Nommez le formulaire pour référence interne",
            "Sélectionnez l'objet cible — chaque soumission crée un enregistrement de ce type",
            "Ajoutez et mappez les champs après création",
          ],
        },
      ],
    },
    {
      id: "setup-forms-edit",
      title: "Modifier un formulaire web",
      keywords: ["forms", "formulaires", "embed", "intégrer", "submissions", "soumissions", "publish", "publier"],
      paragraphs: ["Configurer les champs, publier et examiner les soumissions d'un formulaire."],
      guideBlocks: [
        {
          title: "À quoi sert cette page",
          paragraphs: [
            "Mapper les champs du formulaire aux champs d'objet, personnaliser le texte, publier le snippet d'intégration et examiner les soumissions.",
          ],
        },
        {
          title: "Champs et mapping",
          listItems: [
            "Ajoutez des champs et mappez chacun à un champ d'objet",
            "Texte d'aide — indication optionnelle pour les répondants",
            "Réordonnez les champs pour contrôler la disposition dans l'intégration",
          ],
        },
        {
          title: "Publication et soumissions",
          listItems: [
            "Copiez le code d'intégration sur votre site web ou page d'atterrissage",
            "Journal des soumissions — voir ce qui a été reçu et quand",
            "Chaque soumission réussie crée un enregistrement CRM",
          ],
        },
      ],
    },
    {
      id: "setup-import",
      title: "Import de données",
      keywords: [
        "import",
        "bulk",
        "masse",
        "csv",
        "excel",
        "xlsx",
        "migrate",
        "migration",
        "external crm",
        "crm externe",
        "data import",
        "import de données",
      ],
      paragraphs: [
        "Les administrateurs de l'espace de travail peuvent importer en masse des enregistrements depuis CSV ou Excel via un assistant guidé. Objets standard, objets personnalisés et enregistrements liés optionnels dans le même fichier sont pris en charge.",
      ],
      relatedLinks: [
        { label: "Bases CRM — import de données", href: "#crm-data-import" },
        { label: "Import — téléverser un fichier", href: "#setup-import-upload" },
        { label: "Import — enregistrements liés", href: "#setup-import-related" },
      ],
      guideBlocks: [
        {
          title: "À quoi sert cette page",
          paragraphs: [
            "Importer des lignes depuis un tableur ou un export CRM vers des objets standard ou personnalisés. Chaque ligne est validée avant toute écriture de données.",
          ],
        },
        {
          title: "Étapes de l'assistant",
          listItems: [
            "Téléverser — CSV ou Excel, jusqu'à 10 Mo et 10 000 lignes",
            "Source — Tableur, CRM externe (mappings suggérés) ou mapping personnalisé",
            "Mapper les colonnes — faire correspondre les en-têtes du fichier aux champs OSTRATA",
            "Objet lié — données entreprise (ou autre) intégrées optionnelles dans le même fichier",
            "Doublons — créer, ignorer ou mettre à jour les enregistrements correspondants",
            "Valider — contrôle tout ou rien ; corrigez chaque erreur avant l'exécution de l'import",
          ],
        },
        {
          title: "Après l'import",
          listItems: [
            "Les imports s'exécutent en arrière-plan — consultez l'historique d'import pour le statut",
            "Vous recevez une notification in-app lorsque la tâche se termine",
            "Réimporter le même fichier avec Update fusionne les valeurs non vides dans les enregistrements correspondants",
            "L'import en masse ne génère pas les champs IA — utilisez Configuration → IA et Agents pour les remplir par lot",
            "API REST — même flux via POST /api/v1/import/jobs (clé administrateur de l'espace de travail)",
          ],
          tip: "Le schéma est figé à la validation. Si vous ajoutez des champs en cours d'import, démarrez un nouvel import.",
        },
      ],
    },
    {
      id: "setup-export",
      title: "Export de données",
      keywords: [
        "export",
        "sauvegarde",
        "backup",
        "csv",
        "zip",
        "planification",
        "encodage",
        "utf-8",
        "export de données",
        "téléchargement",
      ],
      paragraphs: [
        "Les administrateurs de l'espace de travail peuvent exporter les enregistrements CRM en fichiers CSV regroupés dans un ZIP — à la demande ou selon un planning hebdomadaire ou mensuel par espace de travail.",
      ],
      relatedLinks: [
        { label: "Bases CRM — export de données", href: "#crm-data-export" },
        { label: "Export — planification", href: "#setup-export-schedule" },
      ],
      guideBlocks: [
        {
          title: "À quoi sert cette page",
          paragraphs: [
            "Téléchargez une copie des données de votre espace de travail pour sauvegarde, migration ou analyse. Chaque objet est exporté dans un CSV distinct à l'intérieur d'un ZIP.",
          ],
        },
        {
          title: "Exporter maintenant",
          listItems: [
            "Choisir l'encodage du fichier (UTF-8 recommandé)",
            "Optionnellement remplacer les retours à la ligne par des espaces pour faciliter la réimportation",
            "Inclure tous les objets ou sélectionner des objets via la liste multi-sélection",
            "L'export s'exécute en arrière-plan — vous recevez un e-mail et une notification in-app à la fin",
          ],
        },
        {
          title: "Conservation",
          listItems: [
            "Les liens de téléchargement ZIP expirent après 48 heures",
            "Les entrées d'historique d'export sont permanentes et ne peuvent pas être supprimées",
            "Les exports expirés restent dans le tableau d'historique avec le statut Expiré",
          ],
          tip: "Utilisez Inclure tous les objets pour les exports planifiés afin d'inclure les nouveaux objets à chaque exécution.",
        },
      ],
    },
    {
      id: "setup-export-schedule",
      title: "Export de données — planification",
      keywords: [
        "planifier export",
        "export hebdomadaire",
        "export mensuel",
        "cron",
        "fuseau horaire",
        "export récurrent",
      ],
      paragraphs: [
        "Chaque espace de travail peut avoir un planning d'export récurrent avec son propre jour, heure et fuseau horaire — indépendamment des autres espaces.",
      ],
      relatedLinks: [{ label: "Configuration — Export de données", href: "#setup-export" }],
      guideBlocks: [
        {
          title: "Options de planification",
          listItems: [
            "Hebdomadaire — choisir un jour de la semaine",
            "Mensuel — choisir un jour du mois (1–28)",
            "Les dates de début et de fin définissent la période active",
            "L'heure de début préférée utilise le fuseau horaire personnel de l'administrateur (Espace personnel)",
          ],
        },
        {
          title: "File d'attente",
          paragraphs: [
            "L'heure exacte de démarrage dépend de l'activité de la file de tâches en arrière-plan, comme pour les autres tâches planifiées de l'espace de travail.",
          ],
        },
      ],
    },
    {
      id: "setup-import-upload",
      title: "Import — téléverser un fichier",
      keywords: [
        "import upload",
        "téléverser",
        "csv",
        "excel",
        "xlsx",
        "xls",
        "headers",
        "en-têtes",
        "file size",
        "taille fichier",
        "row limit",
        "limite lignes",
        "10 mb",
        "10000",
      ],
      paragraphs: [
        "Téléversez un fichier CSV ou Excel exporté depuis un tableur ou un autre CRM. OSTRATA lit la première feuille de calcul et traite la première ligne comme en-têtes de colonnes.",
      ],
      relatedLinks: [{ label: "Bases CRM — import de données en masse", href: "#crm-data-import" }],
      guideBlocks: [
        {
          title: "Formats pris en charge",
          listItems: [
            "CSV (.csv)",
            "Excel (.xlsx, .xls) — seule la première feuille est importée",
            "Encodage UTF-8 ou Excel standard ; les dates sont analysées depuis les valeurs de cellule",
          ],
        },
        {
          title: "Limites",
          listItems: [
            "Taille maximale du fichier : 10 Mo",
            "Lignes de données maximales : 10 000 (ligne d'en-tête non comptée)",
            "Les lignes vides sont ignorées ; les fichiers entièrement vides sont rejetés",
          ],
        },
        {
          title: "Structure du fichier",
          listItems: [
            "La première ligne doit contenir les en-têtes de colonnes — chaque colonne nécessite un nom d'en-tête unique",
            "Un objet principal par fichier (ex. toutes les lignes sont des Contacts, ou toutes des Companies)",
            "Les colonnes d'objet lié sont optionnelles — mappez-les à une étape ultérieure de l'assistant",
            "Au moins une ligne de données est requise après l'en-tête",
          ],
        },
        {
          title: "Avant le téléversement",
          listItems: [
            "Supprimez totaux, sous-totaux, pieds de page et lignes de notes de l'export",
            "Supprimez ou masquez les feuilles supplémentaires inutiles (Excel)",
            "Exportez un type d'objet par fichier lorsque les données ne sont pas combinées sur une ligne",
            "Pour des fichiers entreprise et contact séparés, importez d'abord les Companies, puis les Contacts",
          ],
          tip: "Un fichier avec des lignes contact et des colonnes entreprise peut utiliser le mapping d'objet lié intégré au lieu de deux imports séparés.",
        },
      ],
    },
    {
      id: "setup-import-mapping",
      title: "Import — mapping des colonnes",
      keywords: [
        "import mapping",
        "mapping",
        "columns",
        "colonnes",
        "external crm",
        "crm externe",
        "embedded",
        "intégré",
        "company",
        "entreprise",
        "field types",
        "types de champs",
        "picklist",
        "auto number",
        "numéro auto",
      ],
      paragraphs: [
        "Faites correspondre chaque colonne du fichier à un champ OSTRATA sur l'objet principal. Les colonnes non mappées sont ignorées. Les champs obligatoires doivent être mappés ou satisfaits par des valeurs par défaut.",
      ],
      relatedLinks: [
        { label: "Import — enregistrements liés", href: "#setup-import-related" },
        { label: "Bases CRM — import de données en masse", href: "#crm-data-import" },
      ],
      guideBlocks: [
        {
          title: "Préréglages source",
          listItems: [
            "Tableur — CSV ou Excel générique ; mappez les colonnes manuellement",
            "CRM externe — suggère les noms de colonnes d'export courants (contacts, entreprises, affaires)",
            "Mapping personnalisé — aucune suggestion automatique",
          ],
        },
        {
          title: "Règles de mapping des champs",
          listItems: [
            "Texte, e-mail, téléphone, URL, date et devise acceptent les valeurs d'export typiques",
            "Champs Select / picklist acceptent les libellés d'option ou les valeurs internes",
            "Les champs lookup sur l'objet principal ne sont pas remplis depuis des colonnes arbitraires — utilisez plutôt le mapping d'objet lié intégré",
            "Les champs obligatoires doivent être mappés ; la validation échoue si une valeur obligatoire manque",
          ],
        },
        {
          title: "Champs au comportement différent",
          listItems: [
            "Numéro auto — généré par OSTRATA à la création ; mappez les ID hérités (ex. CASE-1234) vers un champ texte",
            "Totaux de devis calculés — lecture seule ; ne peuvent pas être importés",
            "Events — les enregistrements importés se synchronisent avec Google Calendar lorsque votre compte est connecté",
          ],
          tip: "Si une colonne ressemble à un ID hérité mais est mappée à un champ numéro auto, OSTRATA vous avertit d'utiliser un champ texte à la place.",
        },
      ],
    },
    {
      id: "setup-import-related",
      title: "Import — enregistrements liés",
      keywords: [
        "import related",
        "enregistrements liés",
        "embedded",
        "intégré",
        "company",
        "companies",
        "entreprises",
        "lookup",
        "link",
        "lien",
        "related object",
        "objet lié",
        "contacts and companies",
        "contacts et entreprises",
      ],
      paragraphs: [
        "Lorsque chaque ligne inclut des détails pour un objet lié — par exemple nom et site web d'entreprise sur des lignes contact — vous pouvez créer ou mettre à jour ces enregistrements liés et les lier automatiquement dans la même tâche d'import.",
      ],
      relatedLinks: [
        { label: "Import — mapping des colonnes", href: "#setup-import-mapping" },
        { label: "Bases CRM — import de données en masse", href: "#crm-data-import" },
      ],
      guideBlocks: [
        {
          title: "Quand utiliser le mapping intégré",
          listItems: [
            "Votre export combine données principales et liées sur une ligne (exports contact CRM courants)",
            "Vous voulez créer et lier des Companies (ou autre objet) sans fichier d'import séparé",
            "Chaque ligne partage une clé de correspondance pour l'enregistrement lié (généralement le nom d'entreprise)",
          ],
        },
        {
          title: "Fonctionnement",
          listItems: [
            "Choisissez le type d'objet lié (ex. Companies)",
            "Mappez les colonnes du fichier aux champs de cet objet (nom, site web, secteur, etc.)",
            "Choisissez la colonne qui identifie chaque enregistrement lié — les lignes avec la même valeur partagent un enregistrement lié",
            "Choisissez le champ lookup sur l'objet principal qui doit pointer vers l'enregistrement lié (ex. Contact → Company)",
            "OSTRATA crée ou met à jour d'abord les enregistrements liés, puis crée les enregistrements principaux avec le lien défini",
          ],
        },
        {
          title: "Exemple",
          paragraphs: [
            "Un export contact avec colonnes E-mail, Prénom, Nom entreprise et Site web entreprise : mappez E-mail et noms vers Contacts, activez Companies intégrées, mappez Nom entreprise → Name et Site web entreprise → Website, définissez Nom entreprise comme clé de correspondance, et liez via le lookup Company sur Contacts.",
          ],
        },
        {
          title: "La gestion des doublons s'applique aux deux",
          listItems: [
            "Les enregistrements liés utilisent le même mode Create / Skip / Update que les enregistrements principaux",
            "Companies et objets basés sur le nom correspondent sur le nom normalisé",
            "La validation affiche des comptages séparés de créations, mises à jour et ignorés pour enregistrements principaux et liés",
          ],
          tip: "Si entreprises et contacts sont dans des fichiers séparés, importez d'abord les Companies, puis importez les Contacts sans mapping intégré.",
        },
      ],
    },
    {
      id: "setup-import-duplicates",
      title: "Import — gestion des doublons",
      keywords: [
        "import duplicate",
        "doublon",
        "update",
        "mettre à jour",
        "skip",
        "ignorer",
        "create",
        "créer",
        "match",
        "correspondance",
        "email",
        "phone",
        "téléphone",
        "re-import",
        "réimporter",
        "merge",
        "fusionner",
      ],
      paragraphs: [
        "Choisissez ce qui se passe lorsqu'une ligne importée correspond à un enregistrement existant dans votre espace de travail. S'applique à l'objet principal et à tout objet lié intégré.",
      ],
      relatedLinks: [{ label: "Import — valider", href: "#setup-import-validate" }],
      guideBlocks: [
        {
          title: "Modes",
          listItems: [
            "Create — insère toujours un nouvel enregistrement, même lorsqu'une correspondance existe",
            "Skip — laisse les enregistrements existants inchangés ; les lignes non correspondantes sont quand même créées",
            "Update — fusionne les valeurs non vides de l'import dans les enregistrements correspondants (recommandé pour réimports et migrations)",
          ],
        },
        {
          title: "Comment les enregistrements sont correspondus",
          listItems: [
            "Contacts — adresse e-mail d'abord, puis numéro de téléphone normalisé",
            "Companies et la plupart des objets basés sur le nom — nom normalisé",
            "Enregistrements liés intégrés — colonne clé de correspondance que vous choisissez (généralement nom d'entreprise)",
          ],
        },
        {
          title: "Comportement du mode Update",
          listItems: [
            "Seules les valeurs non vides du fichier écrasent les valeurs de champ existantes",
            "Les cellules vides laissent la valeur actuelle inchangée",
            "Réimporter un export CRM mis à jour actualise les champs modifiés sans dupliquer les enregistrements",
          ],
          tip: "Update est le mode par défaut. Utilisez Create uniquement lorsque vous voulez intentionnellement des doublons.",
        },
      ],
    },
    {
      id: "setup-import-validate",
      title: "Import — valider",
      keywords: [
        "import validate",
        "valider",
        "dry run",
        "simulation",
        "errors",
        "erreurs",
        "all or nothing",
        "tout ou rien",
        "validation",
        "schema frozen",
        "schéma figé",
      ],
      paragraphs: [
        "OSTRATA valide chaque ligne avant d'écrire des données. Une erreur bloque l'import entier — corrigez le fichier ou le mapping et validez à nouveau.",
      ],
      relatedLinks: [
        { label: "Import — gestion des doublons", href: "#setup-import-duplicates" },
        { label: "Historique d'import", href: "#setup-import-history" },
      ],
      guideBlocks: [
        {
          title: "Ce que la validation vérifie",
          listItems: [
            "Les champs obligatoires ont des valeurs sur chaque ligne",
            "E-mail, téléphone, date, devise et valeurs select sont valides pour leur type de champ",
            "Aperçu de correspondance des doublons — comptages de créations, mises à jour et ignorés pour enregistrements principaux et liés",
            "Mapping intégré — clé de correspondance, champ de lien et mappings de champs liés complets",
            "Events — connexion Google Calendar lors de l'import d'Events (avertissement si déconnecté)",
          ],
        },
        {
          title: "Validation tout ou rien",
          listItems: [
            "Pas d'imports partiels — si une ligne échoue, rien n'est écrit",
            "Le schéma est figé à la validation — ajouter des champs en cours d'import nécessite une nouvelle tâche",
            "Après validation réussie, exécutez l'import ; les grandes tâches s'exécutent en arrière-plan",
          ],
        },
        {
          title: "Correspondance des doublons (résumé)",
          listItems: [
            "Contacts — e-mail, puis téléphone normalisé",
            "Companies et objets basés sur le nom — nom normalisé",
            "Le mode Update fusionne uniquement les valeurs non vides de l'import dans les enregistrements correspondants",
          ],
          tip: "Revoyez les comptages du résumé de validation avant l'exécution. Ils reflètent votre mode doublon et le mapping intégré.",
        },
      ],
    },
    {
      id: "setup-import-history",
      title: "Historique d'import",
      keywords: ["import history", "historique import", "import status", "statut import", "notification", "background", "arrière-plan"],
      paragraphs: ["Imports passés, statut des tâches et notifications de fin."],
      guideBlocks: [
        {
          title: "Statuts des tâches",
          listItems: [
            "Brouillon — téléversement commencé mais import non terminé ; aucune donnée CRM écrite",
            "En cours — import en progression",
            "Terminé — enregistrements créés ou mis à jour",
            "Échoué — aucune donnée partielle ; corrigez le fichier et importez à nouveau",
          ],
        },
        {
          title: "Nettoyer les brouillons",
          listItems: [
            "Supprimer — efface une ligne d'historique (toute tâche qui n'est pas en cours)",
            "Effacer les brouillons — supprime toutes les sessions brouillon de l'espace de travail",
            "Démarrer un nouvel import abandonne vos autres sessions brouillon et prêtes",
            "Les brouillons de plus de 7 jours sont supprimés automatiquement à l'ouverture de cette page",
          ],
        },
      ],
    },
    {
      id: "setup-ai-and-agents",
      title: "IA et Agents",
      keywords: [
        "ai",
        "ia",
        "agents",
        "champ ia",
        "champs ia",
        "lot",
        "batch",
        "bulk ai",
        "ai insights",
        "ai score",
        "générer",
        "régénérer",
        "manquant",
        "date de création",
        "mise à jour en masse",
      ],
      paragraphs: [
        "Les administrateurs de l'espace de travail peuvent générer en masse les valeurs des champs IA (Texte long) et IA (Score) pour les enregistrements correspondant aux filtres. Les tâches s'exécutent en arrière-plan pendant que vous travaillez ailleurs.",
      ],
      relatedLinks: [
        { label: "Bases CRM — types de champs IA", href: "#crm-fields-and-types" },
        { label: "Configuration — Champs", href: "#setup-fields" },
        { label: "Configuration — Import de données", href: "#setup-import" },
      ],
      guideBlocks: [
        {
          title: "À quoi sert cette page",
          paragraphs: [
            "Après un import en masse ou lorsque d'anciens enregistrements n'ont jamais reçu de valeurs IA, lancez un lot ici au lieu d'actualiser les enregistrements un par un dans Opérations.",
          ],
          listItems: [
            "Seuls les objets qui possèdent déjà des champs IA apparaissent dans le menu déroulant",
            "Un seul lot à la fois par espace de travail",
            "Progression, annulation et historique des lots récents sont affichés sur cette page",
          ],
        },
        {
          title: "Filtres",
          listItems: [
            "Objet — le type d'enregistrement dont les champs IA doivent être générés",
            "Créé à partir du / Créé jusqu'au — inclut les enregistrements dont created_at est dans cette plage (inclusif)",
            "Aperçu du nombre — se met à jour lorsque vous changez objet, dates ou mode",
          ],
          tip: "Utilisez d'abord une plage de dates étroite pour valider le nombre avant un grand lot.",
        },
        {
          title: "Enregistrements à traiter",
          listItems: [
            "Manquants ou en échec uniquement — ignore les enregistrements qui ont déjà des valeurs IA prêtes ; inclut les états vides et erreur",
            "Tout régénérer — recalcule les champs IA même lorsque des valeurs existent déjà",
            "Les enregistrements avec des champs IA en cours de génération sont ignorés jusqu'à la fin",
          ],
        },
        {
          title: "Limites et comportement",
          listItems: [
            "Maximum 500 enregistrements par lot — si davantage correspondent, seuls les 500 premiers par date de création sont mis en file",
            "Chaque enregistrement actualise tous les champs IA de cet objet en une passe",
            "Le texte des insights utilise la langue de l'espace de travail définie dans Configuration → Paramètres, pas la langue d'interface de chaque membre",
            "L'import en masse ne génère pas automatiquement les champs IA — lancez un lot ici après import si nécessaire",
            "L'actualisation manuelle par étincelle dans Opérations fonctionne toujours pour un enregistrement individuel",
          ],
        },
        {
          title: "Pendant et après un lot",
          listItems: [
            "Démarrer le lot — la tâche passe en cours ; la barre de progression affiche traités / total",
            "Quitter la page — la tâche continue en arrière-plan",
            "Annuler — s'arrête après le bloc en cours ; les enregistrements déjà terminés conservent leurs nouvelles valeurs",
            "Vous recevez une notification in-app à la fin du lot — pas une par enregistrement",
            "Lots récents — liste les lots passés avec réussis, échecs et statut",
          ],
        },
      ],
    },
    {
      id: "setup-api",
      title: "Clés API",
      keywords: [
        "api",
        "key",
        "keys",
        "clés",
        "clés api",
        "rest",
        "integration",
        "intégration",
        "developer",
        "développeur",
        "pro",
      ],
      paragraphs: [
        "Émettre des clés API REST liées à des profils de permissions. Créer et utiliser une clé nécessite un siège PRO (payant ou plateforme) pour le propriétaire de la clé.",
      ],
      relatedLinks: [{ label: "Documentation API REST", href: "/docs/api" }],
      guideBlocks: [
        {
          title: "À quoi sert cette page",
          paragraphs: [
            "Les clés API authentifient l'accès programmatique à votre espace de travail. Chaque clé hérite exactement d'un profil de permissions.",
            "Même règle que MCP : le membre propriétaire de la clé doit avoir un siège payant ou plateforme.",
          ],
        },
        {
          title: "Créer une clé",
          listItems: [
            "Créez d'abord un profil de permissions si vous avez besoin d'un accès personnalisé",
            "Confirmez que vous avez un siège PRO (abonnez-vous ou demandez un siège payant à un admin)",
            "Émettre une clé — nommez-la pour l'intégration (Zapier, ETL interne, etc.)",
            "Copiez le secret immédiatement — il n'est affiché qu'une seule fois",
          ],
        },
        {
          title: "Gérer les clés",
          listItems: [
            "Révoquer — désactiver une clé compromise ou inutilisée",
            "Les clés héritent du profil attaché — utilisez l'administrateur de l'espace de travail pour les API d'import en masse",
            "Utilisez l'authentification Bearer sur les endpoints /api/v1",
          ],
          tip: "Les tâches d'import en masse sont à /api/v1/import/jobs. Consultez la documentation API REST pour le flux complet.",
        },
      ],
    },
    {
      id: "setup-webhooks",
      title: "Webhooks",
      keywords: [
        "webhook",
        "webhooks",
        "n8n",
        "sortant",
        "entrant",
        "événement",
        "automation",
        "auth en-tête",
        "bearer",
      ],
      paragraphs: [
        "Configurez des événements sortants sur les enregistrements et des points d'entrée qui créent ou mettent à jour des enregistrements CRM depuis du JSON externe. Les webhooks nécessitent un espace PRO (au moins un siège payant ou plateforme).",
        "Utilisez l'onglet Journal des événements pour vérifier les livraisons pendant les tests d'intégration.",
      ],
      relatedLinks: [
        { label: "Documentation API REST", href: "/docs/api" },
        { label: "Setup → Webhooks", href: "/dashboard/webhooks" },
      ],
      guideBlocks: [
        {
          title: "Webhooks sortants",
          listItems: [
            "OSTRATA envoie du JSON quand les objets sélectionnés sont créés, mis à jour ou supprimés.",
            "Chaque règle pointe vers une URL d'abonné (plateforme d'automatisation, service personnalisé, etc.).",
            "Auth en-tête, auth basique ou signature HMAC — selon ce qu'attend l'abonné.",
            "Option par règle pour inclure les imports en masse (désactivé par défaut).",
            "Payload de test modifiable : envoyer webhook.test sans toucher aux enregistrements.",
          ],
        },
        {
          title: "Webhooks entrants",
          listItems: [
            "Les systèmes externes envoient du JSON vers /api/webhooks/inbound/{id} avec jeton Bearer whk_…",
            "Mapper les chemins JSON vers les champs CRM : créer, mettre à jour ou upsert.",
            "Assigner un profil de permissions pour limiter les écritures.",
          ],
        },
        {
          title: "Journal des événements",
          listItems: [
            "Filtrer par direction (entrant/sortant), date, statut et règle webhook.",
            "Inspecter le payload reçu, les champs mappés, la réponse HTTP et le lien vers l'enregistrement.",
            "Conservation 14 jours.",
          ],
        },
        {
          title: "Exemple : n8n",
          paragraphs: [
            "Ces étapes utilisent n8n comme référence concrète. Le même flux fonctionne avec tout outil capable de recevoir des webhooks POST authentifiés ou d'envoyer des requêtes HTTP avec Bearer Auth.",
          ],
          listItems: [
            "Sortant — Dans n8n, ajoutez un nœud Webhook : méthode HTTP POST, authentification Header Auth.",
            "Copiez l'URL de production (par ex. https://votre-n8n.example/webhook/abc-123).",
            "Dans OSTRATA Setup → Webhooks → Sortants, ajoutez une règle : objets et événements, collez l'URL, choisissez Auth en-tête.",
            "Enregistrez et copiez le secret d'en-tête affiché une seule fois. Dans n8n Header Auth, utilisez le même nom d'en-tête (par défaut X-OSTRATA-Webhook-Key) et la même valeur.",
            "Activez le workflow, cliquez sur Test dans OSTRATA, et confirmez la livraison dans Journal des événements.",
            "Entrant — Dans OSTRATA Setup → Webhooks → Entrants, créez un point d'entrée, mappez les chemins JSON, copiez l'URL et le jeton whk_… affiché une fois.",
            "Dans n8n, ajoutez un nœud HTTP Request : POST vers l'URL entrante, Bearer Auth, corps JSON du nœud précédent.",
            "Exécutez le workflow et vérifiez payload, champs mappés et lien enregistrement sous Journal des événements (Entrant).",
          ],
          tip: "Changer l'authentification sur une règle sortante existante génère de nouveaux identifiants à l'enregistrement. Mettez à jour l'identifiant côté abonné (par ex. Header Auth n8n) avant le trafic réel.",
        },
      ],
      codeBlocks: [
        {
          label: "Auth en-tête côté abonné",
          language: "text",
          code: "Authentication : Header Auth\nName : X-OSTRATA-Webhook-Key\nValue : <secret copié depuis OSTRATA après enregistrement>",
        },
        {
          label: "Requête HTTP entrante",
          language: "text",
          code: "Method : POST\nURL : https://votre-ostrata.example/api/webhooks/inbound/<webhook-id>\nAuthentication : Bearer Auth\nToken : whk_<jeton copié une fois depuis Setup>",
        },
        {
          label: "Exemple de corps JSON entrant",
          language: "json",
          code: '{\n  "customer": {\n    "email": "ada@example.com",\n    "name": "Ada Lovelace"\n  }\n}',
        },
      ],
    },
    {
      id: "setup-logs",
      title: "Journaux",
      keywords: [
        "journaux",
        "logs",
        "audit",
        "activité",
        "mcp",
        "crud",
        "pilot",
        "conservation",
        "admin",
      ],
      paragraphs: [
        "Consultez l'activité de l'espace et les appels d'outils MCP. Conservation 14 jours.",
        "Le texte des messages, les payloads HTTP webhook et les corps de requête MCP complets ne sont pas stockés — seulement des résumés compacts.",
      ],
      relatedLinks: [
        { label: "Setup → Journaux", href: "/dashboard/logs" },
        { label: "Personnel → MCP", href: "/dashboard/personal/mcp" },
      ],
      guideBlocks: [
        {
          title: "Onglet Activité",
          listItems: [
            "Création, mise à jour et suppression d'enregistrements avec nom d'objet et id.",
            "Résumés des tours Pilot (canal, type, outils) sans contenu des messages.",
            "Filtres par catégorie, source, membre et période.",
            "Exportez les filtres actifs en CSV (jusqu'à 5 000 lignes par téléchargement).",
          ],
        },
        {
          title: "Onglet MCP",
          listItems: [
            "Chaque appel d'outil MCP avec nom de connexion et membre propriétaire.",
            "Statut succès ou erreur, durée et résumé compact des entrées.",
            "Exportez les filtres actifs en CSV (jusqu'à 5 000 lignes par téléchargement).",
            "Les lectures à fort volume n'enregistrent que les noms d'objets et limites.",
          ],
        },
        {
          title: "Conservation",
          listItems: [
            "Les entrées de plus de 14 jours sont purgées automatiquement.",
            "Révoquer une connexion MCP ou retirer un membre conserve l'historique ; l'acteur peut être inconnu si l'utilisateur a été supprimé.",
          ],
        },
      ],
    },
  ];
}
