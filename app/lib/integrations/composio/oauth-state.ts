import { randomUUID } from "node:crypto";

import {
  signIntegrationPayload,
  verifyIntegrationSignature,
} from "@/lib/integrations/token-crypto";

import {
  isComposioToolkit,
  type ComposioToolkit,
} from "./env";

const STATE_TTL_MS = 15 * 60 * 1000;

export type ComposioOAuthStatePayload = {
  toolkit: ComposioToolkit;
  organizationId: string;
  userId: string;
  nonce: string;
  exp: number;
};

export function createComposioOAuthState(
  input: Omit<ComposioOAuthStatePayload, "exp" | "nonce"> & { nonce?: string },
): string {
  const payload: ComposioOAuthStatePayload = {
    ...input,
    nonce: input.nonce ?? randomUUID(),
    exp: Date.now() + STATE_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url",
  );
  const signature = signIntegrationPayload(encoded);
  return `${encoded}.${signature}`;
}

export function parseComposioOAuthState(
  state: string | null,
): ComposioOAuthStatePayload | null {
  if (!state) return null;
  const dot = state.lastIndexOf(".");
  if (dot <= 0) return null;
  const encoded = state.slice(0, dot);
  const signature = state.slice(dot + 1);
  if (!verifyIntegrationSignature(encoded, signature)) {
    return null;
  }

  try {
    const payload = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8"),
    ) as ComposioOAuthStatePayload;
    if (
      !payload ||
      !isComposioToolkit(payload.toolkit) ||
      typeof payload.organizationId !== "string" ||
      typeof payload.userId !== "string" ||
      typeof payload.nonce !== "string" ||
      !payload.nonce ||
      typeof payload.exp !== "number"
    ) {
      return null;
    }
    if (Date.now() > payload.exp) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}
