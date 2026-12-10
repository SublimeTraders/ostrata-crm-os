import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import { generateImage, generateText } from "ai";
import type { SupabaseClient } from "@supabase/supabase-js";

import {
  isAiGatewayEnabled,
  resolveGatewayImageModel,
  resolveGatewayLanguageModel,
} from "@/lib/ai/gateway";
import { PRESET_IMAGE_POOLS } from "@/lib/ai/quality-presets";
import { getPlatformAiQualityPreset } from "@/lib/ai/resolve-quality-preset";
import { improveBlogFieldWithAi } from "@/lib/blog/ai-text";
import {
  getBlogImageModelOption,
  hasBlogImageAiConfigured,
  resolveBlogImageModelId,
  type BlogImageModelId,
} from "@/lib/blog/ai-models";
import {
  blogCoverStoragePath,
  blogInlineStoragePath,
  extensionFromMime,
  uploadBlogMedia,
} from "@/lib/blog/storage";
import type { AppLocale } from "@/i18n/config";

export { hasBlogImageAiConfigured };

const BLOG_IMAGE_STYLE = `OSTRATA brand visual: abstract modern B2B SaaS, clean composition, soft depth, cool neutral palette with a single sharp accent, no text overlays, no logos, no fake competitor product UI, no photorealistic identifiable people unless the brief explicitly asks for anonymous silhouettes.`;

type AspectRatio = "16:9" | "4:3" | "1:1";

function buildImagePrompt(userPrompt: string): string {
  return `${BLOG_IMAGE_STYLE}\n\nScene: ${userPrompt.trim()}`;
}

function openaiSizeForAspect(aspectRatio: AspectRatio): `${number}x${number}` {
  if (aspectRatio === "16:9") return "1536x1024";
  if (aspectRatio === "4:3") return "1024x1024";
  return "1024x1024";
}

async function generateWithOpenAi(
  modelId: BlogImageModelId,
  prompt: string,
  aspectRatio: AspectRatio,
): Promise<{ bytes: Uint8Array; mimeType: string }> {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("OPENAI_API_KEY is not configured for image generation.");
  }
  const openai = createOpenAI({ apiKey });
  const result = await generateImage({
    model: openai.image(modelId),
    prompt: buildImagePrompt(prompt),
    size: openaiSizeForAspect(aspectRatio),
    n: 1,
  });
  const image = result.image;
  if (!image?.uint8Array) {
    throw new Error("OpenAI image generation returned no image bytes.");
  }
  return {
    bytes: image.uint8Array,
    mimeType: image.mediaType || "image/png",
  };
}

async function generateWithGemini(
  modelId: BlogImageModelId,
  prompt: string,
  aspectRatio: AspectRatio,
): Promise<{ bytes: Uint8Array; mimeType: string }> {
  const apiKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("GOOGLE_GENERATIVE_AI_API_KEY is not configured for image generation.");
  }
  const google = createGoogleGenerativeAI({ apiKey });
  const result = await generateText({
    model: google(modelId),
    prompt: buildImagePrompt(prompt),
    providerOptions: {
      google: {
        responseModalities: ["TEXT", "IMAGE"],
        imageConfig: { aspectRatio },
      },
    },
  });

  const file = result.files?.find((f) => f.mediaType?.startsWith("image/"));
  if (!file?.uint8Array) {
    throw new Error(
      "Gemini returned no image. Try another image model (GPT Image) or rephrase the prompt.",
    );
  }
  return {
    bytes: file.uint8Array,
    mimeType: file.mediaType || "image/png",
  };
}

/**
 * Gateway path: try the platform preset's image pool in order (failover).
 * `kind: "image"` → dedicated image model; `kind: "language"` → Gemini
 * image-output language model (image arrives in `result.files`).
 */
async function generateImageBytesViaGateway(
  prompt: string,
  aspectRatio: AspectRatio,
): Promise<{ bytes: Uint8Array; mimeType: string; modelId: string }> {
  const preset = await getPlatformAiQualityPreset();
  const pool = PRESET_IMAGE_POOLS[preset];
  let lastError: unknown = null;

  for (const entry of pool) {
    try {
      if (entry.kind === "image") {
        const result = await generateImage({
          model: resolveGatewayImageModel(entry.slug),
          prompt: buildImagePrompt(prompt),
          aspectRatio,
          n: 1,
        });
        const image = result.image;
        if (!image?.uint8Array) {
          throw new Error("Gateway image generation returned no image bytes.");
        }
        return {
          bytes: image.uint8Array,
          mimeType: image.mediaType || "image/png",
          modelId: entry.slug,
        };
      }

      const result = await generateText({
        model: resolveGatewayLanguageModel(entry.slug),
        prompt: buildImagePrompt(prompt),
        providerOptions: {
          google: {
            responseModalities: ["TEXT", "IMAGE"],
            imageConfig: { aspectRatio },
          },
        },
      });
      const file = result.files?.find((f) => f.mediaType?.startsWith("image/"));
      if (!file?.uint8Array) {
        throw new Error("Gateway language model returned no image.");
      }
      return {
        bytes: file.uint8Array,
        mimeType: file.mediaType || "image/png",
        modelId: entry.slug,
      };
    } catch (error) {
      console.warn(
        `[blog-ai-images] gateway image model ${entry.slug} failed, trying next in pool`,
        error,
      );
      lastError = error;
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("All gateway image models in the preset pool failed.");
}

async function generateImageBytes(
  prompt: string,
  aspectRatio: AspectRatio,
  modelId?: string | null,
): Promise<{ bytes: Uint8Array; mimeType: string; modelId: string }> {
  if (isAiGatewayEnabled()) {
    return generateImageBytesViaGateway(prompt, aspectRatio);
  }

  const resolved = resolveBlogImageModelId(modelId);
  const option = getBlogImageModelOption(resolved);
  if (!option) {
    throw new Error(`Unknown image model: ${resolved}`);
  }
  if (!hasBlogImageAiConfigured()) {
    throw new Error(
      "No image model is configured. Set OPENAI_API_KEY and/or GOOGLE_GENERATIVE_AI_API_KEY.",
    );
  }

  const generated =
    option.provider === "openai"
      ? await generateWithOpenAi(resolved, prompt, aspectRatio)
      : await generateWithGemini(resolved, prompt, aspectRatio);

  return { ...generated, modelId: resolved };
}

export async function generateAndUploadBlogCover(params: {
  supabase: SupabaseClient;
  postId: string;
  prompt: string;
  locale?: AppLocale;
  modelId?: string | null;
  textModelId?: string | null;
}): Promise<
  | { ok: true; path: string; url: string; alt_en: string; alt_fr: string }
  | { ok: false; error: string }
> {
  try {
    if (!hasBlogImageAiConfigured()) {
      return {
        ok: false,
        error:
          "No image model configured. Set OPENAI_API_KEY (GPT Image) or GOOGLE_GENERATIVE_AI_API_KEY (Gemini).",
      };
    }
    const { bytes, mimeType } = await generateImageBytes(
      params.prompt,
      "16:9",
      params.modelId,
    );
    const path = blogCoverStoragePath(params.postId, extensionFromMime(mimeType));
    const uploaded = await uploadBlogMedia({
      supabase: params.supabase,
      path,
      bytes,
      contentType: mimeType,
    });
    if (!uploaded.ok) return uploaded;

    const altEn = await improveBlogFieldWithAi({
      locale: "en",
      field: "cover_alt",
      currentValue: "",
      context: { topic: params.prompt },
      modelId: params.textModelId,
    });
    const altFr = await improveBlogFieldWithAi({
      locale: "fr",
      field: "cover_alt",
      currentValue: "",
      context: { topic: params.prompt },
      modelId: params.textModelId,
    });

    return {
      ok: true,
      path: uploaded.path,
      url: uploaded.url,
      alt_en: altEn.ok ? altEn.value : "Blog cover image",
      alt_fr: altFr.ok ? altFr.value : "Image de couverture du blog",
    };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Cover image generation failed.",
    };
  }
}

export async function generateAndUploadBlogInlineImage(params: {
  supabase: SupabaseClient;
  postId: string;
  prompt: string;
  locale?: AppLocale;
  modelId?: string | null;
  textModelId?: string | null;
}): Promise<{ ok: true; path: string; url: string; alt: string } | { ok: false; error: string }> {
  try {
    if (!hasBlogImageAiConfigured()) {
      return {
        ok: false,
        error:
          "No image model configured. Set OPENAI_API_KEY (GPT Image) or GOOGLE_GENERATIVE_AI_API_KEY (Gemini).",
      };
    }
    const { bytes, mimeType } = await generateImageBytes(
      params.prompt,
      "4:3",
      params.modelId,
    );
    const path = blogInlineStoragePath(params.postId, extensionFromMime(mimeType));
    const uploaded = await uploadBlogMedia({
      supabase: params.supabase,
      path,
      bytes,
      contentType: mimeType,
    });
    if (!uploaded.ok) return uploaded;

    const locale = params.locale ?? "en";
    const alt = await improveBlogFieldWithAi({
      locale,
      field: "cover_alt",
      currentValue: "",
      context: { topic: params.prompt },
      modelId: params.textModelId,
    });

    return {
      ok: true,
      path: uploaded.path,
      url: uploaded.url,
      alt: alt.ok ? alt.value : params.prompt.slice(0, 120),
    };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Inline image generation failed.",
    };
  }
}
