import type { PilotAiProviderId } from "@/lib/ai/pilot-models";

/** Providers with a server API key set (for platform admin hints). */
export function getPilotAiConfiguredProviders(): PilotAiProviderId[] {
  const configured: PilotAiProviderId[] = [];
  if (process.env.OPENAI_API_KEY?.trim()) configured.push("openai");
  if (process.env.ANTHROPIC_API_KEY?.trim()) configured.push("anthropic");
  if (process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim()) configured.push("google");
  if (process.env.DASHSCOPE_API_KEY?.trim()) configured.push("qwen");
  return configured;
}

/** True when routing goes through the Vercel AI Gateway (flag + auth). */
export function isPilotAiGatewayConfigured(): boolean {
  const flag = process.env.AI_GATEWAY_ENABLED?.trim().toLowerCase();
  const enabled = flag === "1" || flag === "true" || flag === "yes" || flag === "on";
  if (!enabled) return false;
  // Static key or Vercel OIDC (present on Vercel deployments).
  return Boolean(
    process.env.AI_GATEWAY_API_KEY?.trim() || process.env.VERCEL_OIDC_TOKEN || process.env.VERCEL,
  );
}

export function hasPilotAiConfigured(): boolean {
  return isPilotAiGatewayConfigured() || getPilotAiConfiguredProviders().length > 0;
}
