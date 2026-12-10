/** True when a browser form POST is same-origin (Origin, or Referer fallback). */
export function isSameOriginFormPost(request: Request): boolean {
  const requestOrigin = new URL(request.url).origin;
  const origin = request.headers.get("origin")?.trim();
  if (origin) {
    return origin === requestOrigin;
  }

  const referer = request.headers.get("referer")?.trim();
  if (!referer) {
    return false;
  }

  try {
    return new URL(referer).origin === requestOrigin;
  } catch {
    return false;
  }
}
