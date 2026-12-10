/**
 * Validates same-origin relative redirect targets (e.g. OAuth authorize resume).
 */
export function resolveSafeNextPath(next: string | null | undefined): string | null {
  if (!next || typeof next !== "string") {
    return null;
  }
  const trimmed = next.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) {
    return null;
  }
  if (trimmed.includes("\\") || trimmed.includes("\0")) {
    return null;
  }
  return trimmed;
}
