import "server-only";

import { Composio } from "@composio/core";

import { getComposioApiKey } from "./env";

let composioSingleton: Composio | null = null;

export function getComposioClient(): Composio {
  if (!composioSingleton) {
    composioSingleton = new Composio({ apiKey: getComposioApiKey() });
  }
  return composioSingleton;
}
