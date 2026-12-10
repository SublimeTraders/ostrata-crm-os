import type { SupabaseClient } from "@supabase/supabase-js";

import type { AppLocale } from "@/i18n/config";
import { generateAndUploadBlogCover, generateAndUploadBlogInlineImage } from "@/lib/blog/ai-images";
import { generateFullBlogDraftWithAi } from "@/lib/blog/ai-text";
import {
  claimDueAiSchedules,
  completeAiSchedule,
  createBlogPost,
  ensureUniqueSlug,
  listDueScheduledPosts,
  listExistingSlugs,
  publishDuePost,
  updateBlogPost,
} from "@/lib/blog/db";
import { insertImagesIntoDoc } from "@/lib/blog/render-body";
import type { BlogAiSchedule } from "@/lib/blog/types";

export type ProcessAiScheduleResult = {
  ok: boolean;
  postId: string | null;
  error: string | null;
};

export async function processOneAiSchedule(
  supabase: SupabaseClient,
  schedule: BlogAiSchedule,
): Promise<ProcessAiScheduleResult> {
  try {
    const brief = schedule.brief;
    const locales: AppLocale[] =
      brief.locales && brief.locales.length > 0 ? brief.locales : ["en", "fr"];

    const translations = [];
    for (const locale of locales) {
      const draft = await generateFullBlogDraftWithAi({
        locale,
        topic: brief.topic,
        keywords: brief.keywords,
        outline: brief.outline,
        tone: brief.tone,
      });
      if (!draft.ok) {
        throw new Error(`${locale}: ${draft.error}`);
      }
      const existing = await listExistingSlugs(supabase, locale);
      translations.push({
        locale,
        slug: ensureUniqueSlug(draft.slug || draft.title, existing),
        title: draft.title,
        excerpt: draft.excerpt,
        body_json: draft.body_json,
        seo_title: draft.seo_title,
        seo_description: draft.seo_description,
        og_title: draft.og_title,
        og_description: draft.og_description,
      });
    }

    const autoPublish = brief.auto_publish === true;
    const post = await createBlogPost(supabase, {
      authorUserId: schedule.created_by,
      status: "draft",
      category_id: brief.category_id ?? null,
      tag_ids: brief.tag_ids ?? [],
      source: "ai_generated",
      translations,
    });

    let imageError: string | null = null;
    let workingTranslations = post.translations;
    const primary = locales[0] ?? "en";

    if (brief.generate_cover !== false) {
      const cover = await generateAndUploadBlogCover({
        supabase,
        postId: post.id,
        prompt: `${brief.topic}. Editorial header image for a SaaS CRM blog.`,
      });
      if (cover.ok) {
        await updateBlogPost(supabase, post.id, {
          cover_storage_path: cover.path,
          cover_alt_en: cover.alt_en,
          cover_alt_fr: cover.alt_fr,
        });
      } else {
        imageError = cover.error;
      }
    }

    const inlineCount = Math.max(0, Math.min(3, brief.inline_image_count ?? 0));
    if (inlineCount > 0) {
      const images: Array<{ src: string; alt: string }> = [];
      for (let i = 0; i < inlineCount; i += 1) {
        const inline = await generateAndUploadBlogInlineImage({
          supabase,
          postId: post.id,
          prompt: `${brief.topic} — illustration ${i + 1}. Abstract tech metaphor.`,
          locale: primary,
        });
        if (inline.ok) {
          images.push({ src: inline.url, alt: inline.alt });
        } else {
          imageError = imageError ?? inline.error;
        }
      }
      if (images.length > 0) {
        workingTranslations = workingTranslations.map((t) => ({
          ...t,
          body_json: insertImagesIntoDoc(t.body_json, images),
        }));
        await updateBlogPost(supabase, post.id, {
          translations: workingTranslations.map((t) => ({
            locale: t.locale,
            slug: t.slug,
            title: t.title,
            excerpt: t.excerpt,
            body_json: t.body_json,
            seo_title: t.seo_title,
            seo_description: t.seo_description,
            og_title: t.og_title,
            og_description: t.og_description,
          })),
        });
      }
    }

    if (autoPublish && !imageError) {
      await updateBlogPost(supabase, post.id, { status: "published" });
    }

    const failedPublish = Boolean(imageError && autoPublish);
    await completeAiSchedule(supabase, schedule.id, {
      status: failedPublish ? "failed" : "completed",
      result_post_id: post.id,
      error: imageError ? `Post created as draft; image issue: ${imageError}` : null,
    });

    return {
      ok: !failedPublish,
      postId: post.id,
      error: imageError,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "AI schedule failed";
    await completeAiSchedule(supabase, schedule.id, {
      status: "failed",
      result_post_id: null,
      error: message,
    });
    return { ok: false, postId: null, error: message };
  }
}

export async function processBlogCron(supabase: SupabaseClient): Promise<{
  published: number;
  aiCompleted: number;
  aiFailed: number;
  errors: string[];
}> {
  const errors: string[] = [];
  let published = 0;
  let aiCompleted = 0;
  let aiFailed = 0;

  const duePosts = await listDueScheduledPosts(supabase);
  for (const post of duePosts) {
    try {
      await publishDuePost(supabase, post.id);
      published += 1;
    } catch (error) {
      errors.push(
        `publish ${post.id}: ${error instanceof Error ? error.message : "unknown error"}`,
      );
    }
  }

  const schedules = await claimDueAiSchedules(supabase, 1);
  for (const schedule of schedules) {
    const result = await processOneAiSchedule(supabase, schedule);
    if (result.ok) {
      aiCompleted += 1;
    } else {
      aiFailed += 1;
      if (result.error) {
        errors.push(`ai ${schedule.id}: ${result.error}`);
      }
    }
  }

  return { published, aiCompleted, aiFailed, errors };
}
