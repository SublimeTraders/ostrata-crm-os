import { fetch } from "undici";

import { apiError, parseError, rateLimitError, timeoutError } from "./errors";
import { acquireRegistryApiToken } from "./rate-limiter";
import { viesCheckResponseSchema, type ViesCheckResponse } from "./types";

export const VIES_CHECK_URL =
  "https://ec.europa.eu/taxation_customs/vies/rest-api/check-vat-number";

const DEFAULT_TIMEOUT_MS = 10_000;

/** Normalize a SIREN to 9 digits or return null when invalid. */
export function normalizeSiren(siren: string | null | undefined): string | null {
  const digits = siren?.replace(/\D/g, "") ?? "";
  if (digits.length !== 9) return null;
  return digits;
}

/**
 * Compute the FR VAT check key for a SIREN.
 * Formula: key = (12 + 3 * (SIREN mod 97)) mod 97, zero-padded to 2 digits.
 */
export function computeFrVatKeyFromSiren(siren: string): string | null {
  const normalized = normalizeSiren(siren);
  if (!normalized) return null;

  const sirenNumber = Number.parseInt(normalized, 10);
  if (!Number.isFinite(sirenNumber)) return null;

  const key = (12 + 3 * (sirenNumber % 97)) % 97;
  return String(key).padStart(2, "0");
}

/** Derive a French VAT number (`FR` + key + SIREN) from a SIREN. */
export function deriveFrVatFromSiren(siren: string | null | undefined): string | null {
  const normalized = normalizeSiren(siren);
  if (!normalized) return null;

  const key = computeFrVatKeyFromSiren(normalized);
  if (!key) return null;

  return `FR${key}${normalized}`;
}

export type ViesValidationResult = {
  valid: boolean;
  countryCode: string;
  vatNumber: string;
  name?: string | null;
  address?: string | null;
  requestDate?: string;
};

function parseVatInput(vatNumber: string | null | undefined): {
  countryCode: string;
  vatNumber: string;
} | null {
  const trimmed = vatNumber?.trim().toUpperCase();
  if (!trimmed) return null;

  const compact = trimmed.replace(/\s+/g, "");
  const match = /^([A-Z]{2})([A-Z0-9]+)$/.exec(compact);
  if (!match) return null;

  return {
    countryCode: match[1]!,
    vatNumber: match[2]!,
  };
}

/**
 * Validate a VAT number via the EU VIES REST API.
 * Best-effort: never throws; returns null on failure or invalid input.
 */
export async function validateVatNumber(
  vatNumber: string | null | undefined,
  options?: { timeoutMs?: number; skipRateLimit?: boolean },
): Promise<ViesValidationResult | null> {
  const parsed = parseVatInput(vatNumber);
  if (!parsed) return null;

  try {
    if (!options?.skipRateLimit) {
      await acquireRegistryApiToken({ maxWaitMs: 2_000 });
    }

    const controller = new AbortController();
    const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    const timeout = setTimeout(() => controller.abort(), timeoutMs);

    let response;
    try {
      response = await fetch(VIES_CHECK_URL, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          countryCode: parsed.countryCode,
          vatNumber: parsed.vatNumber,
        }),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeout);
    }

    if (!response.ok) {
      return null;
    }

    const json: unknown = await response.json();
    const parsedResponse: ViesCheckResponse = viesCheckResponseSchema.parse(json);

    return {
      valid: parsedResponse.valid === true,
      countryCode: parsedResponse.countryCode ?? parsed.countryCode,
      vatNumber: parsedResponse.vatNumber ?? parsed.vatNumber,
      name: parsedResponse.name ?? null,
      address: parsedResponse.address ?? null,
      requestDate: parsedResponse.requestDate,
    };
  } catch {
    return null;
  }
}
