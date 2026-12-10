import { letterAskQuestionOptions } from "@/lib/ai/meta-tools/create-meta-tools";
import type { AppLocale } from "@/i18n/config";
import { formatObjectPlural } from "@/lib/operations/format-object-label";
import type { PilotHandlerResult } from "@/lib/operations/pilot-message-handler";
import type {
  PilotAskQuestionsMeta,
  PilotChatThread,
  PilotRecordListEntry,
  PilotToolCall,
} from "@/lib/operations/types";

const LETTER_PREFIX_RE = /^([A-D])[.)]\s+/i;
const HEADER_REPLY_RE = /^(.+?):\s*([\s\S]+)$/;

function tool(name: string): PilotToolCall {
  return { name, status: "done" };
}

function recordEmail(record: PilotRecordListEntry): string | null {
  const data = record.customData ?? {};
  for (const key of ["email", "Email", "e_mail", "mail"]) {
    const value = data[key]?.trim();
    if (value) return value;
  }
  return null;
}

function optionTitleFromLabel(label: string): string {
  return label.trim().replace(LETTER_PREFIX_RE, "").trim();
}

/** User-facing object type for clarify descriptions (Contacts / Sociétés). */
export function formatClarifySchemaLabel(
  schemaName: string,
  locale: AppLocale,
): string {
  if (locale !== "fr") {
    return schemaName;
  }
  const plural = formatObjectPlural(schemaName, locale);
  if (!plural) return schemaName;
  return plural.charAt(0).toUpperCase() + plural.slice(1);
}

export function dossierAskChoosePrompt(locale: AppLocale): string {
  return locale === "fr"
    ? "Précisez votre choix (A, B, C…) :"
    : "Please choose an option (A, B, C…):";
}

const WHICH_HEADER_RE = /^Which\s+(.+?)\??\s*$/i;
const FOUND_RECORDS_RE =
  /^I found\s+(\d+)\s+records?\s+for\s+[“"«]?(.+?)[”"»]?\s*\.\s*Which one do you mean\?\s*$/i;
const NOTHING_HEADER_RE = /^Nothing for\s+[“"«]?(.+?)[”"»]?\s*$/i;
const NO_MATCH_QUESTION_RE = /^No matching record\.\s*What should we do next\?\s*$/i;

/** Rewrite EN dossier clarify strings the agent may invent when copy locale is fr. */
export function localizeAskQuestionsCopy<
  T extends {
    header: string;
    question: string;
    options: Array<{ label: string; description?: string; isRecommended?: boolean }>;
  },
>(questions: T[], locale: AppLocale): T[] {
  if (locale !== "fr") return questions;

  return questions.map((question) => {
    let header = question.header.trim();
    let body = question.question.trim();

    const whichMatch = header.match(WHICH_HEADER_RE);
    if (whichMatch?.[1]) {
      header = `De quel ${whichMatch[1].trim()} parlez-vous ?`;
    }
    const nothingMatch = header.match(NOTHING_HEADER_RE);
    if (nothingMatch?.[1]) {
      header = `Rien pour « ${nothingMatch[1].trim()} »`;
    }

    const foundMatch = body.match(FOUND_RECORDS_RE);
    if (foundMatch?.[1] && foundMatch[2]) {
      const count = Number(foundMatch[1]);
      const name = foundMatch[2].trim();
      body = `J'ai trouvé ${count} fiche${count > 1 ? "s" : ""} pour « ${name} ». Laquelle voulez-vous ?`;
    } else if (NO_MATCH_QUESTION_RE.test(body)) {
      body = "Aucune fiche ne correspond. Que voulez-vous faire ?";
    }

    return {
      ...question,
      header,
      question: body,
      options: question.options.map((option) => ({
        ...option,
        description: localizeClarifyDescription(option.description, locale),
      })),
    };
  });
}

function localizeClarifyDescription(
  description: string | undefined,
  locale: AppLocale,
): string | undefined {
  if (!description?.trim() || locale !== "fr") return description;
  return description
    .replace(/\bCompanies\b/g, formatClarifySchemaLabel("Companies", "fr"))
    .replace(/\bContacts\b/g, formatClarifySchemaLabel("Contacts", "fr"));
}

/** Build tappable A/B/C disambiguation when several records match a dossier name. */
export function buildDossierMultiMatchAskQuestions(input: {
  locale: AppLocale;
  anchorName: string;
  records: PilotRecordListEntry[];
}): PilotHandlerResult {
  const locale = input.locale;
  const picks = input.records.slice(0, 4);
  const header =
    locale === "fr" ? `De quel ${input.anchorName} parlez-vous ?` : `Which ${input.anchorName}?`;
  const question =
    locale === "fr"
      ? `J'ai trouvé ${input.records.length} fiche${input.records.length > 1 ? "s" : ""} pour « ${input.anchorName} ». Laquelle voulez-vous ?`
      : `I found ${input.records.length} record${input.records.length > 1 ? "s" : ""} for “${input.anchorName}”. Which one do you mean?`;

  const questions = localizeAskQuestionsCopy(
    letterAskQuestionOptions([
      {
        header,
        question,
        options: picks.map((record, index) => {
          const email = recordEmail(record);
          const typeLabel = formatClarifySchemaLabel(record.schemaName, locale);
          const description = [typeLabel, email].filter(Boolean).join(" · ");
          return {
            label: record.name,
            description: description || undefined,
            isRecommended: index === 0,
          };
        }),
      },
    ]),
    locale,
  );

  return {
    content: dossierAskChoosePrompt(locale),
    toolCalls: [tool("resolve_schema"), tool("search_records"), tool("ask_questions")],
    meta: {
      type: "ask_questions",
      questions,
      answered: false,
    },
    createDraft: null,
  };
}

/** Zero hits — offer spelling / other object / create as tappable choices. */
export function buildDossierNoMatchAskQuestions(input: {
  locale: AppLocale;
  anchorName: string;
}): PilotHandlerResult {
  const locale = input.locale;
  const header =
    locale === "fr" ? `Rien pour « ${input.anchorName} »` : `Nothing for “${input.anchorName}”`;
  const question =
    locale === "fr"
      ? `Aucune fiche ne correspond. Que voulez-vous faire ?`
      : `No matching record. What should we do next?`;

  const contactsLabel = formatClarifySchemaLabel("Contacts", locale);
  const companiesLabel = formatClarifySchemaLabel("Companies", locale);

  const questions = letterAskQuestionOptions([
    {
      header,
      question,
      options:
        locale === "fr"
          ? [
              {
                label: "Réessayer avec une autre orthographe",
                description: "Je reformulerai le nom",
                isRecommended: true,
              },
              {
                label: `Chercher uniquement dans ${contactsLabel}`,
                description: "Limiter la recherche aux contacts",
              },
              {
                label: `Chercher uniquement dans ${companiesLabel}`,
                description: "Limiter la recherche aux sociétés",
              },
              {
                label: `Créer « ${input.anchorName} »`,
                description: "Lancer une création",
              },
            ]
          : [
              {
                label: "Try a different spelling",
                description: "I’ll search again with a corrected name",
                isRecommended: true,
              },
              {
                label: `Search ${contactsLabel} only`,
                description: "Limit the lookup to contacts",
              },
              {
                label: `Search ${companiesLabel} only`,
                description: "Limit the lookup to companies",
              },
              {
                label: `Create “${input.anchorName}”`,
                description: "Start a create flow",
              },
            ],
    },
  ]);

  return {
    content: dossierAskChoosePrompt(locale),
    toolCalls: [tool("resolve_schema"), tool("search_records"), tool("ask_questions")],
    meta: {
      type: "ask_questions",
      questions,
      answered: false,
    },
    createDraft: null,
  };
}

export function findLatestAskQuestionsMeta(
  thread: Pick<PilotChatThread, "messages"> | undefined,
): PilotAskQuestionsMeta | null {
  const messages = thread?.messages ?? [];
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const message = messages[i];
    if (message?.role === "assistant" && message.meta?.type === "ask_questions") {
      return message.meta;
    }
  }
  return null;
}

/**
 * Resolve a user reply to a prior ask_questions card (tap A/B or "Header: A. Name").
 * Returns the chosen option title (letter stripped) when it looks like a person/record pick.
 */
export function resolveAskQuestionsPersonChoice(input: {
  userText: string;
  meta: PilotAskQuestionsMeta;
}): { title: string; label: string; description?: string } | null {
  const trimmed = input.userText.trim();
  if (!trimmed || input.meta.questions.length === 0) return null;

  const headerMatch = trimmed.match(HEADER_REPLY_RE);
  const body = (headerMatch?.[2] ?? trimmed).trim();
  const loneLetter = body.match(/^([A-D])[.)]?$/i)?.[1]?.toUpperCase();

  for (const question of input.meta.questions) {
    for (let index = 0; index < question.options.length; index += 1) {
      const option = question.options[index]!;
      const letter = String.fromCharCode(65 + index);
      const title = optionTitleFromLabel(option.label);
      if (
        body === option.label ||
        body === title ||
        (loneLetter && loneLetter === letter) ||
        body.toLowerCase() === option.label.toLowerCase() ||
        body.toLowerCase() === title.toLowerCase()
      ) {
        // Skip non-person utility options from the zero-match card.
        if (
          /orthographe|spelling|contacts only|companies only|uniquement|créer|create “|create «/i.test(
            title,
          )
        ) {
          return null;
        }
        return {
          title,
          label: option.label,
          description: option.description,
        };
      }
    }
  }

  return null;
}
