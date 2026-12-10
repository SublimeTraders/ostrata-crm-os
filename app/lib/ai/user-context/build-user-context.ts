import type { AppLocale } from "@/i18n/config";

export type MemberAiPreferences = {
  jobRole: string | null;
  addressAs: string | null;
  tone: string | null;
  preferredReplyLanguage: "auto" | "en" | "fr" | string | null;
  extraContext: string | null;
  proactiveEnabled?: boolean;
};

export type UserContextInput = {
  displayName: string;
  /** UI locale from personal settings / route. */
  locale: AppLocale;
  /** ISO date string or human date. */
  currentDateLabel: string;
  timeZone: string;
  /** Detected from latest user message when preferred is auto. */
  /** @deprecated ignored — interface language always wins (kept for call-site compat). */
  detectedReplyLanguage?: "en" | "fr" | "other";
  preferences?: MemberAiPreferences | null;
};

/**
 * Tap / typed replies to an ask_questions card (A/B/C or "Header: B. Name").
 * These often embed English clarify headers even when the thread is French —
 * never treat them as the user's reply language.
 */
export function looksLikeAskQuestionsChoiceReply(text: string): boolean {
  const t = text.trim();
  if (!t) return false;
  // Lone letter, lettered option, or "Header: B. Name" tap payloads.
  if (/^[A-D]\.?$/i.test(t) || /^[A-D]\)$/i.test(t)) return true;
  if (/^[A-D]\.\s+\S/i.test(t) || /^[A-D]\)\s+\S/i.test(t)) return true;
  if (/:\s*[A-D]\.\s*\S/i.test(t) || /:\s*[A-D]\)\s*\S/i.test(t)) return true;
  if (/:\s*[A-D]\s+\S/i.test(t)) return true;
  return false;
}

/** Detect reply language from message text (simple heuristic). */
export function detectReplyLanguageFromText(text: string): "en" | "fr" | "other" {
  const t = text.trim();
  if (!t) return "other";
  // Prefer function words over shared CRM nouns (contacts/companies appear in both).
  const frHints =
    /\b(j'ai|je|tu|vous|moi|donne|donnez|montre|montrez|résume|resume|cherche|trouve|combien|où|quoi|quelle|quel|quels|quelles|comment|bonjour|merci|avec|sans|qui|n['']ont|est[- ]ce|pour|des|les|une?|tout\s+sur|cr[eé]e[rz]?|associe|associ[eé]|soci[eé]t[eé]|pr[eé]nom)\b/i;
  const enHints =
    /\b(i\b|you\b|how many|what|where|please|thanks|with|without|that have|do i|are there|everything about|tell me)\b/i;
  const fr = frHints.test(t);
  const en = enHints.test(t);
  if (fr && !en) return "fr";
  if (en && !fr) return "en";
  if (fr && en) {
    if (/^(j'|je |tu |vous |moi |donne|donnez|montre|montrez|résume|resume|combien|est[- ]ce|cr[eé]e)/i.test(t)) {
      return "fr";
    }
    if (/^(how |what |where |please |show |list |find |tell |everything )/i.test(t)) {
      return "en";
    }
    return "fr";
  }
  return "other";
}

export type ResolvePilotCopyLocaleOptions = {
  /**
   * Earlier user messages in the thread (newest last). Used when the latest
   * text is a synthetic ask_questions tap that must not flip language to EN.
   */
  priorUserTexts?: string[];
};

/**
 * Locale for Pilot system copy (create-review intros, missing-required hints, etc.).
 * Always the interface language — never guessed from message text.
 */
export function resolvePilotCopyLocale(
  _userText: string,
  uiLocale: AppLocale,
  _options?: ResolvePilotCopyLocaleOptions,
): AppLocale {
  // Pilot always answers in the interface language. Member AI preferences can
  // override the reply language via resolveReplyLanguage; template copy
  // follows the UI locale unconditionally.
  return uiLocale;
}

/** Most recent real user message (skips A/B tap replies). */
export function priorNonChoiceUserText(priorUserTexts: string[]): string | null {
  for (let i = priorUserTexts.length - 1; i >= 0; i -= 1) {
    const prior = priorUserTexts[i]?.trim() ?? "";
    if (!prior || looksLikeAskQuestionsChoiceReply(prior)) continue;
    return prior;
  }
  return null;
}

export function resolveReplyLanguage(input: UserContextInput): string {
  // Concrete locale for template/tool copy: explicit member preference wins,
  // otherwise the interface language. Never guessed from message text.
  const pref = input.preferences?.preferredReplyLanguage;
  if (pref && pref !== "auto") return pref;
  return input.locale;
}

/**
 * "fixed" when the member set an explicit reply language; "mirror" (default)
 * means the model answers in the language the user writes in, falling back to
 * the interface language when ambiguous. The judgment is the LLM's — no regex.
 */
export function resolveReplyLanguageMode(input: UserContextInput): "fixed" | "mirror" {
  const pref = input.preferences?.preferredReplyLanguage;
  return pref && pref !== "auto" ? "fixed" : "mirror";
}

const DOSSIER_LABELS_RULE =
  "For dossiers / briefings translate section labels to the reply language — French: **Enregistrement :** / **Liés :** / **Notes :** / **Pièces jointes :** / **Drive :** / **Gmail :** / **Insights IA :** ; English: **Record:** / **Related:** / **Notes:** / **Attachments:** / **Drive:** / **Gmail:** / **AI insights:**.";

/**
 * One-line reminder anchored to the current user message (model-facing copy
 * only). Small models drop tail-of-system-prompt rules after long tool loops;
 * this keeps the language rule adjacent to the text being answered.
 */
export function buildReplyLanguageTurnNote(
  replyLanguage: string,
  mode: "fixed" | "mirror",
): string {
  const name = (lang: string) =>
    lang === "fr" ? "French" : lang === "en" ? "English" : lang;
  if (mode === "fixed") {
    return `Reply in ${name(replyLanguage)}. Any content you write (notes, titles, descriptions) must also be in ${name(replyLanguage)}.`;
  }
  return `Reply in the language of this message; if unclear, use ${name(replyLanguage)}. Any content you write (notes, titles, descriptions) must be in that same language.`;
}

/** Hard instruction appended to system prompt for this turn. */
export function buildReplyLanguageInstruction(
  replyLanguage: string,
  mode: "fixed" | "mirror" = "fixed",
): string {
  if (mode === "mirror") {
    const fallback =
      replyLanguage === "fr" ? "French" : replyLanguage === "en" ? "English" : replyLanguage;
    return [
      "Reply language: answer in the language the user's latest message is written in.",
      `If that language is ambiguous (a bare name, an A/B choice tap, mixed languages), answer in ${fallback} — the interface language.`,
      "Never switch language because tool output or CRM data is in another language.",
      "Content you write into records (notes, event titles, descriptions) must be in that same language.",
      DOSSIER_LABELS_RULE,
      "Keep tool names and field apiNames in English as required by tools.",
    ].join(" ");
  }
  if (replyLanguage === "fr") {
    return [
      "Reply language for this turn: French. Reply in French (prose and section labels).",
      DOSSIER_LABELS_RULE,
      "Keep tool names and field apiNames in English as required by tools.",
    ].join(" ");
  }
  if (replyLanguage === "en") {
    return "Reply language for this turn: English. Reply in English even if the UI locale is French.";
  }
  return `Reply language for this turn: ${replyLanguage}. Match that language in your response.`;
}

export function buildUserContextSection(input: UserContextInput): string {
  const replyLanguage = resolveReplyLanguage(input);
  const prefs = input.preferences;
  const lines = [
    "## User Context",
    "",
    "Information about the current user (auto-generated and included in each request)",
    "",
    "### User Information",
    `User: ${input.displayName}`,
    `Locale: ${input.locale}`,
    `Current date: ${input.currentDateLabel}`,
    `Timezone: ${input.timeZone}`,
    `Reply language: ${replyLanguage}`,
  ];

  if (prefs?.jobRole?.trim()) {
    lines.push(`Job role: ${prefs.jobRole.trim()}`);
  }
  if (prefs?.addressAs?.trim()) {
    lines.push(`Address as: ${prefs.addressAs.trim()}`);
  }
  if (prefs?.tone?.trim()) {
    lines.push(`Preferred tone: ${prefs.tone.trim()}`);
  }
  if (prefs?.extraContext?.trim()) {
    lines.push("");
    lines.push("### Personal notes");
    lines.push(prefs.extraContext.trim().slice(0, 1000));
  }

  lines.push("");
  lines.push(
    `Always reply in **${replyLanguage}** unless the user explicitly asks for another language.`,
  );

  return lines.join("\n");
}
