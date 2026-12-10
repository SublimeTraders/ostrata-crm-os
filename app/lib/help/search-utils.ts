import type { HelpNavGroup } from "@/lib/help/types";

export function normalizeHelpQuery(value: string): string {
  return value.trim().toLowerCase();
}

export function tokenizeHelpQuery(value: string): string[] {
  return normalizeHelpQuery(value).split(/\s+/).filter(Boolean);
}

const HELP_QUERY_STOP_WORDS = new Set([
  "a",
  "an",
  "the",
  "i",
  "me",
  "my",
  "we",
  "our",
  "you",
  "your",
  "how",
  "do",
  "does",
  "to",
  "can",
  "what",
  "where",
  "when",
  "why",
  "which",
  "is",
  "are",
  "was",
  "were",
  "be",
  "been",
  "being",
  "in",
  "on",
  "at",
  "for",
  "of",
  "with",
  "from",
  "about",
  "into",
  "through",
  "and",
  "or",
  "but",
  "if",
  "then",
  "than",
  "that",
  "this",
  "these",
  "those",
  "it",
  "its",
  "as",
  "by",
  "up",
  "out",
  "so",
  "just",
  "also",
  "please",
  "work",
  "works",
  "use",
  "using",
]);

/** Drop filler words so “how do I create a contact” matches on create + contact. */
export function meaningfulHelpQueryTokens(value: string): string[] {
  return tokenizeHelpQuery(value).filter((token) => !HELP_QUERY_STOP_WORDS.has(token));
}

function termMatchesToken(term: string, token: string): boolean {
  return term.includes(token) || token.includes(term);
}

export function matchesHelpQuery(keywords: string[], query: string): boolean {
  const tokens = meaningfulHelpQueryTokens(query);
  const effectiveTokens = tokens.length > 0 ? tokens : tokenizeHelpQuery(query);
  if (effectiveTokens.length === 0) return true;

  const normalized = normalizeHelpQuery(query);
  const corpus = keywords.map((keyword) => keyword.toLowerCase());

  if (normalized && corpus.some((term) => term.includes(normalized))) {
    return true;
  }

  if (effectiveTokens.length === 1) {
    return corpus.some((term) => termMatchesToken(term, effectiveTokens[0]!));
  }

  return corpus.some((term) =>
    effectiveTokens.every((token) => termMatchesToken(term, token)),
  );
}

export function scoreHelpQueryTokens(keywords: string[], tokens: string[]): number {
  if (tokens.length === 0) return 0;

  let score = 0;
  for (const keyword of keywords) {
    const k = keyword.toLowerCase();
    for (const token of tokens) {
      if (k === token) score += 100;
      else if (k.startsWith(token) || token.startsWith(k)) score += 50;
      else if (termMatchesToken(k, token)) score += 20;
    }
  }
  return score;
}

export function scoreHelpQuery(keywords: string[], query: string): number {
  const normalized = normalizeHelpQuery(query);
  const tokens = meaningfulHelpQueryTokens(query);
  let score =
    tokens.length > 0
      ? scoreHelpQueryTokens(keywords, tokens)
      : scoreHelpQueryTokens(keywords, tokenizeHelpQuery(query));

  if (normalized) {
    for (const keyword of keywords) {
      if (keyword.toLowerCase().includes(normalized)) {
        score += 500;
      }
    }
  }

  return score;
}

export function rankHelpSectionsByQuery<T extends { id: string }>(
  sections: T[],
  scoreTermsById: Map<string, string[]>,
  query: string,
  primarySectionId?: string,
): T[] {
  return [...sections].sort((a, b) => {
    if (primarySectionId) {
      if (a.id === primarySectionId) return -1;
      if (b.id === primarySectionId) return 1;
    }
    const scoreA = scoreHelpQuery(scoreTermsById.get(a.id) ?? [], query);
    const scoreB = scoreHelpQuery(scoreTermsById.get(b.id) ?? [], query);
    return scoreB - scoreA;
  });
}

export function collectHelpSectionSearchTerms(input: {
  keywords: string[];
  title: string;
  paragraphs: string[];
  listItems?: string[];
  guideBlocks?: {
    title: string;
    paragraphs?: string[];
    listItems?: string[];
    tip?: string;
  }[];
}): string[] {
  const blockTerms =
    input.guideBlocks?.flatMap((block) => [
      block.title,
      ...(block.paragraphs ?? []),
      ...(block.listItems ?? []),
      ...(block.tip ? [block.tip] : []),
    ]) ?? [];

  return [
    ...input.keywords,
    input.title,
    ...input.paragraphs,
    ...(input.listItems ?? []),
    ...blockTerms,
  ];
}

export function filterHelpNavGroups(groups: HelpNavGroup[], query: string): HelpNavGroup[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return groups;

  return groups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) =>
        matchesHelpQuery([...item.keywords, item.label], normalized),
      ),
    }))
    .filter((group) => group.items.length > 0);
}
