/** True when a Google API error indicates missing/insufficient OAuth scopes. */
export function isInsufficientScopeError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const message =
    "message" in err && typeof err.message === "string" ? err.message : "";
  const code = "code" in err && typeof err.code === "number" ? err.code : null;
  return (
    code === 403 ||
    /insufficient|permission|scope/i.test(message) ||
    /Request had insufficient authentication scopes/i.test(message)
  );
}
