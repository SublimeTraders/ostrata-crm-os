const MAX_ORG_NAME_LENGTH = 120;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function humanizeSegment(segment: string): string {
  return segment
    .replace(/[._+-]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ");
}

/**
 * Builds a workspace display name from an owner email by concatenating the
 * humanized local part and the first domain label (e.g. `jane.doe@acme.com` → `Jane Doe Acme`).
 */
export function organizationNameFromOwnerEmail(email: string): string | null {
  const normalized = email.trim().toLowerCase();
  if (!EMAIL_RE.test(normalized)) {
    return null;
  }

  const at = normalized.indexOf("@");
  const localRaw = normalized.slice(0, at);
  const domainRaw = normalized.slice(at + 1);
  const local = localRaw.split("+")[0] ?? "";
  const domainLabel = domainRaw.split(".")[0] ?? "";

  const parts = [humanizeSegment(local), humanizeSegment(domainLabel)].filter(
    (part) => part.length > 0,
  );

  if (parts.length === 0) {
    return null;
  }

  return parts.join(" ").slice(0, MAX_ORG_NAME_LENGTH);
}

export function isValidOwnerEmail(email: string): boolean {
  return EMAIL_RE.test(email.trim().toLowerCase());
}
