import {
  parseAccountDossierAnchorName,
  parseGlobalNameSearchPhrase,
} from "@/lib/operations/pilot-name-search-intent";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";

const EMAIL_PATTERN = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;

const FILLER_PREFIX =
  /^(?:please\s+)?(?:(?:can|could)\s+you\s+)?(?:(?:i|we)\s+have\s+(?:a\s+)?|there(?:'s| is)\s+(?:a\s+)?)/i;

const NOISE_TOKENS = new Set([
  "a",
  "an",
  "the",
  "my",
  "our",
  "this",
  "that",
  "please",
  "again",
  "try",
  "reconnected",
  "reconnect",
  "folder",
  "folders",
  "file",
  "files",
  "drive",
  "google",
  "gdrive",
  "in",
  "on",
  "from",
  "about",
  "related",
  "everything",
  "know",
  "summary",
  "summarize",
  "summarise",
  "tell",
  "me",
  "what",
  "is",
  "are",
  "do",
  "we",
  "you",
  "have",
  "i",
]);

export type WorkspaceEntities = {
  namedPhrases: string[];
  searchPhrases: string[];
  emailTokens: string[];
  includeGmail: boolean;
};

function uniquePhrases(values: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const value of values) {
    const trimmed = value.trim();
    if (!trimmed || trimmed.length < 2) {
      continue;
    }
    const key = trimmed.toLowerCase();
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    out.push(trimmed);
  }
  return out;
}

function cleanPhrase(raw: string): string | null {
  let phrase = raw.trim().replace(FILLER_PREFIX, "");
  phrase = phrase.replace(/\b(in|on|from)\s+(google\s+)?drive\b.*$/i, "");
  phrase = phrase.replace(/\b(google\s+)?drive\b.*$/i, "");
  phrase = phrase.replace(/\b(folder|folders)\b/gi, " ");
  phrase = phrase
    .split(/\s+/)
    .filter((token) => !NOISE_TOKENS.has(token.toLowerCase()))
    .join(" ")
    .trim();

  if (!phrase || phrase.length < 2 || phrase.split(/\s+/).length > 6) {
    return null;
  }

  return phrase;
}

function extractAcronymPhrases(message: string): string[] {
  const matches = message.match(/\b[A-Z][A-Z0-9]{1,}\b/g);
  if (!matches) {
    return [];
  }
  return [...new Set(matches)];
}

function extractQuotedPhrases(message: string): string[] {
  const matches = message.match(/["“]([^"”]{2,80})["”]|'([^']{2,80})'/g);
  if (!matches) {
    return [];
  }
  return matches.map((match) => match.replace(/^["“'']|["”'']$/g, "").trim());
}

function extractCapitalizedPhrases(message: string): string[] {
  const matches = message.match(
    /\b(?:[A-Z][a-z]+(?:['-][A-Z]?[a-z]+)?(?:\s+[A-Z][a-z]+(?:['-][A-Z]?[a-z]+)?){0,3})\b/g,
  );
  if (!matches) {
    return [];
  }

  return matches.filter((phrase) => {
    const lower = phrase.toLowerCase();
    if (NOISE_TOKENS.has(lower)) {
      return false;
    }
    if (/^(What|How|Can|Could|Please|Tell|Show|List|Find|Search|Summarize|Summarise)$/.test(phrase)) {
      return false;
    }
    return true;
  });
}

export function extractWorkspaceEntities(
  message: string,
  schemas?: CustomObjectSchemaListItem[],
): WorkspaceEntities {
  const trimmed = message.trim();
  const emailTokens = [...trimmed.matchAll(EMAIL_PATTERN)].map((match) => match[0]!);

  const namedPhrases: string[] = [];
  const searchPhrases: string[] = [];

  if (schemas) {
    const dossier = parseAccountDossierAnchorName(trimmed, schemas);
    if (dossier) {
      namedPhrases.push(dossier);
    }
    const global = parseGlobalNameSearchPhrase(trimmed, schemas);
    if (global) {
      namedPhrases.push(global);
    }
  }

  for (const quoted of extractQuotedPhrases(trimmed)) {
    const cleaned = cleanPhrase(quoted);
    if (cleaned) {
      namedPhrases.push(cleaned);
    }
  }

  for (const capitalized of extractCapitalizedPhrases(trimmed)) {
    const cleaned = cleanPhrase(capitalized);
    if (cleaned) {
      namedPhrases.push(cleaned);
    }
  }

  for (const acronym of extractAcronymPhrases(trimmed)) {
    namedPhrases.push(acronym);
  }

  searchPhrases.push(...namedPhrases);

  const fallback = cleanPhrase(trimmed);
  if (fallback) {
    searchPhrases.push(fallback);
  }

  const uniqueNamed = uniquePhrases(namedPhrases);
  const uniqueSearch = uniquePhrases(searchPhrases);
  const includeGmail =
    uniqueNamed.length > 0 ||
    emailTokens.length > 0 ||
    /\b(email|emails|inbox|gmail|thread|sent|reply|from\s+\S+@)\b/i.test(trimmed);

  return {
    namedPhrases: uniqueNamed,
    searchPhrases: uniqueSearch,
    emailTokens,
    includeGmail,
  };
}

export function primarySearchPhrase(entities: WorkspaceEntities): string | undefined {
  if (entities.namedPhrases[0]) {
    return entities.namedPhrases[0];
  }
  if (entities.searchPhrases[0]) {
    return entities.searchPhrases[0];
  }
  if (entities.emailTokens[0]) {
    return entities.emailTokens[0];
  }
  return undefined;
}

export function searchPhrasesForRetrieval(entities: WorkspaceEntities): string[] {
  const phrases = [...entities.searchPhrases];
  if (entities.emailTokens.length > 0) {
    phrases.push(...entities.emailTokens);
  }
  return uniquePhrases(phrases);
}
