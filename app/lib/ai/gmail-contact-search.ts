/** Extract bare email from a RFC5322-style header value. */
export function extractEmailAddress(header: string): string {
  const trimmed = header.trim();
  if (!trimmed) return "";
  const angle = trimmed.match(/<([^>]+)>/);
  if (angle?.[1]) return angle[1].trim().toLowerCase();
  if (trimmed.includes("@")) return trimmed.toLowerCase();
  return "";
}

function quoteGmailSearchTerm(term: string): string {
  const trimmed = term.trim();
  if (!trimmed) return trimmed;
  if (trimmed.includes("@") || /\s/.test(trimmed)) {
    return `"${trimmed.replace(/"/g, "")}"`;
  }
  return trimmed;
}

/** Gmail search query for prior threads with a CRM contact. */
export function buildGmailSearchQueryForContact(input: {
  email?: string | null;
  name?: string | null;
}): string | undefined {
  const email = input.email?.trim();
  const name = input.name?.trim();

  if (email && email.includes("@")) {
    const quoted = quoteGmailSearchTerm(email);
    return `(from:${quoted} OR to:${quoted} OR cc:${quoted} OR bcc:${quoted}) in:anywhere newer_than:2y`;
  }

  if (name) {
    const quotedName = quoteGmailSearchTerm(name);
    const firstToken = name.split(/\s+/)[0] ?? name;
    const quotedFirst = quoteGmailSearchTerm(firstToken);
    return `(${quotedName} OR from:${quotedFirst} OR to:${quotedFirst} OR cc:${quotedFirst} OR bcc:${quotedFirst}) in:anywhere newer_than:2y`;
  }

  return undefined;
}

/** True when the query already contains Gmail date / label operators. */
export function gmailQueryHasExplicitOperators(query: string): boolean {
  const q = query.trim();
  if (!q) return false;
  return (
    /@/.test(q) ||
    /\b(from|to|cc|bcc)\s*:/i.test(q) ||
    /\b(after|before|newer_than|older_than)\s*:/i.test(q) ||
    /\bin:(anywhere|sent|inbox|spam|trash|all)\b/i.test(q) ||
    /\b(subject|label|category|filename|has|is|larger|smaller)\s*:/i.test(q)
  );
}

/**
 * True when query/person is a contact-history or operator-driven search —
 * not a relative inbox window (today / this week).
 */
export function looksLikeContactGmailSearch(input: {
  query?: string | null;
  personName?: string | null;
}): boolean {
  if (input.personName?.trim()) return true;
  const q = input.query?.trim() ?? "";
  if (!q) return false;
  return gmailQueryHasExplicitOperators(q);
}

/**
 * True when list_gmail_messages must ignore time_range entirely.
 * Any non-empty query or person_name wins over relative inbox windows.
 */
export function shouldIgnoreGmailTimeRange(input: {
  query?: string | null;
  personName?: string | null;
}): boolean {
  return Boolean(input.query?.trim() || input.personName?.trim());
}
