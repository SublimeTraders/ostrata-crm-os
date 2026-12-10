import { fetch } from "undici";

import { apiError, parseError, rateLimitError, timeoutError } from "./errors";
import { acquireRegistryApiToken } from "./rate-limiter";

const DEFAULT_TIMEOUT_MS = 10_000;

type RegistryFetchInit = {
  method?: string;
  headers?: Record<string, string>;
  body?: string;
};

/** Shared JSON fetch for registry APIs with rate limiting and typed parsing. */
export async function registryFetchJson<T>(input: {
  url: string;
  init?: RegistryFetchInit;
  timeoutMs?: number;
  skipRateLimit?: boolean;
  parse: (json: unknown) => T;
}): Promise<T> {
  if (!input.skipRateLimit) {
    await acquireRegistryApiToken();
  }

  const controller = new AbortController();
  const timeoutMs = input.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(input.url, {
      method: input.init?.method,
      headers: {
        Accept: "application/json",
        ...(input.init?.headers ?? {}),
      },
      body: input.init?.body,
      signal: controller.signal,
    });

    if (response.status === 429) {
      const retryAfterHeader = response.headers.get("retry-after");
      const retryAfterMs = retryAfterHeader
        ? Number.parseInt(retryAfterHeader, 10) * 1000
        : undefined;
      throw rateLimitError(retryAfterMs);
    }

    if (!response.ok) {
      throw apiError(`Registry API returned HTTP ${response.status} for ${input.url}`);
    }

    const json: unknown = await response.json();
    try {
      return input.parse(json);
    } catch (err) {
      throw parseError(`Failed to parse registry API response from ${input.url}`, err);
    }
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw timeoutError(input.url);
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}
