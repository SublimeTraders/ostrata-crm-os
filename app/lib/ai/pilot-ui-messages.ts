import type { AppLocale } from "@/i18n/config";
import { helpDocumentationLinkMarkdown } from "@/lib/help/constants";
import { isRegistryError } from "@/lib/integrations/registry/errors";
import type { EnrichmentDiffResult } from "@/lib/integrations/registry/types";
import { buildPilotRecordOperationsPath } from "@/lib/operations/pilot-record-url";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import type { SchemaFieldDefinition } from "@/lib/workspace/schema-definition";
import {
  formatObjectPlural,
  formatObjectSingular,
} from "@/lib/operations/format-object-label";
import { getLocalizedSchemaFieldName } from "@/lib/workspace/schema-label-locale";

export function formatCreateSuccessMessage(
  locale: AppLocale,
  schemaName: string,
  recordName: string,
): string {
  const singular = formatObjectSingular(schemaName, locale);
  if (locale === "fr") {
    return `Création d’un **${singular}** (**${recordName}**) lancée. Vérifiez les champs ci-dessous — **Enregistrer** pour conserver ou **Annuler** pour abandonner.`;
  }
  return `Started a **${singular}** (**${recordName}**). Review the fields below — **Save** to keep it or **Cancel** to discard.`;
}

export function formatUpdateSuccessMessage(
  locale: AppLocale,
  schemaName: string,
  recordName: string,
  changedFieldLabels: string[],
  changedValues: Record<string, string>,
  fields: CustomObjectSchemaListItem["fields"],
  options?: { schemaId?: string; recordId?: string },
): string {
  const parts = changedFieldLabels.map((label) => {
    const field = fields.find((item) => item.name === label);
    const raw = field ? changedValues[field.apiName] : undefined;
    const display =
      field && field.type === "lookup"
        ? changedValues[`${field.apiName}__display`] ?? raw
        : raw;
    return display ? `**${label}** → **${display}**` : `**${label}**`;
  });
  const summary =
    parts.length > 0
      ? parts.join(", ")
      : locale === "fr"
        ? "les champs demandés"
        : "the requested fields";
  const singular = formatObjectSingular(schemaName, locale);
  const base =
    locale === "fr"
      ? `**${recordName}** mis à jour sur **${singular}** (${summary}).`
      : `Updated **${recordName}** on **${singular}** (${summary}).`;

  if (options?.schemaId && options?.recordId) {
    const path = buildPilotRecordOperationsPath(locale, options.schemaId, options.recordId);
    if (locale === "fr") {
      return `${base}\n\n[Ouvrir ${recordName}](${path}) — la liste affichée peut être obsolète ; ouvrez l'enregistrement pour voir la mise à jour.`;
    }
    return `${base}\n\n[Open ${recordName}](${path}) — the list on the left may be stale; open the record to see your update.`;
  }

  return base;
}

export function formatCreateDraftIntro(
  locale: AppLocale,
  singular: string,
  hasMissingRequired: boolean,
): string {
  if (locale === "fr") {
    return hasMissingRequired
      ? `Création d’un **${singular}** avec les détails ci-dessous. Renseignez les champs obligatoires puis enregistrez.`
      : `**${singular}** créé. Vous pouvez modifier les champs ci-dessous.`;
  }
  return hasMissingRequired
    ? `Started a **${singular}** with the details below. Fill in the required fields and save when ready.`
    : `Created a **${singular}**. You can edit fields below.`;
}

export function formatCreateCrudIntro(
  locale: AppLocale,
  singular: string,
  isDraft: boolean,
): string {
  if (locale === "fr") {
    return isDraft
      ? `Création d’un **${singular}** avec les détails ci-dessous. Vérifiez les champs, puis cliquez sur **Confirmer**.`
      : `**${singular}** créé. Vérifiez les champs ci-dessous, puis cliquez sur **Confirmer**.`;
  }
  return isDraft
    ? `Started a **${singular}** with the details below. Review the fields, then click **Confirm**.`
    : `Created a **${singular}**. Review the fields below, then click **Confirm**.`;
}

export function formatCalendarConfirmNote(locale: AppLocale): string {
  return locale === "fr"
    ? "Confirmez l’enregistrement pour créer la réunion Google Calendar."
    : "Confirm the record to create the Google Calendar meeting.";
}

export function formatRecordConfirmedMessage(
  locale: AppLocale,
  singular: string,
  recordName: string,
): string {
  if (locale === "fr") {
    return `**${singular}** créé. Vous pouvez modifier **${recordName}** ci-dessous ; cliquez sur **Enregistrer** après vos changements.`;
  }
  return `**${singular} created.** You can edit **${recordName}** below; use **Save changes** after edits.`;
}

export function formatAiFieldsReadyMessage(
  locale: AppLocale,
  schemaName: string,
  recordName: string,
  fieldApiNames: string[],
): string {
  const singular = formatObjectSingular(schemaName, locale);
  if (locale === "fr") {
    if (fieldApiNames.length <= 1) {
      return `Champ IA mis à jour pour **${singular}** **${recordName}**.`;
    }
    return `Champs IA mis à jour pour **${singular}** **${recordName}**.`;
  }
  if (fieldApiNames.length <= 1) {
    return `AI field updated for **${singular}** **${recordName}**.`;
  }
  return `AI fields updated for **${singular}** **${recordName}**.`;
}

export function formatRecordCreatedFallback(
  locale: AppLocale,
  recordName: string,
): string {
  if (locale === "fr") {
    return `**${recordName}** créé. Vérifiez les champs ci-dessous.`;
  }
  return `Created **${recordName}**. Review the fields below.`;
}

function formatCapturedValues(
  locale: AppLocale,
  schema: CustomObjectSchemaListItem,
  values: Record<string, string>,
): string {
  const lines = schema.fields
    .map((field) => {
      const value = values[field.apiName];
      if (!value?.trim()) return null;
      const label = getLocalizedSchemaFieldName(
        locale,
        schema.apiName,
        field.apiName,
        field.name,
      );
      return `• **${label}**: ${value.trim()}`;
    })
    .filter(Boolean);

  return lines.length ? lines.join("\n") : "";
}

export function formatMissingRequiredPrompt(
  locale: AppLocale,
  schema: CustomObjectSchemaListItem,
  values: Record<string, string>,
  missing: SchemaFieldDefinition[],
): string {
  const captured = formatCapturedValues(locale, schema, values);
  const missingLabels = missing
    .map((f) => {
      const label = getLocalizedSchemaFieldName(
        locale,
        schema.apiName,
        f.apiName,
        f.name,
      );
      return `**${label}**`;
    })
    .join(", ");
  const example = missing[0];
  const exampleLabel = example
    ? getLocalizedSchemaFieldName(
        locale,
        schema.apiName,
        example.apiName,
        example.name,
      )
    : "";
  const exampleHint =
    example && locale === "fr"
      ? `Par exemple : \`${example.apiName}: …\` ou répondez « ${exampleLabel} est … ».`
      : example
        ? `For example: \`${example.apiName}: …\` or reply "${exampleLabel} is …".`
        : "";

  const parts = [
    captured
      ? locale === "fr"
        ? `Déjà saisi :\n${captured}`
        : `Captured so far:\n${captured}`
      : null,
    locale === "fr" ? `Encore requis : ${missingLabels}.` : `Still required: ${missingLabels}.`,
    exampleHint,
  ].filter(Boolean);

  return parts.join("\n\n");
}

type CrudOperation = "create" | "update" | "delete";

export function pilotCrudPermissionDenied(
  locale: AppLocale,
  operation: CrudOperation,
): string {
  if (locale === "fr") {
    if (operation === "delete") {
      return "Vous n'avez pas la permission de supprimer des enregistrements pour cet objet. Contactez l'administrateur de l'espace.";
    }
    if (operation === "update") {
      return "Vous n'avez pas la permission de modifier des enregistrements pour cet objet. Contactez l'administrateur de l'espace.";
    }
    return "Vous n'avez pas la permission de créer des enregistrements pour cet objet. Contactez l'administrateur de l'espace.";
  }
  if (operation === "delete") {
    return "You do not have permission to delete records for this object. Contact your workspace admin for access.";
  }
  if (operation === "update") {
    return "You do not have permission to update records for this object. Contact your workspace admin for access.";
  }
  return "You do not have permission to create records for this object. Contact your workspace admin for access.";
}

export function pilotPermissionDeniedView(locale: AppLocale): string {
  return locale === "fr"
    ? "Vous n'avez pas la permission de consulter les enregistrements pour cet objet."
    : "You do not have permission to view records for this object.";
}

export function pilotPermissionDeniedCreate(locale: AppLocale): string {
  return locale === "fr"
    ? "Vous n'avez pas la permission de créer des enregistrements pour cet objet."
    : "You do not have permission to create records for this object.";
}

export function pilotPermissionDeniedUpdate(locale: AppLocale): string {
  return locale === "fr"
    ? "Vous n'avez pas la permission de modifier des enregistrements pour cet objet."
    : "You do not have permission to update records for this object.";
}

export function pilotPermissionDeniedDelete(locale: AppLocale): string {
  return locale === "fr"
    ? "Vous n'avez pas la permission de supprimer des enregistrements pour cet objet."
    : "You do not have permission to delete records for this object.";
}

export function pilotObjectAccessDenied(locale: AppLocale): string {
  return locale === "fr"
    ? "Vous n'avez pas la permission d'accéder à cet objet. Contactez l'administrateur de l'espace pour plus d'informations."
    : "You do not have permission to access that object. Contact your workspace admin for more information.";
}

export function pilotSchemaWhichObject(
  examples: string,
  locale: AppLocale,
  hasObjects: boolean,
): string {
  if (!hasObjects) {
    return locale === "fr"
      ? "Aucun objet n'est défini dans cet espace. Demandez à un admin de configurer les objets dans Configuration."
      : "No objects are defined in this workspace yet. Ask an admin to set up objects in Setup.";
  }
  return locale === "fr"
    ? `Quel type d'objet ? Disponibles : ${examples}.`
    : `Which object type? Available: ${examples}.`;
}

export function pilotSchemaNotFound(
  hint: string,
  available: string,
  locale: AppLocale,
): string {
  if (!available) {
    return locale === "fr"
      ? `Aucun objet ne correspond à « ${hint} ».`
      : `I couldn't find an object matching "${hint}".`;
  }
  return locale === "fr"
    ? `Aucun objet ne correspond à « ${hint} ». Disponibles : ${available}.`
    : `I couldn't find an object matching "${hint}". Available: ${available}.`;
}

export function pilotSchemaAmbiguous(names: string[], locale: AppLocale): string {
  const list = names.join(", ");
  return locale === "fr"
    ? `Plusieurs objets correspondent (${list}). Soyez plus précis.`
    : `That matches more than one object (${list}). Be more specific.`;
}

export function pilotMustSignInToCreateView(locale: AppLocale): string {
  return locale === "fr"
    ? "Vous devez être connecté pour créer une vue."
    : "You must be signed in to create a view.";
}

export function pilotCouldntCreateView(locale: AppLocale, error: string): string {
  return locale === "fr"
    ? `Impossible de créer la vue : ${error}`
    : `Couldn't create view: ${error}`;
}

export function pilotGuideNotFound(locale: AppLocale): string {
  return locale === "fr"
    ? `Je n'ai pas trouvé d'aide pour cette question. ${helpDocumentationLinkMarkdown("fr")}`
    : `I couldn't find help for that. ${helpDocumentationLinkMarkdown("en")}`;
}

export function pilotGuideFooter(locale: AppLocale): string {
  const path = locale === "fr" ? "/aide" : "/help";
  return locale === "fr" ? `— [Centre d'aide](${path})` : `— [Help center](${path})`;
}

export function pilotAiNotConfigured(locale: AppLocale): string {
  return locale === "fr"
    ? "Pilot IA n'est pas configuré sur le serveur (OPENAI_API_KEY, ANTHROPIC_API_KEY, GOOGLE_GENERATIVE_AI_API_KEY ou DASHSCOPE_API_KEY). Vous pouvez toujours utiliser les commandes slash comme `/find contacts créés ce mois-ci` ou `/create contact …`."
    : "Pilot AI is not configured on the server (set OPENAI_API_KEY, ANTHROPIC_API_KEY, GOOGLE_GENERATIVE_AI_API_KEY, or DASHSCOPE_API_KEY). You can still use slash commands like `/find contacts created this month` or `/create contact …`.";
}

export function pilotAiBudgetBlocked(locale: AppLocale): string {
  return locale === "fr"
    ? "Cet espace a atteint sa limite d'utilisation IA quotidienne (UTC). Réessayez demain ou demandez à votre chargé de compte d'augmenter la limite."
    : "This workspace has reached its daily AI usage limit for today (UTC). Try again tomorrow or ask your Account Executive to raise the limit.";
}

/**
 * Credit wallet exhausted — MEMBER copy (no top-up CTA). Shared by web chat,
 * Telegram, and non-Pilot AI surfaces so wording stays in sync.
 */
export function pilotCreditsExhaustedMember(locale: AppLocale): string {
  return locale === "fr"
    ? "Vous avez épuisé vos crédits IA. Veuillez contacter un administrateur pour recharger les crédits de votre espace de travail."
    : "You have used up your credits please contact an admin to top up your workspace credits.";
}

/**
 * Credit wallet exhausted — WORKSPACE ADMIN copy. The chat surface renders a
 * Top up button next to this based on the VIEWER's role (never persisted in
 * the message: threads are shared and roles change).
 */
export function pilotCreditsExhaustedAdmin(locale: AppLocale): string {
  return locale === "fr"
    ? "Cet espace de travail a épuisé ses crédits IA. Rechargez pour continuer à utiliser les fonctions IA."
    : "This workspace has used up its AI credits. Top up to keep using AI features.";
}

/** Telegram admin variant — no modal there; point to the web app. */
export function pilotCreditsExhaustedAdminTelegram(locale: AppLocale): string {
  return locale === "fr"
    ? `${pilotCreditsExhaustedAdmin(locale)} Ouvrez OSTRATA → Configuration → IA et agents pour recharger.`
    : `${pilotCreditsExhaustedAdmin(locale)} Open OSTRATA → Setup → AI and Agents to top up.`;
}

/** Shown in the chat after a workspace admin finishes a credit top-up. */
export function pilotCreditsToppedUp(locale: AppLocale): string {
  return locale === "fr"
    ? "Les crédits ont été rechargés. Vous pouvez continuer."
    : "Credits have been topped up. You can continue.";
}

export function pilotAiBudgetSoftWarning(
  locale: AppLocale,
  percentUsed: number,
): string {
  return locale === "fr"
    ? `\n\n_Note : cet espace a utilisé ${percentUsed} % de son budget quotidien de jetons IA._`
    : `\n\n_Note: This workspace has used ${percentUsed}% of its daily AI token budget._`;
}

export function pilotLiveViewSchemaUnresolved(
  locale: AppLocale,
  schemaNames: string[],
): string {
  const localizedExamples = schemaNames
    .slice(0, 6)
    .map((name) => `« mes ${formatObjectPlural(name, locale)} »`)
    .join(", ");
  const schemaList = schemaNames
    .slice(0, 10)
    .map((name) => `\`${formatObjectPlural(name, locale)}\``)
    .join(", ");

  if (locale === "fr") {
    const hint = localizedExamples
      ? ` Reformulez par exemple ${localizedExamples}.`
      : "";
    return schemaList
      ? `Je n'ai pas pu identifier l'objet à afficher.${hint} Objets disponibles : ${schemaList}.`
      : `Je n'ai pas pu identifier l'objet à afficher.${hint} Précisez le type d'enregistrement.`;
  }

  const hint = schemaNames
    .slice(0, 3)
    .map((name) => `"my ${name.toLowerCase()}"`)
    .join(", ");
  return schemaList
    ? `Could not determine which workspace objects to include. Try naming one explicitly, e.g. ${hint || schemaList}.`
    : "Could not determine which workspace objects to include. Name the record type explicitly.";
}

export function pilotLiveViewPromptRequired(locale: AppLocale): string {
  return locale === "fr"
    ? "Indiquez ce que la vue doit afficher (objet + type de vue)."
    : "A prompt is required to create a live view.";
}

export function pilotCouldntCreateRecord(locale: AppLocale, error: string): string {
  return locale === "fr"
    ? `Impossible de créer l'enregistrement : ${error}`
    : `Couldn't create the record: ${error}`;
}

export function pilotDraftObjectGone(locale: AppLocale): string {
  return locale === "fr"
    ? "L'objet de ce brouillon n'existe plus. Recommencez avec `/create <objet> …`."
    : "The object for this draft no longer exists. Start again with `/create <object> …`.";
}

export function pilotDraftTypeUnavailable(locale: AppLocale): string {
  return locale === "fr"
    ? "Le type d'objet de ce brouillon n'est plus disponible. Lancez un nouveau `/create`."
    : "This draft's object type is no longer available. Start a new `/create`.";
}

export function pilotEmptyMessageHint(locale: AppLocale): string {
  return locale === "fr"
    ? "Envoyez un message ou tapez **/help** pour voir les commandes."
    : "Send a message or type **/help** for commands.";
}

export function pilotUnknownSlashCommand(locale: AppLocale, command: string): string {
  return locale === "fr"
    ? `Commande inconnue \`/${command}\`. Tapez **/help** pour voir ce que Pilot prend en charge.`
    : `Unknown command \`/${command}\`. Type **/help** to see what Pilot supports.`;
}

export function pilotSlashNotWired(locale: AppLocale, commandName: string): string {
  return locale === "fr"
    ? `**/${commandName}** n'est pas encore disponible. Essayez **/create**, **/list**, **/find** ou **/guide**.`
    : `**/${commandName}** isn't wired up yet. Try **/create**, **/list**, **/find**, or **/guide**.`;
}

export function pilotPlainLanguageHint(locale: AppLocale): string {
  return locale === "fr"
    ? "Décrivez ce que vous voulez en langage courant — par ex. « trouve les contacts créés ce mois-ci » ou « crée un contact nommé Sarah Chen ». Les commandes slash comme `/help` fonctionnent toujours."
    : "Describe what you want in plain language — e.g. “find contacts created this month” or “create a contact named Sarah Chen”. Slash commands like `/help` still work.";
}

export function pilotFindNeedsFilters(locale: AppLocale): string {
  return locale === "fr"
    ? "Ajoutez des filtres pour affiner les résultats — par ex. `/find contacts created this month` ou `/find deals stage: negotiation`."
    : "Add filters to narrow results — e.g. `/find contacts created this month` or `/find deals stage: negotiation`.";
}

export function pilotNoRecordsFiltered(
  locale: AppLocale,
  schemaName: string,
  filterDescription: string,
): string {
  const filterHint = filterDescription
    ? locale === "fr"
      ? ` correspondant à ${filterDescription}`
      : ` matching ${filterDescription}`
    : "";
  if (locale === "fr") {
    return `Aucun **${schemaName}**${filterHint}. Élargissez les filtres ou utilisez \`/list ${schemaName.toLowerCase()}\` pour tout parcourir.`;
  }
  return `No **${schemaName}**${filterHint}. Try broadening the filters or use \`/list ${schemaName.toLowerCase()}\` to browse all.`;
}

/** Named person/account lookup with zero hits — ask how to proceed. */
export function pilotNamedLookupClarify(locale: AppLocale, name: string): string {
  if (locale === "fr") {
    return `Aucune fiche pour **${name}**. Précisez : autre orthographe, un objet précis (contact / société / affaire), ou créer un nouvel enregistrement ?`;
  }
  return `No record matches **${name}**. Clarify: different spelling, a specific object (contact / company / deal), or create a new record?`;
}

export function pilotNoRecordsYet(locale: AppLocale, schemaName: string): string {
  return locale === "fr"
    ? `Aucun enregistrement **${schemaName}** pour l'instant. Créez-en un avec \`/create …\` ou décrivez ce qu'il faut ajouter.`
    : `No **${schemaName}** records yet. Create one with \`/create …\` or describe what to add.`;
}

export function pilotMustSignInToCreateRecords(locale: AppLocale): string {
  return locale === "fr"
    ? "Vous devez être connecté pour créer des enregistrements."
    : "You must be signed in to create records.";
}

export function pilotMustSignInToUpdateRecords(locale: AppLocale): string {
  return locale === "fr"
    ? "Vous devez être connecté pour modifier des enregistrements."
    : "You must be signed in to update records.";
}

export function pilotMustSignInToDeleteRecords(locale: AppLocale): string {
  return locale === "fr"
    ? "Vous devez être connecté pour supprimer des enregistrements."
    : "You must be signed in to delete records.";
}

export function pilotRecordUpdateTargetMissing(locale: AppLocale): string {
  return locale === "fr"
    ? "Précisez l'enregistrement à modifier avec record_name (ou record_id)."
    : "Specify which record to update with record_name (or record_id).";
}

export function pilotRecordDeleteTargetMissing(locale: AppLocale): string {
  return locale === "fr"
    ? "Précisez l'enregistrement à supprimer avec record_name (ou record_id)."
    : "Specify which record to delete with record_name (or record_id).";
}

export function pilotRecordNotFound(
  locale: AppLocale,
  schemaName: string,
  recordName: string,
): string {
  return locale === "fr"
    ? `Je n'ai trouvé aucun enregistrement **${schemaName}** correspondant à « ${recordName} ».`
    : `I couldn't find a ${schemaName} record matching "${recordName}".`;
}

export function pilotRecordNotFoundByName(
  locale: AppLocale,
  schemaName: string,
  recordName: string,
): string {
  return locale === "fr"
    ? `Je n'ai trouvé aucun enregistrement **${schemaName}** nommé « ${recordName} ».`
    : `I couldn't find a ${schemaName} record named "${recordName}".`;
}

export function pilotMultipleRecordsMatch(
  locale: AppLocale,
  schemaName: string,
  recordName: string,
  names: string,
  suffix: string,
): string {
  return locale === "fr"
    ? `Plusieurs enregistrements **${schemaName}** correspondent à « ${recordName} » (${names}${suffix}). Soyez plus précis.`
    : `Several ${schemaName} records match "${recordName}" (${names}${suffix}). Be more specific.`;
}

export function pilotMultipleRecordsMatchByName(
  locale: AppLocale,
  schemaName: string,
  recordName: string,
): string {
  return locale === "fr"
    ? `Plusieurs enregistrements **${schemaName}** portent le nom « ${recordName} ». Utilisez un nom plus précis.`
    : `Found multiple ${schemaName} records named "${recordName}". Please use a more specific name.`;
}

export function pilotUpdateFieldsRequired(locale: AppLocale): string {
  return locale === "fr"
    ? "Indiquez au moins un champ à modifier dans fields."
    : "Specify at least one field to update in fields.";
}

export function pilotCouldntInitializeAi(locale: AppLocale): string {
  return locale === "fr"
    ? "Impossible d'initialiser le modèle IA."
    : "Could not initialize the AI model.";
}

export function pilotCouldntLoadWorkspaceObjects(locale: AppLocale, error: string): string {
  return locale === "fr"
    ? `Impossible de charger les objets de l'espace : ${error}`
    : `Couldn't load workspace objects: ${error}`;
}

export function pilotGlobalCreateDenied(locale: AppLocale): string {
  return locale === "fr"
    ? "Vous n'avez pas la permission de créer des enregistrements."
    : "You do not have permission to create records.";
}

export function pilotGlobalUpdateDenied(locale: AppLocale): string {
  return locale === "fr"
    ? "Vous n'avez pas la permission de modifier des enregistrements."
    : "You do not have permission to update records.";
}

export function pilotGlobalDeleteDenied(locale: AppLocale): string {
  return locale === "fr"
    ? "Vous n'avez pas la permission de supprimer des enregistrements."
    : "You do not have permission to delete records.";
}

export function pilotWriteNotCompletedMessage(
  locale: AppLocale,
  operation: "create" | "update" | "delete" | null,
  isUpdateIntent = false,
): string {
  if (operation === "update" || isUpdateIntent) {
    return locale === "fr"
      ? "Je n'ai pas pu effectuer cette modification. Indiquez le **type d'objet**, l'**enregistrement** et le **champ** (par ex. : changer le **nom de la société** de **Kellogs** en **Kellogs USA**, ou associer **Marcus Bell** à **Kellogs** sur Contacts), puis réessayez."
      : "I couldn't complete that update. Name the **object type**, **record**, and **field** (for example: change **company name** for **Kellogs** to **Kellogs USA**, or associate **Marcus Bell** to **Kellogs** on Contacts), then try again.";
  }
  if (operation === "delete") {
    return locale === "fr"
      ? "Je n'ai pas pu effectuer cette suppression. Indiquez le **type d'objet** et l'**enregistrement** (par ex. : supprimer le contact **Jane Doe**)."
      : "I couldn't complete that deletion. Name the **object type** and **record** (for example: delete contact **Jane Doe**).";
  }
  if (operation === "create") {
    return locale === "fr"
      ? "Je n'ai pas pu créer cet enregistrement. Reformulez (ex. : **crée un contact Jean Dupont**) ou précisez les champs manquants."
      : "I couldn't create that record. Rephrase (e.g. **create contact Jane Doe**) or add any missing fields.";
  }
  return locale === "fr"
    ? "Je n'ai pas pu effectuer ce changement. Indiquez le type d'objet, l'enregistrement et les champs, puis réessayez."
    : "I couldn't complete that change. Name the object type, record, and fields, then try again.";
}

export function pilotCouldntInterpretRequest(locale: AppLocale, error: string): string {
  return locale === "fr"
    ? `Impossible d'interpréter cette demande : ${error}`
    : `Couldn't interpret that request: ${error}`;
}

export function pilotUpdateNeedsTargetAndFields(locale: AppLocale): string {
  return locale === "fr"
    ? "Précisez l'enregistrement à modifier (record_name) et au moins un champ à changer."
    : "Specify which record to update (record_name) and at least one field to change.";
}

export function pilotCouldntUpdateRecord(locale: AppLocale): string {
  return locale === "fr"
    ? "Impossible de modifier l'enregistrement."
    : "Couldn't update the record.";
}

export function pilotRecordUpdated(locale: AppLocale): string {
  return locale === "fr" ? "Enregistrement mis à jour." : "Record updated.";
}

export function pilotNoteCreatedOnRecord(locale: AppLocale, recordName: string): string {
  return locale === "fr"
    ? `Note ajoutée sur **${recordName}**.`
    : `Note added on **${recordName}**.`;
}

export function pilotEmailExchangeNoteCreated(
  locale: AppLocale,
  recordName: string,
  messageCount: number,
): string {
  if (locale === "fr") {
    const n = messageCount === 1 ? "1 e-mail" : `${messageCount} e-mails`;
    return `Note créée sur **${recordName}** à partir de ${n} (envoyés et reçus).`;
  }
  const n = messageCount === 1 ? "1 email" : `${messageCount} emails`;
  return `Note created on **${recordName}** from ${n} (sent and received).`;
}

export function pilotEmailExchangeNoteNoMail(
  locale: AppLocale,
  recordName: string,
  email: string,
): string {
  const addr = email.trim() ? ` (${email.trim()})` : "";
  if (locale === "fr") {
    return `Aucun e-mail envoyé ou reçu trouvé pour **${recordName}**${addr}. Aucune note n'a été créée.`;
  }
  return `No sent or received email found for **${recordName}**${addr}. No note was created.`;
}

export function pilotEmailExchangeNoteNeedGmail(locale: AppLocale, recordName: string): string {
  return locale === "fr"
    ? `Gmail n'est pas connecté (ou l'accès lecture manque) — impossible de résumer les echanges avec **${recordName}**. Ouvrez Espace personnel → Connexion.`
    : `Gmail is not connected (or read access is missing) — cannot summarize exchanges with **${recordName}**. Open Personal space → Connect.`;
}

export function pilotEmailExchangeNoteNeedTarget(locale: AppLocale): string {
  return locale === "fr"
    ? "Indiquez sur quelle fiche créer la note (nom du contact)."
    : "Say which record the note should be added to (contact name).";
}

export function pilotEmailExchangeNoteNeedEmailField(
  locale: AppLocale,
  recordName: string,
): string {
  return locale === "fr"
    ? `**${recordName}** n'a pas d'adresse e-mail en fiche. Ajoutez-la, ou précisez l'adresse, pour chercher les echanges envoyés et reçus.`
    : `**${recordName}** has no email on the record. Add one, or provide the address, to search sent and received exchanges.`;
}

export function pilotCouldntDeleteRecord(locale: AppLocale): string {
  return locale === "fr"
    ? "Impossible de supprimer l'enregistrement."
    : "Couldn't delete the record.";
}

export function pilotRecordDeleted(
  locale: AppLocale,
  recordLabel: string,
  schemaName: string,
  warning?: string | null,
): string {
  const warningNote = warning ? ` ⚠ ${warning}` : "";
  if (locale === "fr") {
    return `**${recordLabel}** supprimé de **${schemaName}**.${warningNote}`;
  }
  return `Deleted **${recordLabel}** from **${schemaName}**.${warningNote}`;
}

export function pilotLiveViewCreatedMessage(
  locale: AppLocale,
  title: string,
  url: string,
): string {
  if (locale === "fr") {
    return `Vue dynamique **${title}** créée. Ouvrez-la ici : ${url}`;
  }
  return `Created live view **${title}**. Open it here: ${url}`;
}

export function pilotLiveViewCreatedFallback(locale: AppLocale, title: string): string {
  if (locale === "fr") {
    return `Vue dynamique **${title}** créée.`;
  }
  return `Created **${title}**.`;
}

const FEMININE_SCHEMA_KEYS = new Set([
  "companies",
  "quotes",
  "tasks",
  "events",
  "affaires",
]);

function pilotSearchFoundAdjective(
  locale: AppLocale,
  count: number,
  schemaName: string,
): string {
  if (locale !== "fr") {
    return count === 1 ? "record" : "records";
  }

  const normalized = schemaName.trim().toLowerCase();
  const feminine = FEMININE_SCHEMA_KEYS.has(normalized);
  if (count === 1) {
    return feminine ? "trouvée" : "trouvé";
  }
  return feminine ? "trouvées" : "trouvés";
}

export function pilotSearchFoundRecords(
  locale: AppLocale,
  count: number,
  schemaName: string,
  filterPart = "",
): string {
  if (locale === "fr") {
    const label = formatObjectPlural(schemaName, locale);
    const adj = pilotSearchFoundAdjective(locale, count, schemaName);
    return `**${count}** ${label} ${adj}${filterPart}.`;
  }

  return `Found ${count} ${schemaName} record${count === 1 ? "" : "s"}${filterPart}.`;
}

export function pilotSearchNoRecords(
  locale: AppLocale,
  schemaName: string,
  filterPart = "",
): string {
  if (locale === "fr") {
    const label = formatObjectPlural(schemaName, locale);
    return `Aucun résultat pour **${label}**${filterPart}.`;
  }
  return `No ${schemaName} records found${filterPart}.`;
}

export function pilotSearchCountMessage(
  locale: AppLocale,
  schemaName: string,
  count: number,
  hasMore: boolean,
): string {
  const suffix = hasMore ? "+" : "";
  const label = formatObjectPlural(schemaName, locale);

  if (locale === "fr") {
    if (count === 0) {
      return `Vous n'avez encore aucune **${label}**.`;
    }
    return `Vous avez **${count}${suffix}** **${label}**.`;
  }

  if (count === 0) {
    return `You have no **${schemaName}** records yet.`;
  }
  return `You have **${count}${suffix}** **${schemaName}** record${count === 1 ? "" : "s"}.`;
}

export function pilotSearchCombinedFound(
  locale: AppLocale,
  count: number,
  label: string,
  breakdown: string,
  filterPart = "",
): string {
  if (locale === "fr") {
    if (count === 0) {
      return `Aucun enregistrement trouvé dans ${label}${filterPart}.`;
    }
    const suffix = breakdown ? ` (${breakdown})` : "";
    return `**${count}** enregistrement${count === 1 ? "" : "s"} trouvé${count === 1 ? "" : "s"} dans ${label}${suffix}${filterPart}.`;
  }

  if (count === 0) {
    return `No records found across ${label}${filterPart}.`;
  }
  const suffix = breakdown ? ` (${breakdown})` : "";
  return `Found ${count} record${count === 1 ? "" : "s"} across ${label}${suffix}${filterPart}.`;
}

export function pilotSearchResultsHeading(locale: AppLocale): string {
  return locale === "fr" ? "**Résultats de recherche**" : "**Search results**";
}

export function pilotCouldntCompleteRequest(locale: AppLocale): string {
  return locale === "fr"
    ? "Je n'ai pas pu traiter cette demande. Reformulez ou utilisez `/help` pour des exemples."
    : "I couldn't complete that request. Try rephrasing or use `/help` for examples.";
}

export function pilotHitError(locale: AppLocale, message: string): string {
  return locale === "fr"
    ? `Pilot a rencontré une erreur : ${message}. Réessayez ou utilisez une commande slash.`
    : `Pilot hit an error: ${message}. Try again or use a slash command.`;
}

export function pilotCalendarClearFailedDetailed(locale: AppLocale): string {
  return locale === "fr"
    ? "Je n'ai pas pu vider votre Google Calendar pour cette période. Connectez Google Calendar dans Paramètres, puis réessayez — j'utiliserai l'outil de suppression pour retirer les réunions de votre calendrier et du CRM."
    : "I couldn't clear your Google Calendar for that window. Connect Google Calendar in Settings, then ask again — I'll use the calendar delete tool so meetings are removed from your calendar and CRM.";
}

export function pilotCalendarClearFailedShort(locale: AppLocale): string {
  return locale === "fr"
    ? "Je n'ai pas pu vider votre Google Calendar pour cette période. Connectez Google Calendar dans Paramètres, puis réessayez — je retirerai les réunions de votre calendrier et les événements CRM correspondants."
    : "I couldn't clear your Google Calendar for that window. Connect Google Calendar in Settings, then ask again — I'll remove meetings from your calendar and matching CRM events.";
}

export function pilotCalendarRescheduleFailedDetailed(locale: AppLocale): string {
  return locale === "fr"
    ? "Je n'ai pas pu replanifier cette réunion sur Google Calendar. Utilisez **list_google_calendar_events** pour le jour source, puis **update_google_calendar_events** avec time_range, target_date à partir des ancres TODAY, et text_query pour la personne — ou reconnectez Google Calendar dans Espace personnel → Connexion."
    : "I couldn't reschedule that meeting on Google Calendar. Use **list_google_calendar_events** for the source day, then **update_google_calendar_events** with time_range, target_date from TODAY anchors, and text_query for the person — or reconnect Google Calendar in Personal space → Connect.";
}

export function pilotCalendarRescheduleFailedShort(locale: AppLocale): string {
  return locale === "fr"
    ? "Je n'ai pas pu replanifier cette réunion sur Google Calendar. Reconnectez Google Calendar dans Espace personnel → Connexion si besoin, ou reformulez avec le jour source (demain) et le jour cible (lundi)."
    : "I couldn't reschedule that meeting on Google Calendar. Reconnect Google Calendar in Personal space → Connect if needed, or rephrase with the source day (tomorrow) and target day (Monday).";
}

export function pilotGmailWhoToLookup(locale: AppLocale): string {
  return locale === "fr"
    ? "Qui dois-je chercher dans votre messagerie ? Indiquez le nom, puis je pourrai créer le contact à partir de ses e-mails."
    : "Who should I look up in your mail? Tell me their name, then I can create the contact from their emails.";
}

export function pilotGmailContactsOnly(locale: AppLocale, personName: string): string {
  return locale === "fr"
    ? `La lecture Gmail pour **${personName}** est prise en charge uniquement pour la création de **Contacts** pour l'instant. Réessayez avec une demande de contact, ou formulez en langage courant et Pilot utilisera d'autres outils.`
    : `Reading Gmail for **${personName}** is supported when creating **Contacts** for now. Try again with a contact request, or ask in plain language and Pilot will use more tools.`;
}

export function pilotGmailNoMessages(locale: AppLocale, personName: string): string {
  return locale === "fr"
    ? `Aucun message trouvé dans votre messagerie pour **${personName}**. Essayez une autre orthographe ou reconnectez Google dans Espace personnel → Connexion.`
    : `No messages found in your mail for **${personName}**. Try a different spelling or reconnect Google in Personal space → Connect.`;
}

export function pilotGmailContactCreateFailed(locale: AppLocale, personName: string): string {
  return locale === "fr"
    ? `**${personName}** trouvé dans votre messagerie, mais impossible de créer l'enregistrement contact.`
    : `Found **${personName}** in your mail, but could not create the contact record.`;
}

export function pilotGmailParseFieldsNote(locale: AppLocale, error: string): string {
  return locale === "fr"
    ? ` Certains champs n'ont pas pu être lus automatiquement (${error}) — complétez ce qui manque ci-dessous.`
    : ` Some fields could not be read automatically (${error}) — complete anything missing below.`;
}

export function pilotGmailContactStarted(
  locale: AppLocale,
  personName: string,
  parseNote = "",
): string {
  if (locale === "fr") {
    return `**${personName}** trouvé dans votre messagerie — création d'un **Contact** avec ses coordonnées. Vérifiez les champs ci-dessous, puis cliquez sur **Confirmer**.${parseNote}`;
  }
  return `Found **${personName}** in your mail and started a **Contact** with their details. Review the fields below, then click **Confirm**.${parseNote}`;
}

export function pilotSummarizeNoRecords(locale: AppLocale, anchorName: string): string {
  return locale === "fr"
    ? `Aucun enregistrement dans votre espace ne correspond à **${anchorName}**. Vérifiez l'orthographe ou élargissez la recherche.`
    : `No records in your workspace match **${anchorName}**. Check the spelling or try a broader search.`;
}

export function pilotCalendarEventRemoved(
  locale: AppLocale,
  recordName: string,
  warning?: string | null,
): string {
  const warningNote = warning ? ` ⚠ ${warning}` : "";
  if (locale === "fr") {
    return `**${recordName}** retiré de **Événements** et Google Calendar.${warningNote}`;
  }
  return `Removed **${recordName}** from **Events** and Google Calendar.${warningNote}`;
}

export function pilotCouldntDeleteEvent(locale: AppLocale): string {
  return locale === "fr"
    ? "Impossible de supprimer l'événement."
    : "Could not delete the event.";
}

export function pilotCalendarConnectHint(locale: AppLocale): string {
  return locale === "fr"
    ? " Connectez Google Calendar dans Espace personnel → Connexion."
    : " Connect Google Calendar in Personal space → Connect.";
}

export function pilotAttachmentAiNotConfigured(locale: AppLocale): string {
  return locale === "fr"
    ? "Pilot IA n'est pas configuré. Ouvrez l'enregistrement, téléversez des fichiers sous **Pièces jointes**, puis réessayez."
    : "Pilot AI is not configured. Open the record, upload files under **Attachments**, then ask again.";
}

export function pilotAttachmentRecordMissing(locale: AppLocale): string {
  return locale === "fr"
    ? "Je n'ai pas pu identifier l'enregistrement dont vous parlez. Recherchez d'abord la société ou le contact, ou précisez le nom (par ex. pièces jointes de **Kellogs USA**)."
    : "I couldn't tell which record's attachments you mean. Search for the company or contact first, or ask again with the record name (e.g. attachments for **Kellogs USA**).";
}

export function pilotAttachmentSummaryFailed(
  locale: AppLocale,
  fileNames: string,
  recordLabel: string,
): string {
  return locale === "fr"
    ? `J'ai lu ${fileNames} sur **${recordLabel}** mais je n'ai pas pu produire de résumé.`
    : `I read ${fileNames} on **${recordLabel}** but could not produce a summary.`;
}

export function pilotCouldntListRecords(locale: AppLocale): string {
  return locale === "fr"
    ? "Impossible de lister les enregistrements."
    : "Could not list records.";
}

export function pilotListedObject(locale: AppLocale, objectName: string): string {
  return locale === "fr"
    ? `Liste **${objectName}** affichée.`
    : `Listed **${objectName}**.`;
}

export function formatRegistryIntegrationDisabledMessage(locale: AppLocale): string {
  return locale === "fr"
    ? "L'enrichissement registre français est désactivé pour cet espace de travail. Un administrateur doit l'activer dans **Configuration → Intégrations → Registre français**."
    : "French registry enrichment is disabled for this workspace. Ask a workspace admin to enable it under **Setup → Integrations → French registry**.";
}

export function formatRegistryDisambiguationMessage(
  locale: AppLocale,
  matchCount: number,
): string {
  if (locale === "fr") {
    return `${matchCount} société(s) correspondent au registre. Demandez à l'utilisateur quel SIREN appliquer — ne devinez pas.`;
  }
  return `${matchCount} registry companies match. Ask the user which SIREN to apply — do not guess.`;
}

function fieldLabelForApiName(
  fields: SchemaFieldDefinition[],
  fieldApiName: string,
): string {
  return fields.find((field) => field.apiName === fieldApiName)?.name ?? fieldApiName;
}

export function formatRegistryDiffSummary(
  locale: AppLocale,
  diff: EnrichmentDiffResult,
  fields: SchemaFieldDefinition[],
): string | null {
  const lines = [...diff.applied, ...diff.pending].map((field) => {
    const label = fieldLabelForApiName(fields, field.fieldApiName);
    const current = field.current?.trim() || (locale === "fr" ? "—" : "—");
    return `**${label}**: ${current} → **${field.incoming}**`;
  });
  if (lines.length === 0) {
    return null;
  }
  const heading =
    locale === "fr" ? "Résumé des changements registre :" : "Registry change summary:";
  return `${heading}\n${lines.join("\n")}`;
}

export function formatRegistryEnrichmentSuccessMessage(
  locale: AppLocale,
  input: {
    recordName: string;
    appliedCount: number;
    pendingCount: number;
    diffSummary: string | null;
  },
): string {
  const base =
    locale === "fr"
      ? `Enrichissement registre pour **${input.recordName}** : ${input.appliedCount} champ(s) appliqué(s)`
      : `Registry enrichment for **${input.recordName}**: ${input.appliedCount} field(s) applied`;
  const pendingNote =
    input.pendingCount > 0
      ? locale === "fr"
        ? ` ; ${input.pendingCount} en attente d'approbation (conflit avec des valeurs saisies manuellement).`
        : `; ${input.pendingCount} pending approval (conflicts with manually edited values).`
      : ".";
  const summary = input.diffSummary ? `\n\n${input.diffSummary}` : "";
  return `${base}${pendingNote}${summary}`;
}

export function formatCompanyCreateModeChoiceIntro(
  locale: AppLocale,
  companyName: string,
): string {
  return locale === "fr"
    ? `Comment créer **${companyName}** ? Choisissez une option ci-dessous.`
    : `How should **${companyName}** be created? Choose an option below.`;
}

export function formatCompanyCreateRegistryPickIntro(
  locale: AppLocale,
  matchCount: number,
): string {
  return locale === "fr"
    ? `${matchCount} société(s) correspondent au registre. Sélectionnez la bonne fiche.`
    : `${matchCount} companies match the registry. Select the correct one.`;
}

export function formatCompanyCreateRegistryFallbackNotice(
  locale: AppLocale,
  companyName: string,
): string {
  return locale === "fr"
    ? `Aucune correspondance registre pour **${companyName}**. Fiche créée avec les détails de votre message.`
    : `No registry match for **${companyName}**. Created with the details from your message.`;
}

export function formatCompanyCreateRegistrySearchErrorNotice(
  locale: AppLocale,
  companyName: string,
  err: unknown,
): string {
  if (isRegistryError(err) && err.code === "TIMEOUT") {
    return locale === "fr"
      ? `Le registre n'a pas répondu à temps pour **${companyName}**. Fiche créée avec les détails de votre message.`
      : `The registry timed out for **${companyName}**. Created with the details from your message.`;
  }
  if (isRegistryError(err) && err.code === "RATE_LIMIT") {
    return locale === "fr"
      ? `Limite d'appels registre atteinte pour **${companyName}**. Fiche créée avec les détails de votre message.`
      : `Registry rate limit reached for **${companyName}**. Created with the details from your message.`;
  }
  return locale === "fr"
    ? `Recherche registre indisponible pour **${companyName}**. Fiche créée avec les détails de votre message.`
    : `Registry search unavailable for **${companyName}**. Created with the details from your message.`;
}

export function formatCompanyCreateFlowReprompt(locale: AppLocale): string {
  return locale === "fr"
    ? "Réponse non reconnue. Utilisez les boutons ou répondez *standard*, *enrichi*, un numéro ou un SIREN."
    : "Unrecognized reply. Use the buttons or reply *standard*, *enriched*, a number, or a SIREN.";
}

export function telegramCompanyCreateModeStandardLabel(locale: AppLocale): string {
  return locale === "fr" ? "Standard" : "Standard";
}

export function telegramCompanyCreateModeEnrichedLabel(locale: AppLocale): string {
  return locale === "fr" ? "Registre enrichi" : "Registry enriched";
}

export function telegramCompanyCreateRegistryButtonLabel(
  locale: AppLocale,
  index: number,
  siren: string,
): string {
  return locale === "fr" ? `${index + 1} · ${siren}` : `${index + 1} · ${siren}`;
}
