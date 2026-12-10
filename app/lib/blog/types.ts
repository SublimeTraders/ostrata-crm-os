import type { AppLocale } from "@/i18n/config";

export type BlogPostStatus = "draft" | "scheduled" | "published" | "archived";
export type BlogPostSource = "manual" | "ai_generated";
export type BlogAiScheduleStatus =
  | "pending"
  | "running"
  | "completed"
  | "failed"
  | "cancelled";

export type BlogTipTapDoc = {
  type: "doc";
  content?: Array<Record<string, unknown>>;
};

export type BlogCategory = {
  id: string;
  slug: string;
  name_en: string;
  name_fr: string;
  description_en: string | null;
  description_fr: string | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

export type BlogTag = {
  id: string;
  slug: string;
  name_en: string;
  name_fr: string;
  created_at: string;
};

export type BlogPostTranslation = {
  post_id: string;
  locale: AppLocale;
  slug: string;
  title: string;
  excerpt: string;
  body_json: BlogTipTapDoc;
  body_html: string;
  seo_title: string | null;
  seo_description: string | null;
  og_title: string | null;
  og_description: string | null;
  updated_at: string;
};

export type BlogPost = {
  id: string;
  status: BlogPostStatus;
  published_at: string | null;
  scheduled_for: string | null;
  category_id: string | null;
  cover_storage_path: string | null;
  cover_alt_en: string | null;
  cover_alt_fr: string | null;
  author_user_id: string | null;
  source: BlogPostSource;
  created_at: string;
  updated_at: string;
};

export type BlogPostWithRelations = BlogPost & {
  translations: BlogPostTranslation[];
  tag_ids: string[];
  category?: BlogCategory | null;
  tags?: BlogTag[];
};

export type BlogAiScheduleBrief = {
  topic: string;
  keywords?: string[];
  outline?: string;
  tone?: string;
  locales?: AppLocale[];
  category_id?: string | null;
  tag_ids?: string[];
  auto_publish?: boolean;
  generate_cover?: boolean;
  inline_image_count?: number;
  /** Pilot text model id (Gemini / GPT / Claude / Qwen). */
  text_model?: string | null;
  /** Blog image model id (GPT Image / DALL·E / Gemini image). */
  image_model?: string | null;
};

export type BlogAiSchedule = {
  id: string;
  brief: BlogAiScheduleBrief;
  scheduled_for: string;
  status: BlogAiScheduleStatus;
  result_post_id: string | null;
  error: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export const EMPTY_TIPTAP_DOC: BlogTipTapDoc = {
  type: "doc",
  content: [{ type: "paragraph" }],
};

export function categoryName(category: BlogCategory, locale: AppLocale): string {
  return locale === "fr" ? category.name_fr : category.name_en;
}

export function tagName(tag: BlogTag, locale: AppLocale): string {
  return locale === "fr" ? tag.name_fr : tag.name_en;
}

export function translationForLocale(
  translations: BlogPostTranslation[],
  locale: AppLocale,
): BlogPostTranslation | null {
  return translations.find((t) => t.locale === locale) ?? null;
}
