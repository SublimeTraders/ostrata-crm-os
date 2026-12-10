import { generateText } from "ai";

import type { AppLocale } from "@/i18n/config";
import { formatPilotAiError } from "@/lib/ai/format-pilot-ai-error";
import { hasPilotAiConfigured } from "@/lib/ai/model-router";
import { resolvePresetLanguageModel } from "@/lib/ai/resolve-preset-model";
import { PILOT_AI_MODEL_DEFAULT } from "@/lib/ai/pilot-models";
import { markdownishToTipTap, repairMarkdownLeaksInTipTapDoc } from "@/lib/blog/render-body";
import type { BlogTipTapDoc } from "@/lib/blog/types";
import { PRODUCT_POSITIONING_FOR_SEO } from "@/lib/site/product-positioning";

export type BlogAiTextField =
  | "title"
  | "excerpt"
  | "seo_title"
  | "seo_description"
  | "og_title"
  | "og_description"
  | "slug"
  | "body"
  | "cover_alt";

const FIELD_SPECS: Record<
  Exclude<BlogAiTextField, "body">,
  { label: string; maxChars: number }
> = {
  title: { label: "post title", maxChars: 90 },
  excerpt: { label: "excerpt", maxChars: 220 },
  seo_title: { label: "SEO title", maxChars: 60 },
  seo_description: { label: "SEO description", maxChars: 160 },
  og_title: { label: "Open Graph title", maxChars: 70 },
  og_description: { label: "Open Graph description", maxChars: 200 },
  slug: { label: "URL slug", maxChars: 80 },
  cover_alt: { label: "cover image alt text", maxChars: 140 },
};

function languageRule(locale: AppLocale): string {
  return locale === "fr"
    ? "Write in French (fr-FR). Do not translate the brand name OSTRATA."
    : "Write in English. Do not alter the brand name OSTRATA.";
}

function systemPrompt(locale: AppLocale, task: string): string {
  return `You are a content strategist and editor for the OSTRATA marketing blog.
${languageRule(locale)}
Tone: precise, minimal, direct — not HubSpot-style bloat.
Only claim product capabilities that match the positioning below.
${task}

Product positioning:
${PRODUCT_POSITIONING_FOR_SEO}`;
}

async function runText(
  prompt: string,
  system: string,
  modelId?: string | null,
): Promise<string> {
  if (!hasPilotAiConfigured()) {
    throw new Error("Pilot AI is not configured on this deployment.");
  }
  // Blog is platform-admin only → platform default preset (no org scope).
  const { model } = await resolvePresetLanguageModel({
    tier: "standard",
    legacyModelId: modelId ?? PILOT_AI_MODEL_DEFAULT,
  });
  const { text } = await generateText({
    model,
    instructions: system,
    prompt,
  });
  return text.trim().replace(/^["']|["']$/g, "");
}

export async function improveBlogFieldWithAi(input: {
  locale: AppLocale;
  field: Exclude<BlogAiTextField, "body">;
  currentValue: string;
  context: {
    title?: string;
    excerpt?: string;
    topic?: string;
  };
  modelId?: string | null;
}): Promise<{ ok: true; value: string } | { ok: false; error: string }> {
  try {
    const spec = FIELD_SPECS[input.field];
    const value = await runText(
      [
        `Field: ${spec.label}`,
        `Current value: ${input.currentValue || "(empty)"}`,
        `Title: ${input.context.title ?? ""}`,
        `Excerpt: ${input.context.excerpt ?? ""}`,
        `Topic: ${input.context.topic ?? ""}`,
        `Return ONLY the improved ${spec.label} as plain text (~${spec.maxChars} chars).`,
      ].join("\n"),
      systemPrompt(
        input.locale,
        `Refine a single blog ${spec.label}. Return only the field value.`,
      ),
      input.modelId,
    );
    return { ok: true, value };
  } catch (error) {
    return { ok: false, error: formatPilotAiError(error) };
  }
}

export async function generateBlogBodyWithAi(input: {
  locale: AppLocale;
  title: string;
  excerpt?: string;
  topic?: string;
  outline?: string;
  keywords?: string[];
  modelId?: string | null;
}): Promise<{ ok: true; body_json: BlogTipTapDoc; markdown: string } | { ok: false; error: string }> {
  try {
    const markdown = await runText(
      [
        `Write a complete marketing blog article body.`,
        `Title: ${input.title}`,
        `Excerpt: ${input.excerpt ?? ""}`,
        `Topic: ${input.topic ?? input.title}`,
        `Outline: ${input.outline ?? "(none)"}`,
        `Keywords: ${(input.keywords ?? []).join(", ") || "(none)"}`,
        `Use Markdown with ## / ### headings only (no ####), short paragraphs, and bullet lists where useful.`,
        `Use **bold** and *italic* for emphasis — do not leave raw formatting undecorated.`,
        `Do not include the title as an H1. Aim for 700–1200 words equivalent in structure (keep concise).`,
        `Return ONLY markdown.`,
      ].join("\n"),
      systemPrompt(input.locale, "Write a full blog article body in Markdown."),
      input.modelId,
    );
    return { ok: true, body_json: repairMarkdownLeaksInTipTapDoc(markdownishToTipTap(markdown)), markdown };
  } catch (error) {
    return { ok: false, error: formatPilotAiError(error) };
  }
}

export async function translateBlogContentWithAi(input: {
  fromLocale: AppLocale;
  toLocale: AppLocale;
  title: string;
  excerpt: string;
  bodyMarkdownOrPlain: string;
  seo_title?: string;
  seo_description?: string;
  modelId?: string | null;
}): Promise<
  | {
      ok: true;
      title: string;
      excerpt: string;
      body_json: BlogTipTapDoc;
      seo_title: string;
      seo_description: string;
    }
  | { ok: false; error: string }
> {
  try {
    const raw = await runText(
      [
        `Translate and localize the following blog post from ${input.fromLocale} to ${input.toLocale}.`,
        `Keep OSTRATA untranslated. Adapt idioms naturally.`,
        `Return strict JSON with keys: title, excerpt, body_markdown, seo_title, seo_description.`,
        `body_markdown MUST be real Markdown with newlines: use ## / ### headings (never ####), --- for rules, - or 1. for lists, and **bold** for emphasis.`,
        `Do not put Markdown markers inside a single plain paragraph — each heading/list item/rule must be on its own line.`,
        `Title: ${input.title}`,
        `Excerpt: ${input.excerpt}`,
        `SEO title: ${input.seo_title ?? ""}`,
        `SEO description: ${input.seo_description ?? ""}`,
        `Body (Markdown):`,
        input.bodyMarkdownOrPlain,
      ].join("\n"),
      systemPrompt(
        input.toLocale,
        "Translate blog content. Return ONLY valid JSON, no markdown fences.",
      ),
      input.modelId,
    );

    const jsonStart = raw.indexOf("{");
    const jsonEnd = raw.lastIndexOf("}");
    if (jsonStart < 0 || jsonEnd < 0) {
      return { ok: false, error: "AI translation did not return JSON." };
    }
    const parsed = JSON.parse(raw.slice(jsonStart, jsonEnd + 1)) as Record<string, unknown>;
    const bodyMarkdown =
      typeof parsed.body_markdown === "string" ? parsed.body_markdown : input.bodyMarkdownOrPlain;
    return {
      ok: true,
      title: typeof parsed.title === "string" ? parsed.title : input.title,
      excerpt: typeof parsed.excerpt === "string" ? parsed.excerpt : input.excerpt,
      body_json: repairMarkdownLeaksInTipTapDoc(markdownishToTipTap(bodyMarkdown)),
      seo_title: typeof parsed.seo_title === "string" ? parsed.seo_title : input.seo_title ?? "",
      seo_description:
        typeof parsed.seo_description === "string"
          ? parsed.seo_description
          : input.seo_description ?? "",
    };
  } catch (error) {
    return { ok: false, error: formatPilotAiError(error) };
  }
}

export async function rewriteBlogSelectionWithAi(input: {
  locale: AppLocale;
  selectedText: string;
  instructions: string;
  title?: string;
  modelId?: string | null;
}): Promise<{ ok: true; text: string } | { ok: false; error: string }> {
  try {
    const selected = input.selectedText.trim();
    const instructions = input.instructions.trim();
    if (!selected) return { ok: false, error: "Select some text to rewrite." };
    if (!instructions) return { ok: false, error: "Add rewrite instructions." };

    const text = await runText(
      [
        `Rewrite ONLY the selected passage according to the instructions.`,
        `Keep roughly the same length unless the instructions say otherwise.`,
        `Return plain text only — no markdown fences, no heading markers, no surrounding quotes.`,
        `You may use **bold** or *italic* if emphasis is needed.`,
        `Article title (context): ${input.title ?? ""}`,
        `Instructions: ${instructions}`,
        `Selected text:`,
        selected,
      ].join("\n"),
      systemPrompt(
        input.locale,
        "Rewrite a selected blog passage. Return only the rewritten passage.",
      ),
      input.modelId,
    );
    return { ok: true, text };
  } catch (error) {
    return { ok: false, error: formatPilotAiError(error) };
  }
}

export async function rewriteBlogArticleWithAi(input: {
  locale: AppLocale;
  title: string;
  excerpt?: string;
  bodyPlain: string;
  instructions: string;
  modelId?: string | null;
}): Promise<{ ok: true; body_json: BlogTipTapDoc } | { ok: false; error: string }> {
  try {
    const instructions = input.instructions.trim();
    if (!instructions) return { ok: false, error: "Add rewrite instructions." };
    if (!input.bodyPlain.trim()) return { ok: false, error: "Article body is empty." };

    const markdown = await runText(
      [
        `Rewrite the full blog article body according to the instructions.`,
        `Keep OSTRATA product claims accurate. Do not invent features.`,
        `Use Markdown with ## / ### headings only (never ####), short paragraphs, lists, **bold** where useful.`,
        `Do not include the title as an H1.`,
        `Return ONLY markdown for the body.`,
        `Title: ${input.title}`,
        `Excerpt: ${input.excerpt ?? ""}`,
        `Instructions: ${instructions}`,
        `Current body:`,
        input.bodyPlain,
      ].join("\n"),
      systemPrompt(input.locale, "Rewrite a full marketing blog article body in Markdown."),
      input.modelId,
    );
    return { ok: true, body_json: repairMarkdownLeaksInTipTapDoc(markdownishToTipTap(markdown)) };
  } catch (error) {
    return { ok: false, error: formatPilotAiError(error) };
  }
}

export async function generateFullBlogDraftWithAi(input: {
  locale: AppLocale;
  topic: string;
  keywords?: string[];
  outline?: string;
  tone?: string;
  modelId?: string | null;
}): Promise<
  | {
      ok: true;
      title: string;
      excerpt: string;
      slug: string;
      body_json: BlogTipTapDoc;
      seo_title: string;
      seo_description: string;
      og_title: string;
      og_description: string;
    }
  | { ok: false; error: string }
> {
  try {
    const raw = await runText(
      [
        `Create a complete blog post draft as JSON with keys:`,
        `title, excerpt, slug, body_markdown, seo_title, seo_description, og_title, og_description.`,
        `Topic: ${input.topic}`,
        `Keywords: ${(input.keywords ?? []).join(", ") || "(none)"}`,
        `Outline: ${input.outline ?? "(none)"}`,
        `Tone: ${input.tone ?? "precise and direct"}`,
        `body_markdown must use ## / ### headings (never ####), **bold**, lists, and short paragraphs.`,
        `Slug must be lowercase kebab-case ASCII.`,
        `Return ONLY JSON.`,
      ].join("\n"),
      systemPrompt(input.locale, "Generate a full marketing blog draft."),
      input.modelId,
    );
    const jsonStart = raw.indexOf("{");
    const jsonEnd = raw.lastIndexOf("}");
    if (jsonStart < 0 || jsonEnd < 0) {
      return { ok: false, error: "AI draft did not return JSON." };
    }
    const parsed = JSON.parse(raw.slice(jsonStart, jsonEnd + 1)) as Record<string, unknown>;
    const bodyMarkdown = typeof parsed.body_markdown === "string" ? parsed.body_markdown : "";
    if (!bodyMarkdown) {
      return { ok: false, error: "AI draft missing body_markdown." };
    }
    return {
      ok: true,
      title: String(parsed.title ?? input.topic),
      excerpt: String(parsed.excerpt ?? ""),
      slug: String(parsed.slug ?? input.topic),
      body_json: repairMarkdownLeaksInTipTapDoc(markdownishToTipTap(bodyMarkdown)),
      seo_title: String(parsed.seo_title ?? parsed.title ?? input.topic),
      seo_description: String(parsed.seo_description ?? parsed.excerpt ?? ""),
      og_title: String(parsed.og_title ?? parsed.title ?? input.topic),
      og_description: String(parsed.og_description ?? parsed.excerpt ?? ""),
    };
  } catch (error) {
    return { ok: false, error: formatPilotAiError(error) };
  }
}
