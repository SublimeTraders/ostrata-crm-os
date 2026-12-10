import { anthropic } from "@ai-sdk/anthropic";
import { google } from "@ai-sdk/google";
import { openai } from "@ai-sdk/openai";
import type { LanguageModel } from "ai";

import {
  getPilotAiConfiguredProviders,
  hasPilotAiConfigured,
} from "@/lib/ai/pilot-ai-config";
import {
  getPilotProviderForModel,
  normalizePilotAiModelId,
  PILOT_AI_MODEL_DEFAULT,
  type PilotAiProviderId,
} from "@/lib/ai/pilot-models";
import { createQwenLanguageModel, getQwenApiKey } from "@/lib/ai/qwen-client";

export { getPilotAiConfiguredProviders, hasPilotAiConfigured };

const ANTHROPIC_MODEL_ALIASES: Record<string, string> = {
  "claude-haiku-4-5": "claude-haiku-4-5-20251001",
  "claude-sonnet-4-6": "claude-sonnet-4-6-20250514",
  "claude-opus-4-6": "claude-opus-4-6",
  "claude-opus-5": "claude-opus-5",
  "claude-fable-5": "claude-fable-5",
};

const OPENAI_MODEL_ALIASES: Record<string, string> = {
  "gpt-4o-mini": "gpt-4o-mini",
  "gpt-4o": "gpt-4o",
  "gpt-4.1": "gpt-4.1",
  "gpt-4.1-mini": "gpt-4.1-mini",
  "gpt-5.2": "gpt-5.2",
  "gpt-5-nano": "gpt-5-nano",
  "gpt-5-mini": "gpt-5-mini",
  "gpt-5.4-mini": "gpt-5.4-mini",
  "gpt-5.6-luna": "gpt-5.6-luna",
  "gpt-5.6-terra": "gpt-5.6-terra",
  "gpt-5.6-sol": "gpt-5.6-sol",
};

const GOOGLE_MODEL_ALIASES: Record<string, string> = {
  "gemini-2.5-flash": "gemini-2.5-flash",
  "gemini-2.5-flash-lite": "gemini-2.5-flash-lite",
  "gemini-2.5-pro": "gemini-2.5-pro",
  "gemini-3-flash-preview": "gemini-3-flash-preview",
  "gemini-3.1-flash-lite": "gemini-3.1-flash-lite",
  "gemini-3.1-pro-preview": "gemini-3.1-pro-preview",
  "gemini-3.5-flash": "gemini-3.5-flash",
  "gemini-3.5-flash-lite": "gemini-3.5-flash-lite",
  "gemini-3.6-flash": "gemini-3.6-flash",
};

const QWEN_MODEL_ALIASES: Record<string, string> = {
  "qwen3.6-flash": "qwen3.6-flash",
  "qwen3.6-plus": "qwen3.6-plus",
  "qwen3.7-max": "qwen3.7-max",
  // Legacy ids stored before Jul 2026 Qwen retirement (mapped at API boundary).
  "qwen-flash": "qwen3.6-flash",
  "qwen-plus": "qwen3.6-plus",
  "qwen-max": "qwen3.7-max",
  "qwen-turbo": "qwen3.6-flash",
};

const QWEN_FALLBACK_MODEL = "qwen3.6-flash";

function resolveOpenAi(modelId: string): LanguageModel {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("OPENAI_API_KEY is not configured.");
  }
  const resolved = OPENAI_MODEL_ALIASES[modelId] ?? modelId;
  return openai(resolved);
}

function resolveAnthropic(modelId: string): LanguageModel {
  const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("ANTHROPIC_API_KEY is not configured.");
  }
  const resolved = ANTHROPIC_MODEL_ALIASES[modelId] ?? modelId;
  return anthropic(resolved);
}

function resolveGoogle(modelId: string): LanguageModel {
  const apiKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("GOOGLE_GENERATIVE_AI_API_KEY is not configured.");
  }
  const resolved = GOOGLE_MODEL_ALIASES[modelId] ?? modelId;
  return google(resolved);
}

function resolveQwen(modelId: string): LanguageModel {
  const resolved = QWEN_MODEL_ALIASES[modelId] ?? modelId;
  return createQwenLanguageModel(resolved);
}

function resolveConfiguredDefaultModel(): LanguageModel | null {
  const provider = getPilotProviderForModel(PILOT_AI_MODEL_DEFAULT);
  if (provider === "qwen" && getQwenApiKey()) {
    return resolveQwen(PILOT_AI_MODEL_DEFAULT);
  }
  if (provider === "openai" && process.env.OPENAI_API_KEY?.trim()) {
    return resolveOpenAi(PILOT_AI_MODEL_DEFAULT);
  }
  if (provider === "google" && process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim()) {
    return resolveGoogle(PILOT_AI_MODEL_DEFAULT);
  }
  if (provider === "anthropic" && process.env.ANTHROPIC_API_KEY?.trim()) {
    return resolveAnthropic(PILOT_AI_MODEL_DEFAULT);
  }
  return null;
}

function fallbackWhenProviderMissing(
  configured: string,
  requiredEnv: string,
  providerLabel: string,
): LanguageModel | null {
  const defaultModel = resolveConfiguredDefaultModel();
  if (defaultModel) {
    console.warn(
      `[pilot] Org model "${configured}" requires ${providerLabel}; falling back to ${PILOT_AI_MODEL_DEFAULT}.`,
    );
    return defaultModel;
  }
  const googleKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim();
  if (googleKey) {
    console.warn(
      `[pilot] Org model "${configured}" requires ${providerLabel}; falling back to gemini-3.5-flash-lite (Google).`,
    );
    return resolveGoogle("gemini-3.5-flash-lite");
  }
  const anthropicKey = process.env.ANTHROPIC_API_KEY?.trim();
  if (anthropicKey) {
    console.warn(
      `[pilot] Org model "${configured}" requires ${providerLabel}; falling back to claude-haiku-4-5 (Anthropic).`,
    );
    return resolveAnthropic("claude-haiku-4-5");
  }
  if (getQwenApiKey()) {
    console.warn(
      `[pilot] Org model "${configured}" requires ${providerLabel}; falling back to ${QWEN_FALLBACK_MODEL} (Qwen).`,
    );
    return resolveQwen(QWEN_FALLBACK_MODEL);
  }
  const openaiKey = process.env.OPENAI_API_KEY?.trim();
  if (openaiKey) {
    console.warn(
      `[pilot] Org model "${configured}" requires ${providerLabel}; falling back to gpt-4o-mini (OpenAI).`,
    );
    return resolveOpenAi("gpt-4o-mini");
  }
  console.error(
    `[pilot] ${requiredEnv} is not configured and no other AI provider key is available.`,
  );
  return null;
}

function isProviderConfigured(provider: PilotAiProviderId): boolean {
  return getPilotAiConfiguredProviders().includes(provider);
}

export function resolvePilotLanguageModel(
  modelId: string | null | undefined,
): LanguageModel {
  const configured = normalizePilotAiModelId(modelId?.trim() || PILOT_AI_MODEL_DEFAULT);
  const provider = getPilotProviderForModel(configured);

  if (provider === "openai") {
    const openAiKey = process.env.OPENAI_API_KEY?.trim();
    if (!openAiKey) {
      const fallback = fallbackWhenProviderMissing(
        configured,
        "OPENAI_API_KEY",
        "OpenAI",
      );
      if (fallback) return fallback;
      throw new Error(
        "OPENAI_API_KEY is not configured. Set another provider key or assign a different model in platform admin.",
      );
    }
    return resolveOpenAi(configured);
  }

  if (provider === "anthropic") {
    const anthropicKey = process.env.ANTHROPIC_API_KEY?.trim();
    if (!anthropicKey) {
      const fallback = fallbackWhenProviderMissing(
        configured,
        "ANTHROPIC_API_KEY",
        "Anthropic",
      );
      if (fallback) return fallback;
      throw new Error(
        "ANTHROPIC_API_KEY is not configured. Set another provider key or assign a different model in platform admin.",
      );
    }
    return resolveAnthropic(configured);
  }

  if (provider === "google") {
    const googleKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim();
    if (!googleKey) {
      const fallback = fallbackWhenProviderMissing(
        configured,
        "GOOGLE_GENERATIVE_AI_API_KEY",
        "Google",
      );
      if (fallback) return fallback;
      throw new Error(
        "GOOGLE_GENERATIVE_AI_API_KEY is not configured. Set another provider key or assign a different model in platform admin.",
      );
    }
    return resolveGoogle(configured);
  }

  if (provider === "qwen") {
    if (!getQwenApiKey()) {
      const fallback = fallbackWhenProviderMissing(
        configured,
        "DASHSCOPE_API_KEY",
        "Qwen",
      );
      if (fallback) return fallback;
      throw new Error(
        "DASHSCOPE_API_KEY is not configured. Set another provider key or assign a different model in platform admin.",
      );
    }
    return resolveQwen(configured);
  }

  const defaultModel = resolveConfiguredDefaultModel();
  if (defaultModel) return defaultModel;

  if (isProviderConfigured("qwen")) {
    return resolveQwen(QWEN_FALLBACK_MODEL);
  }
  if (isProviderConfigured("openai")) {
    return resolveOpenAi("gpt-4o-mini");
  }
  if (isProviderConfigured("google")) {
    return resolveGoogle("gemini-2.5-flash");
  }
  if (isProviderConfigured("anthropic")) {
    return resolveAnthropic("claude-haiku-4-5");
  }

  throw new Error(
    "No AI provider API key is configured (OPENAI_API_KEY, ANTHROPIC_API_KEY, GOOGLE_GENERATIVE_AI_API_KEY, or DASHSCOPE_API_KEY).",
  );
}
