import { decodeGmailHeaderText, decodeGmailText } from "@/lib/integrations/google/gmail-text";
import type { GmailMessageSummary } from "@/lib/integrations/google/google-gmail-client";
import { PILOT_GOOGLE_TOOL_NAMES } from "@/lib/integrations/google/pilot/tool-names";
import type { AppLocale } from "@/i18n/config";
import type { PilotChatThread, PilotGmailListMeta } from "@/lib/operations/types";

type GmailTimeRange = NonNullable<PilotGmailListMeta["timeRange"]>;

const TIME_WINDOW =
  /\b(yesterday|today|tomorrow|this week|next week|this month|last week|hier|aujourd'hui|aujourdhui|demain|cette semaine|semaine prochaine|ce mois)\b/;

function normalize(text: string): string {
  return text
    .trim()
    .replace(/[.!?]+$/g, "")
    .replace(/\s+/g, " ")
    .toLowerCase();
}

const GMAIL_READ_VERB =
  /\b(check|show|list|read|see|find|look|fetch|get|what|any|tell me|give me|vérifie|verifie|montre|liste|lis|lire|voir|cherche|trouve|regarde|donne|dis|ai|j'ai|est-ce)\b/;

const GMAIL_NOUN =
  /\b(gmail|inbox|e-mail|email|emails|mail|mails|messages?|courriel|courriels|boîte|boite)\b/;

const CRM_WRITE =
  /\b(create|add|update|save|make)\b.*\b(contact|record|lead|company|deal)\b/;

/** Cheap gate: message may involve email — LLM classifies compose vs inbox vs none. */
export function mightMentionEmailCommunication(text: string): boolean {
  return GMAIL_NOUN.test(normalize(text));
}

/** Regex fallback for inbox listing when LLM classification is unavailable. */
export function isGmailListIntent(text: string): boolean {
  const n = normalize(text);
  if (!n) {
    return false;
  }

  if (CRM_WRITE.test(n)) {
    return false;
  }

  if (GMAIL_NOUN.test(n) && GMAIL_READ_VERB.test(n)) {
    return true;
  }

  if (/\b(received|got|came in|in my inbox|reçu|recu|reçus|recus|dans ma boîte|dans ma boite)\b/.test(n) && GMAIL_NOUN.test(n)) {
    return true;
  }

  return (
    /\bwhat emails\b/.test(n) ||
    /\b(quels? )?(e-?mails?|mails?|courriels?).*(today|this week|yesterday|aujourd|hier|cette semaine)\b/.test(n) ||
    /\b(emails|mails|courriels) (today|this week|yesterday)\b/.test(n) ||
    (/\b(j'ai|ai-je|do i have|any|des|est-ce que j'ai)\b/.test(n) &&
      /\b(des |d'|de )?(mails?|courriels?|e-?mails?)\b/.test(n))
  );
}

/** Recent thread turn listed Gmail — enables short inbox follow-ups. */
export function threadHasRecentGmailListContext(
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
    if (message.meta?.type === "gmail_list") {
      return true;
    }
    if (message.toolCalls?.some((call) => call.name === PILOT_GOOGLE_TOOL_NAMES.gmailList)) {
      return true;
    }
  }

  return false;
}

/** Short follow-up after a Gmail list ("and yesterday?", "what about this week?"). */
export function isGmailInboxFollowUpIntent(
  text: string,
  thread?: Pick<PilotChatThread, "messages">,
): boolean {
  if (!threadHasRecentGmailListContext(thread)) {
    return false;
  }

  const n = normalize(text);
  if (!n || n.length > 120) {
    return false;
  }

  if (CRM_WRITE.test(n)) {
    return false;
  }

  if (/^(and|what about|how about|also)\b/.test(n)) {
    return true;
  }

  if (TIME_WINDOW.test(n)) {
    return true;
  }

  if (/\b(any|more|other)\b/.test(n) && GMAIL_NOUN.test(n)) {
    return true;
  }

  return /\b(that one|the email|this email|full (email|message)|what did (it|they|he|she) say)\b/.test(
    n,
  );
}

/** Regex fallback when LLM classification is unavailable. */
export function isGmailInboxIntent(
  text: string,
  thread?: Pick<PilotChatThread, "messages">,
): boolean {
  return isGmailListIntent(text) || isGmailInboxFollowUpIntent(text, thread);
}

/** User wants the body of a specific message (requires get_gmail_message). */
export function isGmailReadContentIntent(
  text: string,
  thread?: Pick<PilotChatThread, "messages">,
): boolean {
  const n = normalize(text);
  if (!n || !threadHasRecentGmailListContext(thread)) {
    return false;
  }

  return (
    /\b(read|open|show|summarize|summary|what did|what does|full (text|body|content|message|email))\b/.test(
      n,
    ) &&
    /\b(it|that|this|email|message|mail|#?\d+)\b/.test(n)
  );
}

export function resolveGmailListTimeRange(text: string): GmailTimeRange {
  const n = normalize(text);

  if (/\b(yesterday|hier)\b/.test(n)) {
    return "yesterday";
  }
  if (/\b(next week|semaine prochaine)\b/.test(n)) {
    return "next_week";
  }
  if (/\b(this week|last week|cette semaine|la semaine dernière|la semaine derniere)\b/.test(n)) {
    return "this_week";
  }
  if (/\b(this month|ce mois)\b/.test(n)) {
    return "this_month";
  }
  if (/\b(tomorrow|demain)\b/.test(n)) {
    return "tomorrow";
  }
  if (/\b(today|aujourd'hui|aujourdhui)\b/.test(n)) {
    return "today";
  }

  return "today";
}

export function buildPilotGmailListMeta(input: {
  messages: GmailMessageSummary[];
  timeRange?: GmailTimeRange | null;
  query?: string;
}): PilotGmailListMeta {
  return {
    type: "gmail_list",
    ...(input.timeRange ? { timeRange: input.timeRange } : {}),
    query: input.query,
    messages: input.messages.map((message) => ({
      id: message.id,
      threadId: message.threadId,
      subject: decodeGmailHeaderText(message.subject),
      from: decodeGmailHeaderText(message.from),
      to: decodeGmailHeaderText(message.to),
      date: message.date,
      snippet: decodeGmailText(message.snippet),
    })),
  };
}

function formatTimeRangeLabel(timeRange: GmailTimeRange, locale: AppLocale): string {
  if (locale === "fr") {
    switch (timeRange) {
      case "today":
        return "aujourd'hui";
      case "yesterday":
        return "hier";
      case "tomorrow":
        return "demain";
      case "this_week":
        return "cette semaine";
      case "next_week":
        return "semaine prochaine";
      case "this_month":
        return "ce mois-ci";
      default: {
        const _exhaustive: never = timeRange;
        return String(_exhaustive);
      }
    }
  }

  switch (timeRange) {
    case "today":
      return "today";
    case "yesterday":
      return "yesterday";
    case "tomorrow":
      return "tomorrow";
    case "this_week":
      return "this week";
    case "next_week":
      return "next week";
    case "this_month":
      return "this month";
    default: {
      const _exhaustive: never = timeRange;
      return String(_exhaustive);
    }
  }
}

export function formatGmailListUserMessage(
  meta: PilotGmailListMeta,
  locale: AppLocale = "en",
): string {
  const queryLabel = meta.query?.trim();
  const windowLabel = meta.timeRange
    ? formatTimeRangeLabel(meta.timeRange, locale)
    : null;

  if (meta.messages.length === 0) {
    if (queryLabel) {
      return locale === "fr"
        ? `Aucun e-mail trouvé pour la recherche Gmail \`${queryLabel}\`.`
        : `No emails found for Gmail search \`${queryLabel}\`.`;
    }
    const label = windowLabel ?? (locale === "fr" ? "cette période" : "that window");
    return locale === "fr"
      ? `Aucun e-mail dans votre boîte de réception pour **${label}**.`
      : `No emails in your inbox for **${label}**.`;
  }

  const lines = meta.messages.slice(0, 15).map((message, index) => {
    const parts = [`${index + 1}. **${message.subject}**`];
    if (message.from) {
      parts.push(locale === "fr" ? `de ${message.from}` : `from ${message.from}`);
    }
    if (message.date) {
      parts.push(message.date);
    }
    if (message.snippet) {
      parts.push(`— ${message.snippet}`);
    }
    return parts.join(" · ");
  });

  const more =
    meta.messages.length > 15
      ? locale === "fr"
        ? `\n\n_+${meta.messages.length - 15} autres dans Gmail._`
        : `\n\n_+${meta.messages.length - 15} more in Gmail._`
      : "";

  const countLabel = queryLabel
    ? locale === "fr"
      ? `**${meta.messages.length}** e-mail${meta.messages.length === 1 ? "" : "s"} pour \`${queryLabel}\` :`
      : `**${meta.messages.length}** email${meta.messages.length === 1 ? "" : "s"} for \`${queryLabel}\`:`
    : locale === "fr"
      ? `Vous avez **${meta.messages.length}** e-mail${meta.messages.length === 1 ? "" : "s"} reçu${meta.messages.length === 1 ? "" : "s"} **${windowLabel ?? "cette période"}** :`
      : `You have **${meta.messages.length}** email${meta.messages.length === 1 ? "" : "s"} received **${windowLabel ?? "that window"}**:`;

  return [countLabel, "", ...lines, more].filter(Boolean).join("\n");
}

export function pilotGmailInboxFallback(locale: AppLocale): string {
  return locale === "fr"
    ? "Voici votre boîte de réception."
    : "Here's your inbox.";
}

export function pilotGmailFetchFailed(locale: AppLocale): string {
  return locale === "fr"
    ? "Je n'ai pas pu récupérer votre boîte de réception pour cette période. Réessayez — j'appellerai Gmail avec la bonne plage de dates au lieu de réutiliser une liste plus ancienne."
    : "I couldn't fetch your inbox for that time window. Try again — I'll call Gmail with the right date range instead of reusing an older list.";
}

export function pilotGmailReadFailed(locale: AppLocale): string {
  return locale === "fr"
    ? "Je n'ai pas pu ouvrir cet e-mail dans Gmail. Redemandez et je lirai le corps du message avec get_gmail_message au lieu de deviner."
    : "I couldn't open that email from Gmail. Ask again and I'll read the message body with get_gmail_message instead of guessing.";
}

export function formatGmailListContextForModel(meta: PilotGmailListMeta): string {
  const queryLabel = meta.query?.trim();
  const windowLabel = meta.timeRange
    ? formatTimeRangeLabel(meta.timeRange, "en")
    : null;
  const scopeLabel = queryLabel
    ? `query \`${queryLabel}\``
    : windowLabel
      ? `**${windowLabel}**`
      : "custom search";

  if (meta.messages.length === 0) {
    return queryLabel
      ? `Prior Gmail list was empty for ${scopeLabel}. Re-run list_gmail_messages with a different query (do not force time_range when query is set).`
      : `Prior Gmail list was empty for ${scopeLabel}. For a different date window, call list_gmail_messages again.`;
  }

  const lines = meta.messages.map((message, index) => {
    const parts = [
      `${index + 1}. **${message.subject}**`,
      `from=${message.from}`,
      `date=${message.date}`,
      `message_id=${message.id}`,
    ];
    if (message.snippet) {
      parts.push(`snippet=${message.snippet}`);
    }
    return parts.join(" | ");
  });

  return [
    queryLabel
      ? `Prior Gmail list (${scopeLabel} — reuse only for this query; for another search pass a new query and omit time_range):`
      : `Prior Gmail list (${scopeLabel} only — stale for other windows; call list_gmail_messages with a new time_range):`,
    ...lines,
  ].join("\n");
}
