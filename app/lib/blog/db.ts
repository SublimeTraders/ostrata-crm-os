import type { AppLocale } from "@/i18n/config";
import { parseTipTapDoc, tipTapJsonToHtml } from "@/lib/blog/render-body";
import { ensureUniqueSlug, slugifyBlog } from "@/lib/blog/slug";
import type {
  BlogAiSchedule,
  BlogAiScheduleBrief,
  BlogCategory,
  BlogPost,
  BlogPostSource,
  BlogPostStatus,
  BlogPostTranslation,
  BlogPostWithRelations,
  BlogTag,
  BlogTipTapDoc,
} from "@/lib/blog/types";
import { EMPTY_TIPTAP_DOC } from "@/lib/blog/types";
import type { SupabaseClient } from "@supabase/supabase-js";

function asBrief(value: unknown): BlogAiScheduleBrief {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { topic: "" };
  }
  const record = value as Record<string, unknown>;
  return {
    topic: typeof record.topic === "string" ? record.topic : "",
    keywords: Array.isArray(record.keywords)
      ? record.keywords.filter((k): k is string => typeof k === "string")
      : undefined,
    outline: typeof record.outline === "string" ? record.outline : undefined,
    tone: typeof record.tone === "string" ? record.tone : undefined,
    locales: Array.isArray(record.locales)
      ? record.locales.filter((l): l is AppLocale => l === "en" || l === "fr")
      : undefined,
    category_id: typeof record.category_id === "string" ? record.category_id : null,
    tag_ids: Array.isArray(record.tag_ids)
      ? record.tag_ids.filter((id): id is string => typeof id === "string")
      : undefined,
    auto_publish: record.auto_publish === true,
    generate_cover: record.generate_cover !== false,
    inline_image_count:
      typeof record.inline_image_count === "number" ? record.inline_image_count : 0,
  };
}

export async function listBlogCategories(supabase: SupabaseClient): Promise<BlogCategory[]> {
  const { data, error } = await supabase
    .from("blog_categories")
    .select("*")
    .order("sort_order", { ascending: true })
    .order("name_en", { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []) as BlogCategory[];
}

export async function listBlogTags(supabase: SupabaseClient): Promise<BlogTag[]> {
  const { data, error } = await supabase
    .from("blog_tags")
    .select("*")
    .order("name_en", { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []) as BlogTag[];
}

export async function upsertBlogCategory(
  supabase: SupabaseClient,
  input: {
    id?: string;
    slug: string;
    name_en: string;
    name_fr: string;
    description_en?: string | null;
    description_fr?: string | null;
    sort_order?: number;
  },
): Promise<BlogCategory> {
  const payload = {
    id: input.id,
    slug: slugifyBlog(input.slug || input.name_en),
    name_en: input.name_en.trim(),
    name_fr: input.name_fr.trim() || input.name_en.trim(),
    description_en: input.description_en ?? null,
    description_fr: input.description_fr ?? null,
    sort_order: input.sort_order ?? 0,
    updated_at: new Date().toISOString(),
  };

  const { data, error } = await supabase
    .from("blog_categories")
    .upsert(payload)
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return data as BlogCategory;
}

export async function deleteBlogCategory(supabase: SupabaseClient, id: string): Promise<void> {
  const { error } = await supabase.from("blog_categories").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

export async function upsertBlogTag(
  supabase: SupabaseClient,
  input: { id?: string; slug: string; name_en: string; name_fr: string },
): Promise<BlogTag> {
  const payload = {
    id: input.id,
    slug: slugifyBlog(input.slug || input.name_en),
    name_en: input.name_en.trim(),
    name_fr: input.name_fr.trim() || input.name_en.trim(),
  };
  const { data, error } = await supabase.from("blog_tags").upsert(payload).select("*").single();
  if (error) throw new Error(error.message);
  return data as BlogTag;
}

export async function deleteBlogTag(supabase: SupabaseClient, id: string): Promise<void> {
  const { error } = await supabase.from("blog_tags").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

async function loadTagIds(
  supabase: SupabaseClient,
  postIds: string[],
): Promise<Map<string, string[]>> {
  const map = new Map<string, string[]>();
  if (postIds.length === 0) return map;
  const { data, error } = await supabase
    .from("blog_post_tags")
    .select("post_id, tag_id")
    .in("post_id", postIds);
  if (error) throw new Error(error.message);
  for (const row of data ?? []) {
    const list = map.get(row.post_id) ?? [];
    list.push(row.tag_id);
    map.set(row.post_id, list);
  }
  return map;
}

async function loadTranslations(
  supabase: SupabaseClient,
  postIds: string[],
): Promise<Map<string, BlogPostTranslation[]>> {
  const map = new Map<string, BlogPostTranslation[]>();
  if (postIds.length === 0) return map;
  const { data, error } = await supabase
    .from("blog_post_translations")
    .select("*")
    .in("post_id", postIds);
  if (error) throw new Error(error.message);
  for (const row of data ?? []) {
    const translation: BlogPostTranslation = {
      ...(row as BlogPostTranslation),
      body_json: parseTipTapDoc(row.body_json),
    };
    const list = map.get(translation.post_id) ?? [];
    list.push(translation);
    map.set(translation.post_id, list);
  }
  return map;
}

export async function listBlogPostsAdmin(
  supabase: SupabaseClient,
  opts?: { status?: BlogPostStatus | "all"; search?: string },
): Promise<BlogPostWithRelations[]> {
  let query = supabase.from("blog_posts").select("*").order("updated_at", { ascending: false });
  if (opts?.status && opts.status !== "all") {
    query = query.eq("status", opts.status);
  }
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  const posts = (data ?? []) as BlogPost[];
  const ids = posts.map((p) => p.id);
  const [translations, tagIds] = await Promise.all([
    loadTranslations(supabase, ids),
    loadTagIds(supabase, ids),
  ]);

  let result: BlogPostWithRelations[] = posts.map((post) => ({
    ...post,
    translations: translations.get(post.id) ?? [],
    tag_ids: tagIds.get(post.id) ?? [],
  }));

  const search = opts?.search?.trim().toLowerCase();
  if (search) {
    result = result.filter((post) =>
      post.translations.some(
        (t) =>
          t.title.toLowerCase().includes(search) ||
          t.slug.toLowerCase().includes(search) ||
          t.excerpt.toLowerCase().includes(search),
      ),
    );
  }

  return result;
}

export async function getBlogPostAdmin(
  supabase: SupabaseClient,
  postId: string,
): Promise<BlogPostWithRelations | null> {
  const { data, error } = await supabase.from("blog_posts").select("*").eq("id", postId).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const post = data as BlogPost;
  const [translations, tagIds, categories, tags] = await Promise.all([
    loadTranslations(supabase, [post.id]),
    loadTagIds(supabase, [post.id]),
    listBlogCategories(supabase),
    listBlogTags(supabase),
  ]);
  const postTagIds = tagIds.get(post.id) ?? [];
  return {
    ...post,
    translations: translations.get(post.id) ?? [],
    tag_ids: postTagIds,
    category: categories.find((c) => c.id === post.category_id) ?? null,
    tags: tags.filter((t) => postTagIds.includes(t.id)),
  };
}

export type TranslationInput = {
  locale: AppLocale;
  slug: string;
  title: string;
  excerpt: string;
  body_json: BlogTipTapDoc;
  seo_title?: string | null;
  seo_description?: string | null;
  og_title?: string | null;
  og_description?: string | null;
};

async function assertUniqueSlug(
  supabase: SupabaseClient,
  locale: AppLocale,
  slug: string,
  excludePostId?: string,
): Promise<void> {
  let query = supabase
    .from("blog_post_translations")
    .select("post_id")
    .eq("locale", locale)
    .eq("slug", slug)
    .limit(1);
  if (excludePostId) {
    query = query.neq("post_id", excludePostId);
  }
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  if (data && data.length > 0) {
    throw new Error(`Slug "${slug}" is already used for ${locale}.`);
  }
}

export async function createBlogPost(
  supabase: SupabaseClient,
  input: {
    authorUserId: string | null;
    status?: BlogPostStatus;
    scheduled_for?: string | null;
    category_id?: string | null;
    tag_ids?: string[];
    source?: BlogPostSource;
    cover_storage_path?: string | null;
    cover_alt_en?: string | null;
    cover_alt_fr?: string | null;
    translations: TranslationInput[];
  },
): Promise<BlogPostWithRelations> {
  const now = new Date().toISOString();
  const status = input.status ?? "draft";
  const published_at = status === "published" ? now : null;

  const { data: post, error } = await supabase
    .from("blog_posts")
    .insert({
      status,
      published_at,
      scheduled_for: status === "scheduled" ? input.scheduled_for ?? null : null,
      category_id: input.category_id ?? null,
      cover_storage_path: input.cover_storage_path ?? null,
      cover_alt_en: input.cover_alt_en ?? null,
      cover_alt_fr: input.cover_alt_fr ?? null,
      author_user_id: input.authorUserId,
      source: input.source ?? "manual",
      updated_at: now,
    })
    .select("*")
    .single();
  if (error) throw new Error(error.message);

  for (const translation of input.translations) {
    const slug = slugifyBlog(translation.slug || translation.title);
    await assertUniqueSlug(supabase, translation.locale, slug);
    const body_json = translation.body_json ?? EMPTY_TIPTAP_DOC;
    const { error: tError } = await supabase.from("blog_post_translations").insert({
      post_id: post.id,
      locale: translation.locale,
      slug,
      title: translation.title.trim(),
      excerpt: translation.excerpt.trim(),
      body_json,
      body_html: tipTapJsonToHtml(body_json),
      seo_title: translation.seo_title ?? null,
      seo_description: translation.seo_description ?? null,
      og_title: translation.og_title ?? null,
      og_description: translation.og_description ?? null,
      updated_at: now,
    });
    if (tError) throw new Error(tError.message);
  }

  if (input.tag_ids?.length) {
    const { error: tagError } = await supabase.from("blog_post_tags").insert(
      input.tag_ids.map((tag_id) => ({ post_id: post.id, tag_id })),
    );
    if (tagError) throw new Error(tagError.message);
  }

  const loaded = await getBlogPostAdmin(supabase, post.id);
  if (!loaded) throw new Error("Failed to reload created post.");
  return loaded;
}

export async function updateBlogPost(
  supabase: SupabaseClient,
  postId: string,
  input: {
    status?: BlogPostStatus;
    scheduled_for?: string | null;
    category_id?: string | null;
    tag_ids?: string[];
    cover_storage_path?: string | null;
    cover_alt_en?: string | null;
    cover_alt_fr?: string | null;
    translations?: TranslationInput[];
  },
): Promise<BlogPostWithRelations> {
  const existing = await getBlogPostAdmin(supabase, postId);
  if (!existing) throw new Error("Post not found.");

  const now = new Date().toISOString();
  const status = input.status ?? existing.status;
  let published_at = existing.published_at;
  if (status === "published" && !published_at) {
    published_at = now;
  }
  if (status !== "published" && status !== "archived") {
    // keep published_at history for republish; only clear when moving to draft/scheduled from published intentionally
  }
  if (status === "draft" || status === "scheduled") {
    if (existing.status === "published") {
      published_at = null;
    }
  }

  const { error } = await supabase
    .from("blog_posts")
    .update({
      status,
      published_at,
      scheduled_for: status === "scheduled" ? input.scheduled_for ?? existing.scheduled_for : null,
      category_id: input.category_id === undefined ? existing.category_id : input.category_id,
      cover_storage_path:
        input.cover_storage_path === undefined
          ? existing.cover_storage_path
          : input.cover_storage_path,
      cover_alt_en: input.cover_alt_en === undefined ? existing.cover_alt_en : input.cover_alt_en,
      cover_alt_fr: input.cover_alt_fr === undefined ? existing.cover_alt_fr : input.cover_alt_fr,
      updated_at: now,
    })
    .eq("id", postId);
  if (error) throw new Error(error.message);

  if (input.translations) {
    for (const translation of input.translations) {
      const slug = slugifyBlog(translation.slug || translation.title);
      await assertUniqueSlug(supabase, translation.locale, slug, postId);
      const body_json = translation.body_json ?? EMPTY_TIPTAP_DOC;
      const { error: tError } = await supabase.from("blog_post_translations").upsert({
        post_id: postId,
        locale: translation.locale,
        slug,
        title: translation.title.trim(),
        excerpt: translation.excerpt.trim(),
        body_json,
        body_html: tipTapJsonToHtml(body_json),
        seo_title: translation.seo_title ?? null,
        seo_description: translation.seo_description ?? null,
        og_title: translation.og_title ?? null,
        og_description: translation.og_description ?? null,
        updated_at: now,
      });
      if (tError) throw new Error(tError.message);
    }
  }

  if (input.tag_ids) {
    await supabase.from("blog_post_tags").delete().eq("post_id", postId);
    if (input.tag_ids.length > 0) {
      const { error: tagError } = await supabase.from("blog_post_tags").insert(
        input.tag_ids.map((tag_id) => ({ post_id: postId, tag_id })),
      );
      if (tagError) throw new Error(tagError.message);
    }
  }

  const loaded = await getBlogPostAdmin(supabase, postId);
  if (!loaded) throw new Error("Failed to reload updated post.");
  return loaded;
}

export async function deleteBlogPost(supabase: SupabaseClient, postId: string): Promise<void> {
  const { error } = await supabase.from("blog_posts").delete().eq("id", postId);
  if (error) throw new Error(error.message);
}

export const BLOG_INDEX_PAGE_SIZE = 25;

export async function listPublishedBlogPosts(
  supabase: SupabaseClient,
  locale: AppLocale,
  opts?: {
    categorySlug?: string;
    tagSlug?: string;
    limit?: number;
    offset?: number;
  },
): Promise<
  Array<{
    post: BlogPost;
    translation: BlogPostTranslation;
    category: BlogCategory | null;
    tags: BlogTag[];
  }>
> {
  const { data: posts, error } = await supabase
    .from("blog_posts")
    .select("*")
    .eq("status", "published")
    .order("published_at", { ascending: false })
    .limit(500);
  if (error) throw new Error(error.message);

  const typedPosts = (posts ?? []) as BlogPost[];
  const ids = typedPosts.map((p) => p.id);
  const [translations, tagIdMap, categories, tags] = await Promise.all([
    loadTranslations(supabase, ids),
    loadTagIds(supabase, ids),
    listBlogCategories(supabase),
    listBlogTags(supabase),
  ]);

  let categoryFilterId: string | null = null;
  if (opts?.categorySlug) {
    categoryFilterId = categories.find((c) => c.slug === opts.categorySlug)?.id ?? "__none__";
  }
  let tagFilterId: string | null = null;
  if (opts?.tagSlug) {
    tagFilterId = tags.find((t) => t.slug === opts.tagSlug)?.id ?? "__none__";
  }

  const results: Array<{
    post: BlogPost;
    translation: BlogPostTranslation;
    category: BlogCategory | null;
    tags: BlogTag[];
  }> = [];

  for (const post of typedPosts) {
    if (categoryFilterId && post.category_id !== categoryFilterId) continue;
    const postTagIds = tagIdMap.get(post.id) ?? [];
    if (tagFilterId && !postTagIds.includes(tagFilterId)) continue;
    const translation = (translations.get(post.id) ?? []).find((t) => t.locale === locale);
    if (!translation || !translation.slug) continue;
    results.push({
      post,
      translation,
      category: categories.find((c) => c.id === post.category_id) ?? null,
      tags: tags.filter((t) => postTagIds.includes(t.id)),
    });
  }

  const offset = Math.max(0, opts?.offset ?? 0);
  const limit = opts?.limit ?? results.length;
  return results.slice(offset, offset + limit);
}

/** Paginated published posts for the public blog index. */
export async function listPublishedBlogPostsPage(
  supabase: SupabaseClient,
  locale: AppLocale,
  opts?: { page?: number; pageSize?: number },
): Promise<{
  items: Array<{
    post: BlogPost;
    translation: BlogPostTranslation;
    category: BlogCategory | null;
    tags: BlogTag[];
  }>;
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}> {
  const pageSize = Math.max(1, opts?.pageSize ?? BLOG_INDEX_PAGE_SIZE);
  const requestedPage = Math.max(1, opts?.page ?? 1);

  const all = await listPublishedBlogPosts(supabase, locale, { limit: 500 });
  const total = all.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(requestedPage, totalPages);
  const offset = (page - 1) * pageSize;

  return {
    items: all.slice(offset, offset + pageSize),
    total,
    page,
    pageSize,
    totalPages,
  };
}

export async function getPublishedBlogPostBySlug(
  supabase: SupabaseClient,
  locale: AppLocale,
  slug: string,
): Promise<{
  post: BlogPost;
  translation: BlogPostTranslation;
  otherTranslation: BlogPostTranslation | null;
  category: BlogCategory | null;
  tags: BlogTag[];
} | null> {
  const { data: translationRow, error } = await supabase
    .from("blog_post_translations")
    .select("*")
    .eq("locale", locale)
    .eq("slug", slug)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!translationRow) return null;

  const loaded = await getBlogPostAdmin(supabase, translationRow.post_id);
  if (!loaded || loaded.status !== "published") return null;

  const translation = loaded.translations.find((t) => t.locale === locale);
  if (!translation) return null;

  return {
    post: loaded,
    translation,
    otherTranslation: loaded.translations.find((t) => t.locale !== locale) ?? null,
    category: loaded.category ?? null,
    tags: loaded.tags ?? [],
  };
}

/**
 * Find a published post by slug in any locale (for locale-switch redirects).
 * Returns the translation for `locale` when available, plus the matched slug locale.
 */
export async function findPublishedBlogPostBySlugAnyLocale(
  supabase: SupabaseClient,
  locale: AppLocale,
  slug: string,
): Promise<{
  post: BlogPost;
  translation: BlogPostTranslation | null;
  matchedTranslation: BlogPostTranslation;
  otherTranslation: BlogPostTranslation | null;
  category: BlogCategory | null;
  tags: BlogTag[];
} | null> {
  const { data: translationRow, error } = await supabase
    .from("blog_post_translations")
    .select("*")
    .eq("slug", slug)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!translationRow) return null;

  const loaded = await getBlogPostAdmin(supabase, translationRow.post_id);
  if (!loaded || loaded.status !== "published") return null;

  const matchedTranslation =
    loaded.translations.find((t) => t.slug === slug) ??
    (translationRow as BlogPostTranslation);
  const translation = loaded.translations.find((t) => t.locale === locale) ?? null;

  return {
    post: loaded,
    translation,
    matchedTranslation,
    otherTranslation: loaded.translations.find((t) => t.locale !== locale) ?? null,
    category: loaded.category ?? null,
    tags: loaded.tags ?? [],
  };
}

export async function listRelatedPublishedPosts(
  supabase: SupabaseClient,
  locale: AppLocale,
  post: BlogPost,
  tagIds: string[],
  limit = 3,
): Promise<
  Array<{
    post: BlogPost;
    translation: BlogPostTranslation;
  }>
> {
  const published = await listPublishedBlogPosts(supabase, locale, { limit: 50 });
  const scored = published
    .filter((item) => item.post.id !== post.id)
    .map((item) => {
      let score = 0;
      if (post.category_id && item.post.category_id === post.category_id) score += 3;
      score += item.tags.filter((t) => tagIds.includes(t.id)).length;
      return { item, score };
    })
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score || (b.item.post.published_at ?? "").localeCompare(a.item.post.published_at ?? ""))
    .slice(0, limit);

  return scored.map(({ item }) => ({ post: item.post, translation: item.translation }));
}

export async function listDueScheduledPosts(supabase: SupabaseClient): Promise<BlogPost[]> {
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from("blog_posts")
    .select("*")
    .eq("status", "scheduled")
    .lte("scheduled_for", now)
    .limit(20);
  if (error) throw new Error(error.message);
  return (data ?? []) as BlogPost[];
}

export async function publishDuePost(supabase: SupabaseClient, postId: string): Promise<void> {
  const now = new Date().toISOString();
  const { error } = await supabase
    .from("blog_posts")
    .update({
      status: "published",
      published_at: now,
      scheduled_for: null,
      updated_at: now,
    })
    .eq("id", postId)
    .eq("status", "scheduled");
  if (error) throw new Error(error.message);
}

export async function listBlogAiSchedules(supabase: SupabaseClient): Promise<BlogAiSchedule[]> {
  const { data, error } = await supabase
    .from("blog_ai_schedules")
    .select("*")
    .order("scheduled_for", { ascending: true })
    .limit(100);
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => ({
    ...(row as Omit<BlogAiSchedule, "brief">),
    brief: asBrief(row.brief),
  }));
}

export async function createBlogAiSchedule(
  supabase: SupabaseClient,
  input: {
    brief: BlogAiScheduleBrief;
    scheduled_for: string;
    created_by: string;
  },
): Promise<BlogAiSchedule> {
  const { data, error } = await supabase
    .from("blog_ai_schedules")
    .insert({
      brief: input.brief,
      scheduled_for: input.scheduled_for,
      created_by: input.created_by,
      status: "pending",
    })
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return {
    ...(data as Omit<BlogAiSchedule, "brief">),
    brief: asBrief(data.brief),
  };
}

export async function cancelBlogAiSchedule(supabase: SupabaseClient, id: string): Promise<void> {
  const { error } = await supabase
    .from("blog_ai_schedules")
    .update({ status: "cancelled", updated_at: new Date().toISOString() })
    .eq("id", id)
    .in("status", ["pending"]);
  if (error) throw new Error(error.message);
}

export async function deleteBlogAiSchedule(supabase: SupabaseClient, id: string): Promise<void> {
  const { error } = await supabase
    .from("blog_ai_schedules")
    .delete()
    .eq("id", id)
    .in("status", ["pending", "cancelled", "completed", "failed"]);
  if (error) throw new Error(error.message);
}

/** Remove finished / cancelled / failed queue rows (keeps pending + running). */
export async function clearFinishedBlogAiSchedules(
  supabase: SupabaseClient,
): Promise<number> {
  const { data, error } = await supabase
    .from("blog_ai_schedules")
    .delete()
    .in("status", ["cancelled", "completed", "failed"])
    .select("id");
  if (error) throw new Error(error.message);
  return data?.length ?? 0;
}

export async function claimDueAiSchedules(
  supabase: SupabaseClient,
  limit = 2,
): Promise<BlogAiSchedule[]> {
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from("blog_ai_schedules")
    .select("*")
    .eq("status", "pending")
    .lte("scheduled_for", now)
    .order("scheduled_for", { ascending: true })
    .limit(limit);
  if (error) throw new Error(error.message);

  const claimed: BlogAiSchedule[] = [];
  for (const row of data ?? []) {
    const claimedRow = await claimAiScheduleById(supabase, row.id);
    if (claimedRow) claimed.push(claimedRow);
  }
  return claimed;
}

/** Claim a pending schedule for immediate run (ignores scheduled_for). */
export async function claimAiScheduleById(
  supabase: SupabaseClient,
  id: string,
): Promise<BlogAiSchedule | null> {
  const now = new Date().toISOString();
  const { data: updated, error } = await supabase
    .from("blog_ai_schedules")
    .update({ status: "running", updated_at: now })
    .eq("id", id)
    .eq("status", "pending")
    .select("*")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!updated) return null;
  return {
    ...(updated as Omit<BlogAiSchedule, "brief">),
    brief: asBrief(updated.brief),
  };
}

export async function completeAiSchedule(
  supabase: SupabaseClient,
  id: string,
  result: { result_post_id: string | null; error?: string | null; status: "completed" | "failed" },
): Promise<void> {
  const { error } = await supabase
    .from("blog_ai_schedules")
    .update({
      status: result.status,
      result_post_id: result.result_post_id,
      error: result.error ?? null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id);
  if (error) throw new Error(error.message);
}

export async function listExistingSlugs(
  supabase: SupabaseClient,
  locale: AppLocale,
): Promise<Set<string>> {
  const { data, error } = await supabase
    .from("blog_post_translations")
    .select("slug")
    .eq("locale", locale);
  if (error) throw new Error(error.message);
  return new Set((data ?? []).map((row) => row.slug as string));
}

export { ensureUniqueSlug, slugifyBlog };
