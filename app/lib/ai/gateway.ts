import { createGateway, type GatewayProvider } from "@ai-sdk/gateway";
import type { LanguageModel } from "ai";

/**
 * Vercel AI Gateway integration + rollout flag.
 *
 * `AI_GATEWAY_ENABLED=1` switches Pilot/blog/live-view model resolution from
 * per-provider API keys to Gateway slugs (`provider/model`). Turning the flag
 * off restores the legacy direct-provider path untouched (rollback).
 *
 * Auth: `AI_GATEWAY_API_KEY` (works everywhere, incl. cron) — on Vercel the
 * SDK can also use OIDC automatically when no key is set.
 */
export function isAiGatewayEnabled(): boolean {
  const flag = process.env.AI_GATEWAY_ENABLED?.trim().toLowerCase();
  return flag === "1" || flag === "true" || flag === "yes" || flag === "on";
}

export function getAiGatewayApiKey(): string | null {
  return process.env.AI_GATEWAY_API_KEY?.trim() || null;
}

let cachedProvider: GatewayProvider | null = null;

export function getGatewayProvider(): GatewayProvider {
  if (!cachedProvider) {
    const apiKey = getAiGatewayApiKey();
    cachedProvider = createGateway(apiKey ? { apiKey } : {});
  }
  return cachedProvider;
}

/**
 * Provider prompt caching for multi-step agent turns. Anthropic (and other
 * explicit-caching providers) only cache when the request carries cache
 * markers; implicit-caching providers (OpenAI, Google, DeepSeek) ignore it.
 */
export const GATEWAY_PROMPT_CACHING_PROVIDER_OPTIONS = {
  gateway: { caching: "auto" },
} as const;

/** Resolve a Gateway slug (`provider/model`) to an AI SDK language model. */
export function resolveGatewayLanguageModel(slug: string): LanguageModel {
  return getGatewayProvider()(slug);
}

/** Resolve a Gateway slug to an AI SDK image model (generateImage). */
export function resolveGatewayImageModel(slug: string) {
  return getGatewayProvider().imageModel(slug);
}
