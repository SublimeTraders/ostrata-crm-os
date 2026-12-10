import type { GoogleDriveSearchHit } from "@/lib/integrations/google/google-drive-client";
import { isReadableTextExcerpt } from "@/lib/integrations/google/drive-text-utils";
import { PILOT_GOOGLE_TOOL_NAMES } from "@/lib/integrations/google/pilot/tool-names";
import type { AppLocale } from "@/i18n/config";
import {
  extractWorkspaceEntities,
  primarySearchPhrase,
} from "@/lib/pilot/workspace-context/entity-extract";
import type { PilotChatThread, PilotDriveListMeta } from "@/lib/operations/types";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";

function normalize(text: string): string {
  return text
    .trim()
    .replace(/[.!?]+$/g, "")
    .replace(/\s+/g, " ")
    .toLowerCase();
}

const DRIVE_NOUN =
  /\b(drive|google drive|gdrive|shared drive|shared drives|my files|my drive)\b/;

const FILE_NOUN =
  /\b(file|files|document|documents|doc|docs|deck|decks|proposal|proposals|spreadsheet|spreadsheets|folder|folders|pdf|slide|slides)\b/;

const DRIVE_READ_VERB =
  /\b(read|open|show|list|see|check|browse|look|search|find|access|summarize|summarise|summary|what'?s in|what is in|can you|tell me about|describe|explain)\b/;

const DRIVE_RETRY =
  /\b(try again|retry|search again|look again|reconnected?|reconnect)\b/;

/** User wants to search or browse workspace Google Drive. */
export function isDriveSearchIntent(
  text: string,
  thread?: Pick<PilotChatThread, "messages">,
): boolean {
  const n = normalize(text);
  if (!n) {
    return false;
  }

  if (DRIVE_NOUN.test(n) && DRIVE_READ_VERB.test(n)) {
    return true;
  }

  if (/\b(in|on|from)\s+(google\s+)?drive\b/.test(n)) {
    return true;
  }

  if (DRIVE_READ_VERB.test(n) && FILE_NOUN.test(n) && DRIVE_NOUN.test(n)) {
    return true;
  }

  if (/\b(search|find|look for)\b/.test(n) && FILE_NOUN.test(n)) {
    return true;
  }

  return isDriveSearchFollowUpIntent(text, thread);
}

export function threadHasRecentDriveListContext(
  thread: Pick<PilotChatThread, "messages"> | undefined,
): boolean {
  if (!thread) {
    return false;
  }

  let assistantTurns = 0;
  for (let i = thread.messages.length - 1; i >= 0 && assistantTurns < 8; i--) {
    const message = thread.messages[i];
    if (!message || message.role !== "assistant") {
      continue;
    }
    assistantTurns++;
    if (message.meta?.type === "drive_list") {
      return true;
    }
    if (message.toolCalls?.some((call) => call.name === PILOT_GOOGLE_TOOL_NAMES.driveSearch)) {
      return true;
    }
  }

  return false;
}

/** Follow-up after a Drive search ("try again", "search for proposal"). */
export function isDriveSearchFollowUpIntent(
  text: string,
  thread?: Pick<PilotChatThread, "messages">,
): boolean {
  const n = normalize(text);
  if (!n || n.length > 120) {
    return false;
  }

  if (DRIVE_RETRY.test(n) && findPriorDriveUserMessage(thread)) {
    return true;
  }

  if (!threadHasRecentDriveListContext(thread)) {
    return false;
  }

  return (
    DRIVE_RETRY.test(n) ||
    /\b(search for|find|look for)\b/.test(n) ||
    (DRIVE_NOUN.test(n) && n.length <= 80)
  );
}

export function isGenericDriveBrowseMessage(text: string): boolean {
  const n = normalize(text);
  return (
    /^(can you )?(read|open|browse|check|show|list|access|see)( my)?( google)? drive/.test(
      n,
    ) ||
    /^(what(?:'s| is) in )(my )?(google )?drive/.test(n) ||
    /^drive$/.test(n)
  );
}

function looksLikeDriveUserMessage(text: string): boolean {
  const n = normalize(text);
  if (!n) {
    return false;
  }

  if (DRIVE_NOUN.test(n) && DRIVE_READ_VERB.test(n)) {
    return true;
  }

  if (/\b(in|on|from)\s+(google\s+)?drive\b/.test(n)) {
    return true;
  }

  if (DRIVE_READ_VERB.test(n) && FILE_NOUN.test(n)) {
    return true;
  }

  return false;
}

function findPriorDriveUserMessage(
  thread: Pick<PilotChatThread, "messages"> | undefined,
): string | undefined {
  if (!thread) {
    return undefined;
  }

  for (let i = thread.messages.length - 1; i >= 0; i--) {
    const message = thread.messages[i];
    if (message?.role === "user" && looksLikeDriveUserMessage(message.content)) {
      return message.content;
    }
  }

  return undefined;
}

/** Strip Drive phrasing and action verbs; legacy helper for browse/retry heuristics only. */
export function extractDriveQueryFromMessage(text: string): string | undefined {
  let q = text.trim();

  q = q.replace(/\b(in|on|from)\s+(google\s+)?drive\b.*$/i, "");
  q = q.replace(/\b(google\s+)?drive\b.*$/i, "");
  q = q.replace(
    /^(please\s+)?(can you\s+)?(summarize|summarise|read|show|find|search|list|open|check|browse|look at|tell me about|describe|explain)\s+(the\s+)?/i,
    "",
  );
  q = q.replace(/\b(folder|folders)\b/gi, " ");
  q = q.replace(
    /\b(the|a|an|my|our|this|that|please|again|reconnected|reconnect|try)\b/gi,
    " ",
  );
  q = q.replace(/\s+/g, " ").trim();

  if (!q || q.length < 2) {
    return undefined;
  }

  return q;
}

function foldForComparison(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Reject queries that look like the user's full message, not LLM-chosen keywords. */
export function isPlausibleDriveSearchQuery(query: string, userMessage?: string): boolean {
  const q = query.trim();
  if (q.length < 2 || q.length > 80) {
    return false;
  }
  if (q.split(/\s+/).length > 8) {
    return false;
  }

  const user = userMessage?.trim();
  if (!user) {
    return true;
  }

  const nq = foldForComparison(q);
  const nu = foldForComparison(user);
  if (!nq || !nu) {
    return true;
  }

  if (nq === nu) {
    return false;
  }
  if (nu.startsWith(nq) && nq.length >= nu.length * 0.55) {
    return false;
  }
  if (nu.includes(nq) && nq.length >= nu.length * 0.7) {
    return false;
  }

  return true;
}

export type DriveToolQueryResolution =
  | { ok: true; query: string | undefined }
  | { ok: false; error: string };

/** Use the LLM's query parameter; only block obvious full-sentence echoes. */
export function resolveDriveToolQuery(input: {
  llmQuery?: string;
  userMessage?: string;
}): DriveToolQueryResolution {
  const llmQuery = input.llmQuery?.trim();
  if (!llmQuery) {
    return { ok: true, query: undefined };
  }

  if (!isPlausibleDriveSearchQuery(llmQuery, input.userMessage)) {
    return {
      ok: false,
      error:
        "Drive query must be short search keywords (vendor, topic, filename fragment) that you extract from the user's request — not their full sentence. Call search_google_drive again with a concise query parameter.",
    };
  }

  return { ok: true, query: llmQuery };
}

/**
 * @deprecated Server no longer derives Drive search terms from the user message.
 * Prefer resolveDriveToolQuery with the LLM's query argument.
 */
export function resolveDriveSearchQuery(
  text: string,
  thread?: Pick<PilotChatThread, "messages">,
  schemas?: CustomObjectSchemaListItem[],
): string | undefined {
  if (isGenericDriveBrowseMessage(text)) {
    return undefined;
  }

  const entityPhrase = primarySearchPhrase(extractWorkspaceEntities(text, schemas));
  if (entityPhrase) {
    return entityPhrase;
  }

  const direct = extractDriveQueryFromMessage(text);
  if (direct && isPlausibleDriveSearchQuery(direct, text)) {
    return direct;
  }

  const n = normalize(text);
  if (DRIVE_RETRY.test(n)) {
    const prior = findPriorDriveUserMessage(thread);
    if (prior && !isGenericDriveBrowseMessage(prior)) {
      const retry =
        primarySearchPhrase(extractWorkspaceEntities(prior, schemas)) ??
        extractDriveQueryFromMessage(prior);
      if (retry && isPlausibleDriveSearchQuery(retry, prior)) {
        return retry;
      }
    }
  }

  return undefined;
}

export function buildPilotDriveListMeta(input: {
  files: GoogleDriveSearchHit[];
  query?: string;
  folderId?: string;
  folderName?: string;
}): PilotDriveListMeta {
  return {
    type: "drive_list",
    query: input.query?.trim() || undefined,
    folderId: input.folderId?.trim() || undefined,
    folderName: input.folderName?.trim() || undefined,
    files: input.files.map((file) => ({
      id: file.id,
      name: file.name,
      mimeType: file.mimeType,
      modifiedTime: file.modifiedTime,
      webViewLink: file.webViewLink,
      excerpt: file.excerpt,
      isFolder: file.isFolder,
    })),
  };
}

export function isDriveSummarizeIntent(text: string): boolean {
  return /\b(summarize|summarise|summary|what'?s in|what is in|tell me about|describe|explain)\b/i.test(
    text.trim(),
  );
}

export function formatDriveSummaryUserMessage(
  meta: PilotDriveListMeta,
  locale: AppLocale = "en",
): string {
  if (meta.files.length === 0) {
    return formatDriveListUserMessage(meta, locale);
  }

  const label =
    meta.query
      ? locale === "fr"
        ? `**${meta.query}** dans Drive`
        : `**${meta.query}** in Drive`
      : locale === "fr"
        ? "votre Drive"
        : "your Drive";
  const withExcerpt = meta.files.filter((file) => file.excerpt?.trim());
  const lines = meta.files.slice(0, 8).map((file) => {
    const excerpt = file.excerpt?.trim();
    if (excerpt) {
      const preview = excerpt.slice(0, 400).replace(/\s+/g, " ");
      return `- **${file.name}** — ${preview}${excerpt.length > 400 ? "…" : ""}`;
    }
    return `- **${file.name}**${file.modifiedTime ? ` (${file.modifiedTime})` : ""}`;
  });

  const intro =
    withExcerpt.length > 0
      ? locale === "fr"
        ? `Voici le contenu de ${label} (${meta.files.length} fichier${meta.files.length === 1 ? "" : "s"}) :`
        : `Here's what's in ${label} (${meta.files.length} file${meta.files.length === 1 ? "" : "s"}):`
      : locale === "fr"
        ? `J'ai trouvé ${meta.files.length} fichier${meta.files.length === 1 ? "" : "s"} dans ${label}, mais je n'ai pas pu en lire le texte :`
        : `Found ${meta.files.length} file${meta.files.length === 1 ? "" : "s"} in ${label}, but couldn't read text from them:`;

  return [intro, "", ...lines].join("\n");
}

export function formatDriveListUserMessage(
  meta: PilotDriveListMeta,
  locale: AppLocale = "en",
): string {
  const header = meta.folderName
    ? locale === "fr"
      ? `**${meta.files.length}** élément${meta.files.length === 1 ? "" : "s"} dans le dossier **${meta.folderName}** :`
      : `**${meta.files.length}** item${meta.files.length === 1 ? "" : "s"} in folder **${meta.folderName}**:`
    : meta.query
      ? locale === "fr"
        ? `**${meta.files.length}** fichier${meta.files.length === 1 ? "" : "s"} Drive correspondant à **${meta.query}** :`
        : `**${meta.files.length}** Drive file${meta.files.length === 1 ? "" : "s"} matching **${meta.query}**:`
      : locale === "fr"
        ? `**${meta.files.length}** fichier${meta.files.length === 1 ? "" : "s"} Drive récemment mis${meta.files.length === 1 ? "" : "s"} à jour :`
        : `**${meta.files.length}** recently updated Drive file${meta.files.length === 1 ? "" : "s"}:`;

  if (meta.files.length === 0) {
    if (meta.folderName) {
      return locale === "fr"
        ? `Le dossier **${meta.folderName}** est vide (ou inaccessible avec le compte connecté).`
        : `Folder **${meta.folderName}** is empty (or not accessible with the connected account).`;
    }
    return meta.query
      ? locale === "fr"
        ? `Aucun fichier Drive ne correspond à **${meta.query}**. Essayez un autre nom ou vérifiez que **Configuration → Intégrations** est connecté au bon compte Google.`
        : `No Drive files matched **${meta.query}**. Try a different name or check **Setup → Integrations** is connected to the right Google account.`
      : locale === "fr"
        ? "Aucun fichier Drive trouvé pour le compte de l'espace connecté."
        : "No Drive files found for the connected workspace account.";
  }

  const lines = meta.files.slice(0, 8).map((file, index) => {
    const name = file.webViewLink
      ? `[${file.name}](${file.webViewLink})`
      : `**${file.name}**`;
    const parts = [`${index + 1}. ${name}`];
    if (file.modifiedTime) {
      parts.push(file.modifiedTime);
    }
    if (file.excerpt && isReadableTextExcerpt(file.excerpt)) {
      parts.push(`— ${file.excerpt.slice(0, 240)}${file.excerpt.length > 240 ? "…" : ""}`);
    } else if (file.isFolder || file.mimeType === "application/vnd.google-apps.folder") {
      parts.push(
        locale === "fr"
          ? "— dossier (utilisez folder_id pour lister le contenu)"
          : "— folder (use folder_id to list contents)",
      );
    } else if (file.mimeType === "application/pdf") {
      parts.push(
        locale === "fr"
          ? "— PDF (utilisez read_google_drive_file pour le contenu)"
          : "— PDF (use read_google_drive_file for content)",
      );
    }
    return parts.join(" · ");
  });

  const more =
    meta.files.length > 8
      ? locale === "fr"
        ? `\n\n+${meta.files.length - 8} autres dans Drive.`
        : `\n\n+${meta.files.length - 8} more in Drive.`
      : "";

  return [header, "", ...lines, more].filter(Boolean).join("\n");
}

export function pilotDriveListFallback(locale: AppLocale): string {
  return locale === "fr"
    ? "Voici ce que j'ai trouvé dans Drive."
    : "Here's what I found in Drive.";
}

export function pilotDriveNotConnected(locale: AppLocale): string {
  return locale === "fr"
    ? "Google Drive n'est pas connecté pour cet espace. Un administrateur doit le connecter dans **Configuration → Intégrations**. C'est distinct de votre connexion Gmail personnelle dans **Espace personnel → Connexion**."
    : "Google Drive isn't connected for this workspace. An admin needs to connect it under **Setup → Integrations**. That's separate from your personal Gmail connection in **Personal space → Connect**.";
}

export function pilotDriveSearchFailed(locale: AppLocale): string {
  return locale === "fr"
    ? "Je n'ai pas pu chercher dans Drive pour cette demande. Réessayez — j'appellerai search_google_drive au lieu de deviner des noms ou contenus de fichiers."
    : "I couldn't search Drive for that request. Try again — I'll call search_google_drive instead of guessing file names or contents.";
}

export function pilotDriveSearchError(locale: AppLocale): string {
  return locale === "fr"
    ? "Impossible de chercher dans Google Drive."
    : "Could not search Google Drive.";
}

export function formatDriveListContextForModel(meta: PilotDriveListMeta): string {
  if (meta.files.length === 0) {
    return "Prior Drive search returned no files. Call search_google_drive again for a new query.";
  }

  const label = meta.query ? `query **${meta.query}**` : "recent files";
  const lines = meta.files.map((file, index) => {
    const parts = [
      `${index + 1}. **${file.name}**`,
      `file_id=${file.id}`,
      `mime=${file.mimeType}`,
    ];
    if (file.modifiedTime) {
      parts.push(`modified=${file.modifiedTime}`);
    }
    if (file.excerpt) {
      parts.push(`excerpt=${file.excerpt.slice(0, 200)}`);
    }
    return parts.join(" | ");
  });

  return [
    `Prior Drive list (${label} — stale for new searches; call search_google_drive again):`,
    ...lines,
  ].join("\n");
}
