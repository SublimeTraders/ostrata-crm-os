export type RegistryErrorCode =
  | "EMPTY_MATCH"
  | "RATE_LIMIT"
  | "TIMEOUT"
  | "API_ERROR"
  | "PARSE_ERROR"
  | "USER_QUOTA_EXCEEDED";

export class RegistryError extends Error {
  readonly code: RegistryErrorCode;
  readonly cause?: unknown;
  readonly retryAfterMs?: number;

  constructor(
    message: string,
    code: RegistryErrorCode,
    options?: { cause?: unknown; retryAfterMs?: number },
  ) {
    super(message);
    this.name = "RegistryError";
    this.code = code;
    this.cause = options?.cause;
    this.retryAfterMs = options?.retryAfterMs;
  }
}

export function isRegistryError(err: unknown): err is RegistryError {
  return err instanceof RegistryError;
}

export function emptyMatchError(query: string): RegistryError {
  return new RegistryError(`No registry match for query: ${query}`, "EMPTY_MATCH");
}

/** Alias used by enrichment service. */
export const registryEmptyMatchError = emptyMatchError;

export function rateLimitError(retryAfterMs?: number): RegistryError {
  return new RegistryError("Registry API rate limit exceeded.", "RATE_LIMIT", {
    retryAfterMs,
  });
}

export function timeoutError(url: string): RegistryError {
  return new RegistryError(`Registry API request timed out: ${url}`, "TIMEOUT");
}

export function userQuotaExceededError(): RegistryError {
  return new RegistryError(
    "Registry enrichment quota exceeded for this user in this workspace.",
    "USER_QUOTA_EXCEEDED",
  );
}

export function apiError(message: string, cause?: unknown): RegistryError {
  return new RegistryError(message, "API_ERROR", { cause });
}

export function parseError(message: string, cause?: unknown): RegistryError {
  return new RegistryError(message, "PARSE_ERROR", { cause });
}

export function registryIntegrationDisabledError(): RegistryError {
  return new RegistryError(
    "French registry enrichment is disabled for this workspace.",
    "API_ERROR",
  );
}

/** Server action / UI error code when registry tables exist but PostgREST cache is stale. */
export const REGISTRY_SCHEMA_NOT_READY = "schema_not_ready";
