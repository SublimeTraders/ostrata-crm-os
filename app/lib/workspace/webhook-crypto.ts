import { createHash, createHmac, randomBytes } from "node:crypto";

export function generateWebhookSecret(bytes = 24): string {
  return randomBytes(bytes).toString("base64url");
}

export function hashWebhookToken(secret: string): string {
  return createHash("sha256").update(secret, "utf8").digest("hex");
}

export function webhookTokenDisplayPrefix(secret: string, length = 12): string {
  return secret.slice(0, length);
}

export function signWebhookPayloadHmac(secret: string, rawBody: string): string {
  return createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");
}

export function buildBasicAuthHeader(username: string, password: string): string {
  const encoded = Buffer.from(`${username}:${password}`, "utf8").toString("base64");
  return `Basic ${encoded}`;
}
