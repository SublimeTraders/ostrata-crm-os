import { createHash } from "node:crypto";

export function createPkceChallenge(codeVerifier: string): string {
  return createHash("sha256").update(codeVerifier).digest("base64url");
}

export function verifyPkceChallenge(
  codeVerifier: string,
  codeChallenge: string,
  method: string,
): boolean {
  if (method !== "S256") {
    return false;
  }
  return createPkceChallenge(codeVerifier) === codeChallenge;
}
