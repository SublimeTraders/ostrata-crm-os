import { isAiGatewayEnabled } from "@/lib/ai/gateway";

export type BlogAiModelOption = {
  id: string;
  label: string;
  provider: "openai" | "google";
};

/**
 * Legacy direct-key image models — the fallback path when the Vercel AI
 * Gateway flag is off. Under the Gateway, blog images route through the
 * platform quality preset pools instead (see `lib/ai/quality-presets.ts`).
 */
export const BLOG_IMAGE_MODELS = [
  { id: "gpt-image-1", label: "GPT Image 1", provider: "openai" },
  { id: "gpt-image-1-mini", label: "GPT Image 1 Mini", provider: "openai" },
  { id: "gpt-image-1.5", label: "GPT Image 1.5", provider: "openai" },
  { id: "gpt-image-2", label: "GPT Image 2", provider: "openai" },
  {
    id: "gemini-2.5-flash-image-preview",
    label: "Gemini 2.5 Flash Image",
    provider: "google",
  },
  {
    id: "gemini-3.1-flash-image-preview",
    label: "Gemini 3.1 Flash Image",
    provider: "google",
  },
  {
    id: "gemini-3-pro-image-preview",
    label: "Gemini 3 Pro Image",
    provider: "google",
  },
] as const satisfies readonly BlogAiModelOption[];

export type BlogImageModelId = (typeof BLOG_IMAGE_MODELS)[number]["id"];

const IMAGE_MODEL_IDS = new Set<string>(BLOG_IMAGE_MODELS.map((m) => m.id));

export function isBlogImageModelId(value: string): value is BlogImageModelId {
  return IMAGE_MODEL_IDS.has(value);
}

export function getBlogImageModelOption(modelId: string): BlogAiModelOption | null {
  return BLOG_IMAGE_MODELS.find((m) => m.id === modelId) ?? null;
}

function providerReady(provider: "openai" | "google"): boolean {
  if (provider === "openai") return Boolean(process.env.OPENAI_API_KEY?.trim());
  return Boolean(process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim());
}

export function listConfiguredBlogImageModels(): BlogAiModelOption[] {
  return BLOG_IMAGE_MODELS.filter((m) => providerReady(m.provider));
}

export function hasBlogImageAiConfigured(): boolean {
  if (isAiGatewayEnabled()) return true;
  return listConfiguredBlogImageModels().length > 0;
}

export function resolveBlogImageModelId(
  preferred?: string | null,
): BlogImageModelId {
  const configured = listConfiguredBlogImageModels();
  if (configured.length === 0) {
    return "gpt-image-1";
  }
  if (preferred && isBlogImageModelId(preferred)) {
    const match = configured.find((m) => m.id === preferred);
    if (match) return match.id as BlogImageModelId;
  }
  const openaiFirst = configured.find((m) => m.provider === "openai");
  return (openaiFirst ?? configured[0]!).id as BlogImageModelId;
}
