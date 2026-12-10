import type { AppLocale } from "@/i18n/config";
import { getHelpQuickSearchTarget } from "@/lib/help/popular-topics";
import { normalizeHelpQuery } from "@/lib/help/search-utils";

/** Pin authoritative sections for common /guide phrasing. */
const GUIDE_QUERY_SECTION_PINS: { pattern: RegExp; sectionIds: string[] }[] = [
  {
    pattern:
      /\bnotes?\b|\bnote\s+d['’]enregistrement|\bnotes?\s+sur|\butiliser\s+les\s+notes|\bhow\s+to\s+use\s+notes|\badd\s+a\s+note|\bajouter\s+une\s+note/i,
    sectionIds: ["operations-notes"],
  },
  {
    pattern:
      /\blive\s+views?\b|\bviews?\b.*\b(for|use|create|open)\b|\bvues?\s+dynamiques?\b|\bvue\s+(liste|kanban)\b/i,
    sectionIds: ["views-overview", "views-create", "views-open"],
  },
  {
    pattern:
      /\bcreate.*\b(company|companies)|\b(company|companies).*\bcreate|\b(cr[eé]er|création).*\b(soci[eé]t[eé]|company)|\b(soci[eé]t[eé]|company).*\b(cr[eé]er|création)/i,
    sectionIds: ["operations-registry-enrichment", "operations-create-records"],
  },
  {
    pattern:
      /\bcreate.*\b(contact|deal|record)|\b(contact|deal|record).*\bcreate|\b(cr[eé]er|création|ajouter).*\b(contact|affaire|enregistrement)|\b(contact|affaire|enregistrement).*\b(cr[eé]er|création|ajouter)/i,
    sectionIds: ["operations-create-records", "operations-natural-language", "operations-commands"],
  },
  {
    pattern:
      /\binvite.*\bmember|\bmember.*\binvite|\bemail invite|\binviter.*\b(membre|collègue)|\bmembre.*\binviter/i,
    sectionIds: ["setup-members", "setup-approvals"],
  },
  {
    pattern:
      /\bpermission|\baccess profile|\bprofile.*\baccess|\bprofil.*\bacc[eè]s|\bpermissions?\b/i,
    sectionIds: ["setup-permissions", "setup-permissions-new"],
  },
  {
    pattern:
      /\bslash command|\b\/create|\b\/list|\b\/find|\b\/view|\b\/help|\bcommandes?\s+slash/i,
    sectionIds: ["operations-commands", "operations-natural-language"],
  },
  {
    pattern:
      /\bconnect.*\b(email|gmail|mail)|\b(email|gmail|mail).*\bconnect|\bconnecter.*\b(email|gmail|mail|e-?mail)|\b(email|gmail|e-?mail).*\bconnecter|\bpersonal.*\b(email|gmail|mail)|\bemail\s+perso|\be-?mail\s+personnel/i,
    sectionIds: ["personal-connect", "integrations-google"],
  },
  {
    pattern:
      /\bgoogle calendar|\bgmail|\bgoogle drive|\bgoogle integr|\bcalendrier\s+google/i,
    sectionIds: ["integrations-google", "personal-connect"],
  },
  {
    pattern:
      /\bregistry|\bsiren|\bsiret|\bbodacc|\bdirigeant|\benrich.*\bcompan|\bregistre|\benrichir/i,
    sectionIds: [
      "integrations-registry",
      "operations-registry-enrichment",
      "views-standard-registry-enrich",
    ],
  },
  {
    pattern: /\bapi key|\brest api|\bapi doc|\bcl[eé]\s+api/i,
    sectionIds: ["setup-api"],
  },
  {
    pattern:
      /\bmcp\b|\bclaude\b|\bclaude desktop|\bclaude code|\bcursor\b|\bomk_|\bconnect ai|\bconnecter.*\b(claude|ia|ai)/i,
    sectionIds: ["personal-mcp", "personal-connect"],
  },
  {
    pattern: /\bcomment\s+(faire|cr[eé]er|connecter|inviter)\b/i,
    sectionIds: ["operations-guide-command", "operations-natural-language"],
  },
  {
    // Bare “comment utiliser” / “comment utiliser /guide” — not “comment utiliser les notes”.
    pattern: /(?:^|\b)comment\s+utiliser(?:\s+(\/)?guide)?\s*[?.!]*$/i,
    sectionIds: ["operations-guide-command", "operations-natural-language"],
  },
];

export function resolvePinnedGuideSectionIds(query: string): string[] {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const quickTarget = getHelpQuickSearchTarget(trimmed);
  const pinned = new Set<string>(quickTarget ? [quickTarget] : []);

  const normalized = normalizeHelpQuery(trimmed);
  for (const { pattern, sectionIds } of GUIDE_QUERY_SECTION_PINS) {
    if (pattern.test(normalized) || pattern.test(trimmed)) {
      for (const id of sectionIds) {
        pinned.add(id);
      }
    }
  }

  return [...pinned];
}

export function isUnhelpfulGuideAnswer(text: string, locale: AppLocale = "en"): boolean {
  const answer = text.trim();
  if (!answer) return true;

  const lower = answer.toLowerCase();
  const denialPatterns =
    locale === "fr"
      ? [
          /je n['']ai pas (?:la )?documentation/,
          /documentation (?:n['']est|n'est) pas (?:disponible|chargée|fournie)/,
          /pas (?:de )?documentation/,
          /impossible de générer une réponse/,
          /je n['']ai pas accès/,
          /don't (?:currently )?have (?:the )?help documentation/,
          /documentation (?:isn't|is not|doesn't|does not) (?:cover|include|loaded|available)/,
        ]
      : [
          /don't (?:currently )?have (?:the )?help documentation/,
          /documentation (?:isn't|is not|doesn't|does not) (?:cover|include|loaded|available)/,
          /not (?:currently )?(?:loaded|available)/,
          /couldn't generate an answer/,
          /i don't have access to/,
          /no documentation (?:was|is) (?:provided|loaded|available)/,
        ];

  return denialPatterns.some((pattern) => pattern.test(lower));
}
