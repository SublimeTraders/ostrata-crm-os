import type { HelpGuideSection } from "@/lib/help/types";
import {
  HELP_DASHBOARDS_BUILDER_GRID_IMAGE,
  HELP_DASHBOARDS_CHART_SETTINGS_IMAGE,
} from "@/lib/help/constants";

export function getViewsSectionsFr(): HelpGuideSection[] {
  return [
    {
      id: "views-standard-overview",
      title: "Que sont les vues standard ?",
      keywords: [
        "standard view",
        "vues standard",
        "vue de base",
        "liste",
        "kanban",
        "modèle",
        "admin",
        "membre",
        "permissions",
        "qui peut",
      ],
      paragraphs: [
        "Les vues standard sont des listes et kanbans partagés pour vos objets CRM. Elles offrent un point de départ cohérent sans créer une vue dynamique à partir de zéro.",
        "Ouvrez Vues dans la navigation et choisissez Vues standard. Les vues préremplies couvrent Entreprises, Contacts, Opportunités, Tâches, Contrats, Pistes et Commandes. Les tableaux de bord sont sous Vues → Tableaux de bord. Les admins peuvent en ajouter d'autres depuis la barre latérale.",
        "Sur le panneau d'enregistrement, Notes puis Pièces jointes sont sous le nom (contour jaune, icône et libellé). Chacune ouvre un panneau à gauche de la fiche, au même emplacement. Enrichir reste sur cette ligne quand il est disponible.",
      ],
      guideBlocks: [
        {
          title: "À quoi sert cette page",
          paragraphs: [
            "Parcourir et modifier les enregistrements CRM dans des listes et kanbans partagés. Tout le monde part de la même mise en page ; vous pouvez personnaliser colonnes et filtres pour vous seul sans changer le défaut de l'espace.",
          ],
        },
        {
          title: "Qui peut faire quoi",
          paragraphs: [
            "Les rôles ci-dessous sont ceux de l'espace. Créer ou modifier des enregistrements dépend aussi de vos permissions objet (Configuration → Permissions).",
          ],
          listItems: [
            "Tout le monde — ouvrir les vues standard, rechercher, filtrer, trier, basculer liste/kanban si les deux sont autorisés",
            "Tout le monde — enregistrer des colonnes, filtres et type de vue personnels (visibles seulement pour vous)",
            "Tout le monde — organiser votre barre latérale : catégories personnelles, renommer/réordonner, icône et couleur",
            "Tout le monde — créer, modifier ou supprimer des enregistrements si votre profil le permet sur cet objet",
            "Tout le monde — cloner la mise en page actuelle en vue dynamique pour l'affiner avec l'IA",
            "Admins de l'espace — ajouter une vue standard pour un autre objet (+ dans la barre latérale)",
            "Admins de l'espace — retirer une vue standard pour tout l'espace",
            "Admins de l'espace — définir les colonnes et filtres partagés par défaut dont partent les membres",
            "Invités (sans siège attribué) — lecture seule, objets standard uniquement, limité à 25 enregistrements",
          ],
          tip: "Les préférences personnelles ne changent jamais ce que voient les collègues. Seuls les défauts admin sont partagés.",
        },
      ],
      relatedLinks: [{ label: "Notes d'enregistrement", href: "#operations-notes" }],
    },
    {
      id: "views-standard-admin",
      title: "Admin : catégories, mise en page et objets",
      keywords: [
        "admin",
        "catégorie",
        "colonnes",
        "filtres",
        "icône",
        "couleur",
        "barre latérale",
      ],
      paragraphs: [
        "Les admins de l'espace créent et renomment les catégories de la barre latérale, définissent l'icône et la couleur de chaque objet, ainsi que les colonnes et filtres partagés par défaut.",
        "Utilisez + pour ajouter une vue standard pour un autre objet. Choisissez liste ou kanban ; pour le kanban, choisissez un champ liste de sélection (beaucoup de valeurs implique un défilement horizontal).",
        "Les membres peuvent enregistrer des préférences personnelles de colonnes et filtres sans modifier le défaut de l'espace.",
      ],
    },
    {
      id: "views-standard-operations",
      title: "Raccourcis Opérations et clonage",
      keywords: [
        "opérations",
        "raccourci",
        "en-tête",
        "modal",
        "cloner",
        "vue dynamique",
        "limite",
        "ouvrir",
        "fiche",
      ],
      paragraphs: [
        "Les vues standard préremplies apparaissent comme raccourcis dans l'en-tête Opérations. Jusqu'à 5 s'affichent en ligne ; les autres via le menu chevron. L'espace peut épingler au plus 15 vues standard dans Opérations.",
        "Un clic ouvre une grande fenêtre (environ 90 % de l'écran). Utilisez Ouvrir dans un nouvel onglet pour la page complète sous Vues.",
        "Sur une fiche d'enregistrement, Ouvrir utilise la même fenêtre et affiche le panneau de cet enregistrement si l'objet est épinglé dans Opérations. Sinon, la fiche est mise en avant dans le fil.",
        "Cloner en vue dynamique crée une vue Live IA à partir de la mise en page standard pour l'affiner avec le chat Modifier.",
      ],
      listItems: [
        "Maximum 15 raccourcis Opérations par espace",
        "Les 5 premiers raccourcis sont en ligne ; le reste dans le menu chevron",
        "Les opportunités (Deals) sont en liste + kanban (étape) ; les autres vues préremplies sont des listes",
        "Panneau : Notes | Pièces jointes sous le nom (icône + libellé, même hauteur qu'Enrichir) ; Mail et Fermer restent en haut à droite",
      ],
    },
    {
      id: "views-standard-registry-enrich",
      title: "Enrichir une société depuis les vues standard",
      keywords: [
        "enrichir",
        "enrichissement",
        "registre",
        "siren",
        "sociétés",
        "vues standard",
        "barre latérale",
        "écraser",
        "registre français",
      ],
      paragraphs: [
        "Lorsqu'un admin active le registre français dans Configuration → Intégrations, les membres qui peuvent mettre à jour les Sociétés voient Enrichir dans le panneau latéral de la fiche société en vues standard.",
        "Cliquez sur Enrichir pour chercher dans le registre par le nom de la société, choisir une correspondance, confirmer que les champs liés au registre seront écrasés, puis enregistrer. Les champs IA de la fiche sont recalculés après l'enrichissement.",
      ],
      listItems: [
        "Le bouton n'apparaît que si le registre est activé et que vous pouvez mettre à jour les Sociétés",
        "La recherche utilise le nom de la société sur la fiche (SIREN non requis au préalable)",
        "La confirmation écrase les champs registre déjà renseignés (nom, adresse, SIREN, forme juridique et autres champs mappés)",
        "L'enrichissement via le chat Opérations conserve les diffs en attente pour les conflits manuels — Enrichir en vues standard est un écrasement explicite après confirmation",
      ],
      relatedLinks: [
        { label: "Configuration registre français", href: "#integrations-registry" },
        { label: "Enrichissement registre dans Opérations", href: "#operations-registry-enrichment" },
      ],
    },
    {
      id: "views-dashboards-overview",
      title: "Que sont les tableaux de bord ?",
      keywords: [
        "dashboard",
        "dashboards",
        "tableau de bord",
        "tableaux de bord",
        "page layout",
        "mise en page",
        "grille",
        "widget",
        "reporting",
        "graphique",
        "vues",
        "builder",
      ],
      paragraphs: [
        "Les tableaux de bord sont des mises en page en grille éditables sur vos objets CRM. Ouvrez Vues → Tableaux de bord pour les parcourir et en créer.",
      ],
      guideBlocks: [
        {
          title: "À quoi sert cette page",
          paragraphs: [
            "Utilisez les tableaux de bord quand votre équipe a besoin d'une surface de reporting récurrente — revues pipeline, synthèses d'activité, snapshots direction — alignée sur le schéma sans régénérer du HTML chaque semaine.",
            "Vous concevez la mise en page une fois dans un builder visuel. L'équipe rouvre les mêmes onglets, widgets et réglages de graphiques depuis Vues → Tableaux de bord.",
          ],
        },
        {
          title: "Où les ouvrir",
          paragraphs: [
            "Dans la navigation principale, ouvrez Vues, puis choisissez Tableaux de bord. Cette entrée se trouve à côté des Vues standard et des Vues dynamiques dans le menu Vues.",
          ],
          listItems: [
            "Vues → Tableaux de bord — créer et ouvrir des enregistrements (builder en grille)",
            "Vues → Vues standard — listes et kanbans partagés sur les objets CRM",
            "Vues → Vues dynamiques — mini-applications HTML générées par l'IA depuis Opérations",
          ],
          tip: "Les tableaux de bord ont leur propre entrée sous Vues. Vous ne les créez pas depuis la liste des Vues standard.",
        },
        {
          title: "Créer et modifier un tableau de bord",
          paragraphs: [
            "Depuis la liste Tableaux de bord, créez un enregistrement, puis ouvrez Modifier pour entrer dans le builder. Disposez les widgets sur une grille à 12 colonnes, ajoutez des onglets si besoin, et Enregistrez pour que tous ceux qui ont l'accès voient la même mise en page.",
          ],
          listItems: [
            "Créez un enregistrement depuis la liste",
            "Ouvrez Modifier pour entrer dans le builder",
            "Ajoutez onglets et widgets, puis Enregistrez",
            "Fermer sans enregistrer abandonne les changements non sauvegardés",
          ],
          image: {
            src: HELP_DASHBOARDS_BUILDER_GRID_IMAGE,
            alt: "Builder de tableau de bord en édition avec graphique en ligne, vue Contacts intégrée et widget iframe sur une grille à 12 colonnes",
          },
        },
        {
          title: "Graphiques sur données CRM live",
          paragraphs: [
            "Les widgets graphiques lisent les enregistrements actuels depuis un objet source que vous choisissez. Configurez type, axes, agrégats et filtres dans Paramètres du graphique — les chiffres se rafraîchissent à l'ouverture du tableau de bord.",
          ],
          listItems: [
            "Graphiques barres, ligne et jauge",
            "Objet source depuis le schéma de l'espace (objets personnalisés inclus)",
            "Filtres optionnels et fenêtres de dates relatives",
          ],
          image: {
            src: HELP_DASHBOARDS_CHART_SETTINGS_IMAGE,
            alt: "Panneau Paramètres du graphique pour un graphique en barres sur Contacts avec source, filtre et axe X",
          },
        },
        {
          title: "Tableaux de bord vs Vues dynamiques",
          paragraphs: [
            "Choisissez la surface selon la façon dont la mise en page doit être créée.",
          ],
          listItems: [
            "Tableaux de bord — vous placez les widgets sur une grille ; idéal pour un reporting partagé et persistant",
            "Vues dynamiques — Pilot génère du HTML depuis Opérations (langage naturel) ; idéal pour des mises en page ponctuelles ou exploratoires",
            "Les deux respectent le schéma et les profils de permissions de l'espace",
          ],
        },
      ],
      relatedLinks: [
        { label: "Builder de tableau de bord", href: "#views-dashboards-builder" },
        { label: "Widgets", href: "#views-dashboards-widgets" },
        { label: "Filtres des graphiques", href: "#views-dashboards-filters" },
        { label: "Que sont les vues dynamiques ?", href: "#views-overview" },
        { label: "Que sont les vues standard ?", href: "#views-standard-overview" },
      ],
    },
    {
      id: "views-dashboards-builder",
      title: "Builder de tableau de bord",
      keywords: [
        "builder",
        "éditeur",
        "modifier tableau de bord",
        "onglet",
        "onglets",
        "grille",
        "mise en page",
        "enregistrer",
        "ajouter widget",
      ],
      paragraphs: [
        "Ouvrez un enregistrement tableau de bord et utilisez Modifier pour entrer dans le builder. Disposez les widgets sur une grille à 12 colonnes ; redimensionnez et déplacez-les selon besoin.",
      ],
      guideBlocks: [
        {
          title: "Mode édition",
          paragraphs: [
            "En édition vous voyez les onglets, Ajouter un widget, et Annuler / Enregistrer. Les widgets affichent poignées de déplacement et suppression sur la grille.",
            "Ajoutez des onglets pour séparer le reporting (par ex. Pipeline et Activité). Chaque onglet a son propre jeu de widgets. Enregistrer écrit la mise en page pour tous ceux qui peuvent ouvrir ce tableau de bord.",
          ],
          listItems: [
            "Jusqu'à 20 onglets par tableau de bord",
            "Jusqu'à 50 widgets par onglet",
            "Titrez le tableau de bord depuis l'en-tête du builder avant d'enregistrer",
            "Fermer sans enregistrer abandonne les changements de mise en page non sauvegardés",
          ],
          image: {
            src: HELP_DASHBOARDS_BUILDER_GRID_IMAGE,
            alt: "Builder de tableau de bord en édition avec graphique, vue intégrée et widget iframe sur la grille",
          },
          tip: "Mélangez graphique, vue et iframe sur un même onglet quand une revue a besoin de chiffres et de contexte.",
        },
        {
          title: "Enregistrer et partager",
          paragraphs: [
            "Enregistrer persiste la mise en page sur l'enregistrement. Quiconque peut ouvrir ce tableau de bord voit les mêmes onglets et widgets à la prochaine ouverture.",
          ],
          listItems: [
            "Les modifications ne sont pas visibles pour les autres tant que vous n'avez pas enregistré",
            "Annuler quitte le mode édition sans écrire les changements de mise en page",
            "Rouvrez Modifier à tout moment pour ajuster le placement ou ajouter des widgets",
          ],
        },
      ],
      relatedLinks: [
        { label: "Widgets", href: "#views-dashboards-widgets" },
        { label: "Filtres", href: "#views-dashboards-filters" },
        { label: "Vue d'ensemble des tableaux de bord", href: "#views-dashboards-overview" },
      ],
    },
    {
      id: "views-dashboards-widgets",
      title: "Widgets de tableau de bord",
      keywords: [
        "widget",
        "graphique",
        "chart",
        "barres",
        "ligne",
        "jauge",
        "iframe",
        "texte riche",
        "intégrer vue",
      ],
      paragraphs: [
        "Ajoutez un widget depuis la barre d'outils du builder. Choisissez un type, puis configurez-le dans le panneau latéral.",
      ],
      guideBlocks: [
        {
          title: "Types de widgets",
          paragraphs: [
            "Quatre types couvrent la plupart des besoins de reporting. Ajoutez-en autant que nécessaire par onglet (dans la limite par onglet).",
          ],
          listItems: [
            "Graphique — barres, ligne ou jauge depuis un objet CRM (schéma source)",
            "Vue — intégrer une vue standard par identifiant de vue",
            "iFrame — afficher une URL http(s) externe",
            "Texte riche — notes, titres ou contexte à côté des graphiques",
          ],
        },
        {
          title: "Paramètres du graphique",
          paragraphs: [
            "Sélectionnez un widget graphique pour ouvrir Paramètres du graphique : titre, type, objet source, filtre, et champ d'axe X, granularité et tri.",
            "Les données se rafraîchissent à partir des enregistrements actuels à l'ouverture — les graphiques ne sont pas des exports statiques.",
          ],
          image: {
            src: HELP_DASHBOARDS_CHART_SETTINGS_IMAGE,
            alt: "Panneau Paramètres du graphique pour un graphique en barres avec source Contacts et date de création sur l'axe X",
          },
          tip: "Utilisez Masquer les zéros quand des dates vides encombrent l'axe.",
        },
      ],
      relatedLinks: [
        { label: "Filtres", href: "#views-dashboards-filters" },
        { label: "Vue d'ensemble des tableaux de bord", href: "#views-dashboards-overview" },
        { label: "Builder de tableau de bord", href: "#views-dashboards-builder" },
      ],
    },
    {
      id: "views-dashboards-filters",
      title: "Filtres des graphiques de tableau de bord",
      keywords: [
        "filtre",
        "filtres",
        "filtre graphique",
        "condition",
        "date relative",
        "et",
        "ou",
      ],
      paragraphs: [
        "Les widgets graphiques supportent un groupe de filtres pour n'inclure que les enregistrements correspondants.",
      ],
      guideBlocks: [
        {
          title: "Modifier le filtre depuis les paramètres",
          paragraphs: [
            "Ouvrez Modifier le filtre dans le panneau des paramètres du graphique sans quitter le builder. Combinez les règles avec ET ou OU.",
            "Les opérateurs couvrent le texte, vide/non vide, les comparaisons et les dates relatives (7 derniers jours, ce mois, ce trimestre, etc.).",
          ],
          listItems: [
            "Les filtres s'appliquent uniquement à l'objet source de ce graphique",
            "Les catégories vides peuvent être omises du graphique si configuré",
            "Modifiez les filtres et enregistrez le tableau de bord pour que l'équipe voie les mêmes métriques",
          ],
          tip: "Enregistrez après avoir changé les filtres — les modifications non sauvegardées restent locales à votre session d'édition.",
        },
      ],
      relatedLinks: [
        { label: "Widgets", href: "#views-dashboards-widgets" },
        { label: "Builder de tableau de bord", href: "#views-dashboards-builder" },
      ],
    },
    {
      id: "views-overview",
      title: "Que sont les vues dynamiques ?",
      keywords: [
        "live view",
        "live views",
        "vues dynamiques",
        "views",
        "vues",
        "mini-app",
        "mini-application",
        "dashboard",
        "tableau de bord",
        "report",
        "rapport",
      ],
      paragraphs: [
        "Les vues dynamiques sont des mini-applications HTML générées par l'IA à partir de vos données CRM. Chaque vue est enregistrée dans votre espace de travail et listée dans Vues dans la navigation principale.",
        "Lorsque Pilot crée une vue, un lien apparaît dans votre fil Opérations. Ouvrez-la à tout moment depuis Vues ou via ce lien.",
      ],
    },
    {
      id: "views-how-it-works",
      title: "Comment les vues dynamiques sont construites",
      keywords: [
        "pipeline",
        "seed",
        "runtime",
        "html",
        "generation",
        "génération",
        "architecture",
      ],
      paragraphs: [
        "En coulisses, la création d'une vue en direct suit un pipeline cohérent :",
      ],
      listItems: [
        "Pilot détermine quels objets (Contacts, Deals, types personnalisés) s'appliquent à partir de votre prompt",
        "Le serveur charge les enregistrements correspondants et des jeux de données pré-agrégés (comptages, sommes, répartition par étape) comme seed d'exécution",
        "Un modèle dédié génère du HTML autonome qui se lie à OSTRATA.renderDataset et aux autres API d'exécution",
        "La vue est stockée avec son prompt d'origine, le contexte de schéma et la version HTML",
        "Lorsque vous ouvrez la vue, des données seed fraîches sont injectées au chargement pour que les chiffres restent à jour",
      ],
    },
    {
      id: "views-create",
      title: "Créer des vues",
      keywords: ["create", "créer", "/view", "/report", "create_live_view", "new view", "nouvelle vue"],
      paragraphs: [
        "Créez des vues dans Opérations en décrivant ce que vous voulez en langage naturel.",
      ],
      listItems: [
        "Crée un kanban de mes affaires par étape",
        "Tableau de bord des affaires clôturant ce trimestre",
        "Contacts créés ce mois-ci sous forme de tableau",
        "Kanban des affaires en negotiation",
      ],
      relatedLinks: [{ label: "Exemples", href: "#views-examples" }],
    },
    {
      id: "views-open",
      title: "Ouvrir et partager",
      keywords: ["open", "ouvrir", "url", "list", "liste", "share", "partager", "link", "lien"],
      paragraphs: [
        "Tous les membres de l'espace de travail ayant accès aux objets sous-jacents peuvent ouvrir une vue depuis Vues ou via un lien de fil.",
        "Les vues sont accessibles à /dashboard/views/[id]. Les non-propriétaires peuvent consulter mais pas modifier.",
      ],
    },
    {
      id: "views-modify",
      title: "Affiner une vue",
      keywords: [
        "modify",
        "modifier",
        "refine",
        "affiner",
        "change",
        "changer",
        "layout",
        "disposition",
        "element picker",
        "sélecteur d'élément",
        "chat dock",
        "panneau de chat",
      ],
      paragraphs: [
        "Ouvrez une vue dont vous êtes propriétaire et utilisez le panneau de chat Modifier pour décrire les changements — disposition, couleurs, filtres, type de graphique, ordre des colonnes.",
        "Utilisez le sélecteur d'élément pour cibler une partie de la vue et demander une modification précise. Pilot régénère le HTML en conservant le contexte du prompt d'origine.",
        "Seul le propriétaire de la vue peut modifier. Les autres voient une version en lecture seule.",
      ],
      listItems: [
        "Élargir les colonnes du kanban",
        "Ajouter un graphique en barres du chiffre d'affaires par étape",
        "Filtrer les affaires supérieures à 50 000 $",
        "Utiliser un thème plus sombre pour le tableau de bord",
      ],
    },
    {
      id: "views-types",
      title: "Types de vues et disposition",
      keywords: [
        "table",
        "tableau",
        "kanban",
        "chart",
        "graphique",
        "dashboard",
        "tableau de bord",
        "case queue",
        "file d'attente",
        "layout",
        "disposition",
      ],
      paragraphs: [
        "Pilot choisit la disposition selon votre formulation : tableaux pour les listes, kanban pour les colonnes d'étape, tableaux de bord pour les synthèses multi-widgets, graphiques lorsque vous demandez des vues bar/line/pie.",
        "Mentionnez l'objet, le champ de regroupement (ex. stage) et les filtres souhaités dans votre prompt pour de meilleurs résultats.",
      ],
    },
    {
      id: "views-permissions",
      title: "Permissions et données",
      keywords: [
        "permission",
        "permissions",
        "access",
        "accès",
        "empty",
        "vide",
        "filter",
        "filtre",
        "profile",
        "profil",
      ],
      paragraphs: [
        "Les vues dynamiques respectent votre profil de permissions — vous ne voyez que les objets et champs que vous pouvez lire dans Opérations.",
        "Si l'espace de travail n'a pas d'enregistrements correspondants, la vue peut apparaître vide. Les filtres de date (ex. « créés ce mois-ci ») sont appliqués lors de la construction des données seed.",
      ],
    },
    {
      id: "views-examples",
      title: "Exemples de vues dynamiques",
      keywords: ["examples", "exemples", "prompt", "sample", "copier"],
      paragraphs: ["Copiez ou adaptez ces prompts dans Opérations :"],
      listItems: [
        "Crée un kanban de mes affaires par étape",
        "Contacts créés ce mois-ci sous forme de tableau",
        "Kanban des affaires en negotiation",
        "Tableau de bord : chiffre d'affaires par étape avec graphique en barres",
        "File d'attente des tickets de support ouverts triés par priorité",
        "Tableau des contacts chez Acme avec e-mail et téléphone",
        "Graphique : nombre d'affaires par propriétaire ce trimestre",
        "Modifier : élargir les colonnes du kanban",
        "Modifier : ajouter un filtre pour les affaires supérieures à 50 k$",
        "Modifier : passer le graphique en barres horizontales",
        "Régénérer la vue avec le même prompt mais inclure la date de clôture",
      ],
    },
  ];
}
