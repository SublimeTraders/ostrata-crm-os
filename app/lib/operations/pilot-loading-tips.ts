import type { AppLocale } from "@/i18n/config";

const EN_TIPS = [
  "Did you know you can create reports with a simple prompt in Ostrata?",
  'Try “Create a kanban of my deals by stage” to spin up a kanban from your data.',
  "Use `/create` to add a record with field values in one message.",
  "`/list contacts` is a fast way to pull up records without typing a full sentence.",
  "Ask `/guide how do permissions work?` for platform help without changing CRM data.",
  "Share a thread with teammates so everyone can read and reply in Operations.",
  "Pin important threads in the sidebar so they stay at the top.",
  "Draft emails from a contact card — Pilot can use your connected Gmail for tone.",
  "Index Google Drive in Setup so Pilot can search your workspace files.",
  "Enrich French companies from SIREN — dirigeants and registry data in one step.",
  "Web forms let you capture leads on external sites straight into your CRM.",
  "Connect Claude or Cursor to your CRM with a personal MCP key in Settings.",
  "Drag field order in Setup to control how records display in Operations.",
  "Import CSV or Excel from Setup when you're migrating from another tool.",
  "Attach files to records in the expanded card view (up to 10 MB each).",
  "Use the Telegram mini-app to chat with Pilot on the go.",
  "API keys and webhooks in Setup power custom integrations and automation.",
  "Double-click a thread title in the sidebar to rename it quickly.",
  "Type `/` in the composer to browse slash commands without memorizing them.",
  "Live Views update in place — ask Pilot to refine a dashboard without leaving the page.",
  'Search in plain language: "Find contacts created this month" works as well as slash commands.',
  "Press Shift+Enter in the composer to add a new line without sending.",
  "Press Enter while Pilot is responding to stop the current reply.",
  "Open a record from chat and edit fields inline in the expanded card.",
  "Lookup fields link records across objects — e.g. contacts on a company.",
  "Create related records from a parent card without leaving the thread.",
  "Schedule weekly or monthly CSV exports in Setup for hands-off reporting.",
  "Permission profiles in Setup control which objects and fields each member sees.",
  "Workspace logs show user activity and MCP tool calls for auditing.",
  "Invite teammates by email from Setup — they receive an onboarding link automatically.",
  "Submit feedback from Operations if something looks wrong — include a screenshot.",
  "Connect Google Calendar in Setup so Pilot can create meetings from chat.",
  "Use Live Views modify chat to tweak layout, filters, and charts on an existing view.",
  "Click an element in a Live View to target it when asking Pilot for changes.",
  "Ask Pilot to open a Live View from Operations in natural language.",
  "Define custom objects in Setup — deals, projects, tickets, or anything your team tracks.",
  "Address fields store street, region, postal code, and country as structured data.",
  "Required fields stay visible in Operations, Live Views, and Telegram.",
  "Run `/create contact name: Sarah Chen email: sarah@acme.com` to set fields in one go.",
  "Personal and shared thread sections keep your private work separate from team threads.",
  "The Help tab in Setup links to guides for Operations, views, and integrations.",
  "REST API keys use the same permission profiles as workspace members.",
  "n8n and other tools can call inbound webhooks configured in Setup.",
  "Change your interface language in personal settings — menus and Pilot follow your choice.",
  "Workspace data is hosted in the EU — your records stay in European infrastructure.",
] as const;

const FR_TIPS = [
  "Saviez-vous que vous pouvez créer des rapports avec une simple consigne dans Ostrata ?",
  "Essayez « Crée un kanban de mes affaires par étape » pour créer un kanban à partir de vos données.",
  "Utilisez `/create` pour ajouter un enregistrement avec des champs en un seul message.",
  "`/list contacts` permet d'afficher des enregistrements sans rédiger une phrase complète.",
  "Demandez `/guide comment fonctionnent les permissions ?` pour de l'aide plateforme sans toucher aux données.",
  "Partagez un fil avec vos collègues pour que chacun puisse lire et répondre dans Opérations.",
  "Épinglez les fils importants dans la barre latérale pour les garder en haut.",
  "Rédigez des e-mails depuis une fiche contact — Pilot peut s'appuyer sur votre Gmail connecté.",
  "Indexez Google Drive dans Configuration pour que Pilot puisse chercher dans vos fichiers.",
  "Enrichissez les sociétés françaises par SIREN — dirigeants et données registre en une étape.",
  "Les formulaires web capturent des pistes sur des sites externes directement dans votre CRM.",
  "Connectez Claude ou Cursor à votre CRM avec une clé MCP personnelle dans les réglages.",
  "Faites glisser l'ordre des champs dans Configuration pour l'affichage des fiches dans Opérations.",
  "Importez des CSV ou Excel depuis Configuration lors d'une migration depuis un autre outil.",
  "Joignez des fichiers aux enregistrements dans la fiche détaillée (jusqu'à 10 Mo chacun).",
  "Utilisez la mini-app Telegram pour discuter avec Pilot en mobilité.",
  "Les clés API et webhooks dans Configuration alimentent vos intégrations et automatisations.",
  "Double-cliquez le titre d'un fil dans la barre latérale pour le renommer rapidement.",
  "Tapez `/` dans le compositeur pour parcourir les commandes slash sans les mémoriser.",
  "Les vues live se mettent à jour sur place — demandez à Pilot d'affiner un tableau de bord sans quitter la page.",
  "Cherchez en langage naturel : « Trouver les contacts créés ce mois-ci » fonctionne aussi bien que les commandes slash.",
  "Appuyez sur Maj+Entrée dans le compositeur pour passer à la ligne sans envoyer.",
  "Appuyez sur Entrée pendant que Pilot répond pour arrêter la réponse en cours.",
  "Ouvrez un enregistrement depuis le chat et modifiez les champs dans la fiche détaillée.",
  "Les champs de liaison relient des enregistrements entre objets — par ex. des contacts sur une société.",
  "Créez des enregistrements liés depuis une fiche parent sans quitter le fil.",
  "Planifiez des exports CSV hebdomadaires ou mensuels dans Configuration pour des rapports automatiques.",
  "Les profils de permissions dans Configuration définissent les objets et champs visibles par membre.",
  "Les journaux d'espace affichent l'activité utilisateur et les appels d'outils MCP pour l'audit.",
  "Invitez des collègues par e-mail depuis Configuration — ils reçoivent un lien d'intégration automatiquement.",
  "Envoyez un retour depuis Opérations si quelque chose semble incorrect — joignez une capture d'écran.",
  "Connectez Google Calendar dans Configuration pour que Pilot puisse créer des réunions depuis le chat.",
  "Utilisez le chat Modifier des vues live pour ajuster mise en page, filtres et graphiques d'une vue existante.",
  "Cliquez un élément dans une vue live pour le cibler quand vous demandez des modifications à Pilot.",
  "Demandez à Pilot d'ouvrir une vue live depuis Opérations en langage naturel.",
  "Définissez des objets personnalisés dans Configuration — affaires, projets, tickets, ou tout ce que votre équipe suit.",
  "Les champs adresse stockent rue, région, code postal et pays sous forme structurée.",
  "Les champs obligatoires restent visibles dans Opérations, les vues live et Telegram.",
  "Lancez `/create contact prénom: Sarah nom: Chen courriel: sarah@acme.com` pour renseigner les champs d'un coup.",
  "Les sections fils personnels et partagés séparent votre travail privé des fils d'équipe.",
  "L'onglet Aide dans Configuration renvoie vers les guides Opérations, vues et intégrations.",
  "Les clés API REST utilisent les mêmes profils de permissions que les membres de l'espace.",
  "n8n et d'autres outils peuvent appeler les webhooks entrants configurés dans Configuration.",
  "Changez la langue d'interface dans les réglages personnels — menus et Pilot suivent votre choix.",
  "Les données d'espace sont hébergées dans l'UE — vos enregistrements restent sur une infrastructure européenne.",
] as const;

if (EN_TIPS.length !== FR_TIPS.length) {
  throw new Error("pilot-loading-tips: EN and FR tip counts must match");
}

export function getPilotLoadingTips(locale: AppLocale): readonly string[] {
  return locale === "fr" ? FR_TIPS : EN_TIPS;
}

export function pickRandomPilotLoadingTip(
  locale: AppLocale,
  excludeIndex?: number,
): { tip: string; index: number } {
  const tips = getPilotLoadingTips(locale);
  if (tips.length === 0) {
    return { tip: "", index: 0 };
  }
  if (tips.length === 1) {
    return { tip: tips[0]!, index: 0 };
  }

  let index = Math.floor(Math.random() * tips.length);
  if (excludeIndex !== undefined && tips.length > 1) {
    let attempts = 0;
    while (index === excludeIndex && attempts < 8) {
      index = Math.floor(Math.random() * tips.length);
      attempts += 1;
    }
    if (index === excludeIndex) {
      index = (excludeIndex + 1) % tips.length;
    }
  }

  return { tip: tips[index]!, index };
}
