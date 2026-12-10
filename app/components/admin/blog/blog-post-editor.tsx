// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-nocheck -- OSS stub: blog editor calls removed action exports, type checking disabled for stub
"use client";

import Image from "next/image";
import * as React from "react";

import {
  clearBlogCoverAction,
  deleteBlogMediaAction,
  generateBlogBodyAiAction,
  generateBlogCoverAiAction,
  generateBlogInlineImageAiAction,
  generateFullDraftAiAction,
  rewriteBlogArticleAiAction,
  rewriteBlogSelectionAiAction,
  saveBlogPostAction,
  translateBlogLocaleAiAction,
  uploadBlogImageAction,
} from "@/app/[locale]/admin/blog/actions";
import { BlogTipTapEditor } from "@/components/admin/blog/blog-tiptap-editor";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import "@/app/blog-editor.css";
import { Link, useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/config";
import { localeLabels } from "@/i18n/config";
import { clonePlainJson, tipTapToMarkdown } from "@/lib/blog/render-body";
import { slugifyBlog } from "@/lib/blog/slug";
import { blogMediaPathFromPublicUrl, blogMediaPublicUrl } from "@/lib/blog/storage";
import type {
  BlogCategory,
  BlogPostStatus,
  BlogPostWithRelations,
  BlogTag,
  BlogTipTapDoc,
} from "@/lib/blog/types";
import { EMPTY_TIPTAP_DOC, translationForLocale } from "@/lib/blog/types";

type BlogPostEditorProps = {
  post: BlogPostWithRelations | null;
  categories: BlogCategory[];
  tags?: BlogTag[];
};

type LocaleContent = {
  slug: string;
  title: string;
  excerpt: string;
  body_json: BlogTipTapDoc;
  seo_title: string;
  seo_description: string;
};

function toDatetimeLocalValue(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function fromDatetimeLocalValue(value: string): string | null {
  if (!value.trim()) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

function emptyContent(): LocaleContent {
  return {
    slug: "",
    title: "",
    excerpt: "",
    body_json: { ...EMPTY_TIPTAP_DOC },
    seo_title: "",
    seo_description: "",
  };
}

type MediaConfirm =
  | { kind: "cover-remove" }
  | { kind: "cover-replace-generate" }
  | { kind: "cover-replace-upload"; file: File }
  | {
      kind: "inline-remove";
      src: string;
      resolve: (confirmed: boolean) => void;
    };

function contentFromTranslation(
  post: BlogPostWithRelations | null,
  locale: AppLocale,
): LocaleContent {
  const existing = translationForLocale(post?.translations ?? [], locale);
  if (!existing) return emptyContent();
  return {
    slug: existing.slug,
    title: existing.title,
    excerpt: existing.excerpt,
    body_json: existing.body_json,
    seo_title: existing.seo_title ?? "",
    seo_description: existing.seo_description ?? "",
  };
}

function detectPrimaryLocale(post: BlogPostWithRelations | null): AppLocale {
  const en = translationForLocale(post?.translations ?? [], "en");
  const fr = translationForLocale(post?.translations ?? [], "fr");
  if (en?.title && !fr?.title) return "en";
  if (fr?.title && !en?.title) return "fr";
  if (fr?.title && (!en?.title || (fr.updated_at ?? "") > (en.updated_at ?? ""))) {
    return "fr";
  }
  return "en";
}

export function BlogPostEditor({ post, categories }: BlogPostEditorProps) {
  const router = useRouter();
  const [pending, startTransition] = React.useTransition();
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState<string | null>(null);

  const initialPrimary = detectPrimaryLocale(post);
  const [writingLocale, setWritingLocale] = React.useState<AppLocale>(initialPrimary);

  const [postId, setPostId] = React.useState<string | undefined>(post?.id);
  const [status, setStatus] = React.useState<BlogPostStatus>(post?.status ?? "draft");
  const [scheduledFor, setScheduledFor] = React.useState(
    toDatetimeLocalValue(post?.scheduled_for ?? null),
  );
  const [categoryId, setCategoryId] = React.useState<string>(post?.category_id ?? "");
  const [coverPath, setCoverPath] = React.useState<string | null>(post?.cover_storage_path ?? null);
  const [coverAlt, setCoverAlt] = React.useState(
    () =>
      (initialPrimary === "fr" ? post?.cover_alt_fr : post?.cover_alt_en) ??
      post?.cover_alt_en ??
      post?.cover_alt_fr ??
      "",
  );
  const [coverPrompt, setCoverPrompt] = React.useState("");
  const [content, setContent] = React.useState<LocaleContent>(() =>
    contentFromTranslation(post, initialPrimary),
  );
  const [aiTopic, setAiTopic] = React.useState("");
  const [rewriteInstructions, setRewriteInstructions] = React.useState("");
  const [mediaConfirm, setMediaConfirm] = React.useState<MediaConfirm | null>(null);
  const [confirmPending, setConfirmPending] = React.useState(false);
  const coverUploadRef = React.useRef<HTMLInputElement>(null);
  const titleRef = React.useRef<HTMLTextAreaElement>(null);

  const otherLocale: AppLocale = writingLocale === "en" ? "fr" : "en";
  const coverUrl = blogMediaPublicUrl(coverPath);
  const uploadPostId = postId ?? "draft";
  const disabled = pending || busy !== null;

  React.useEffect(() => {
    const el = titleRef.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = `${el.scrollHeight}px`;
  }, [content.title]);

  function patchContent(patch: Partial<LocaleContent>) {
    setContent((prev) => ({ ...prev, ...patch }));
  }

  async function handleUploadCover(file: File) {
    setError(null);
    const previousPath = coverPath;
    const formData = new FormData();
    formData.set("file", file);
    formData.set("postId", uploadPostId);
    formData.set("kind", "cover");
    const result = await uploadBlogImageAction(formData);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setCoverPath(result.data.path);
    if (previousPath && previousPath !== result.data.path) {
      await deleteBlogMediaAction(previousPath);
    }
  }

  async function handleUploadInline(file: File) {
    setError(null);
    const formData = new FormData();
    formData.set("file", file);
    formData.set("postId", uploadPostId);
    formData.set("kind", "inline");
    const result = await uploadBlogImageAction(formData);
    if (!result.ok) {
      setError(result.error);
      return null;
    }
    return { url: result.data.url, alt: "" };
  }

  async function handleGenerateCover() {
    const prompt =
      coverPrompt.trim() ||
      content.title.trim() ||
      aiTopic.trim() ||
      "Abstract modern SaaS CRM editorial cover for OSTRATA";
    setBusy("cover");
    setError(null);
    const previousPath = coverPath;
    const result = await generateBlogCoverAiAction({
      postId: postId ?? null,
      prompt,
      previousPath,
    });
    setBusy(null);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setCoverPath(result.data.path);
    setCoverAlt(writingLocale === "fr" ? result.data.alt_fr : result.data.alt_en);
    if (!coverPrompt.trim()) setCoverPrompt(prompt);
  }

  function requestCoverGenerate() {
    if (coverPath) {
      setMediaConfirm({ kind: "cover-replace-generate" });
      return;
    }
    void handleGenerateCover();
  }

  function requestCoverUpload(file: File) {
    if (coverPath) {
      setMediaConfirm({ kind: "cover-replace-upload", file });
      return;
    }
    void handleUploadCover(file);
  }

  function requestCoverRemove() {
    if (!coverPath) return;
    setMediaConfirm({ kind: "cover-remove" });
  }

  async function handleRemoveInlineImage(src: string): Promise<boolean> {
    return new Promise((resolve) => {
      setMediaConfirm({ kind: "inline-remove", src, resolve });
    });
  }

  function closeMediaConfirm() {
    if (confirmPending) return;
    if (mediaConfirm?.kind === "inline-remove") {
      mediaConfirm.resolve(false);
    }
    setMediaConfirm(null);
  }

  async function confirmMediaAction() {
    if (!mediaConfirm) return;
    setConfirmPending(true);
    setError(null);
    try {
      if (mediaConfirm.kind === "cover-remove") {
        const result = await clearBlogCoverAction({
          postId: postId ?? null,
          path: coverPath,
        });
        if (!result.ok) {
          setError(result.error);
          return;
        }
        setCoverPath(null);
        setCoverAlt("");
        setMediaConfirm(null);
        return;
      }

      if (mediaConfirm.kind === "cover-replace-generate") {
        setMediaConfirm(null);
        setConfirmPending(false);
        await handleGenerateCover();
        return;
      }

      if (mediaConfirm.kind === "cover-replace-upload") {
        const file = mediaConfirm.file;
        setMediaConfirm(null);
        setConfirmPending(false);
        await handleUploadCover(file);
        return;
      }

      if (mediaConfirm.kind === "inline-remove") {
        const path = blogMediaPathFromPublicUrl(mediaConfirm.src);
        if (path) {
          const result = await deleteBlogMediaAction(path);
          if (!result.ok) {
            setError(result.error);
            mediaConfirm.resolve(false);
            setMediaConfirm(null);
            return;
          }
        }
        mediaConfirm.resolve(true);
        setMediaConfirm(null);
      }
    } finally {
      setConfirmPending(false);
    }
  }

  async function handleGenerateInlineAiImage(prompt: string) {
    setError(null);
    const result = await generateBlogInlineImageAiAction({
      postId: postId ?? null,
      prompt: prompt.trim(),
      locale: writingLocale,
    });
    if (!result.ok) {
      setError(result.error);
      return null;
    }
    return { url: result.data.url, alt: result.data.alt };
  }

  async function handleRewriteSelection(selectedText: string, instructions: string) {
    setError(null);
    const result = await rewriteBlogSelectionAiAction({
      locale: writingLocale,
      selectedText,
      instructions,
      title: content.title,
    });
    if (!result.ok) {
      setError(result.error);
      return null;
    }
    return result.data.text;
  }

  async function handleRewriteArticle() {
    const instructions = rewriteInstructions.trim();
    if (!instructions) {
      setError("Add rewrite instructions for the full article.");
      return;
    }
    const bodyPlain = tipTapToMarkdown(content.body_json);
    if (!bodyPlain.trim()) {
      setError("Write or generate an article body first.");
      return;
    }
    setBusy("rewrite");
    setError(null);
    const result = await rewriteBlogArticleAiAction({
      locale: writingLocale,
      title: content.title || aiTopic || "Untitled",
      excerpt: content.excerpt,
      bodyPlain,
      instructions,
    });
    setBusy(null);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    patchContent({ body_json: result.data.body_json });
  }

  async function handleWriteWithAi() {
    const topic = aiTopic.trim() || content.title.trim();
    if (!topic) {
      setError("Enter a topic or title first.");
      return;
    }
    setBusy("ai");
    setError(null);
    const result = await generateFullDraftAiAction({
      locale: writingLocale,
      topic,
    });
    setBusy(null);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    patchContent({
      title: result.data.title,
      excerpt: result.data.excerpt,
      slug: result.data.slug,
      body_json: result.data.body_json,
      seo_title: result.data.seo_title,
      seo_description: result.data.seo_description,
    });
  }

  async function handleExpandBody() {
    if (!content.title.trim()) {
      setError("Add a title before generating the body.");
      return;
    }
    setBusy("body");
    setError(null);
    const result = await generateBlogBodyAiAction({
      locale: writingLocale,
      title: content.title,
      excerpt: content.excerpt,
      topic: aiTopic || content.title,
    });
    setBusy(null);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    patchContent({ body_json: result.data.body_json });
  }

  function buildPrimaryTranslation() {
    const primarySlug = content.slug.trim() || slugifyBlog(content.title);
    const primarySeoTitle = content.seo_title.trim() || content.title;
    const primarySeoDescription = content.seo_description.trim() || content.excerpt;
    return {
      locale: writingLocale,
      slug: primarySlug,
      title: content.title.trim(),
      excerpt: content.excerpt.trim(),
      body_json: clonePlainJson(content.body_json),
      seo_title: primarySeoTitle,
      seo_description: primarySeoDescription,
      og_title: primarySeoTitle,
      og_description: primarySeoDescription,
    };
  }

  function handleSave() {
    setError(null);
    startTransition(async () => {
      if (!content.title.trim()) {
        setError("Title is required.");
        return;
      }

      const scheduledIso =
        status === "scheduled" ? fromDatetimeLocalValue(scheduledFor) : null;
      if (status === "scheduled" && !scheduledIso) {
        setError("Choose a publish time for scheduled posts.");
        return;
      }

      const coverAltEn = writingLocale === "en" ? coverAlt : post?.cover_alt_en ?? coverAlt;
      const coverAltFr = writingLocale === "fr" ? coverAlt : post?.cover_alt_fr ?? coverAlt;

      const result = await saveBlogPostAction({
        postId,
        status,
        scheduled_for: scheduledIso,
        category_id: categoryId || null,
        tag_ids: post?.tag_ids ?? [],
        cover_storage_path: coverPath,
        cover_alt_en: coverAltEn || null,
        cover_alt_fr: coverAltFr || null,
        translations: [buildPrimaryTranslation()],
      });

      if (!result.ok) {
        setError(result.error);
        return;
      }

      setPostId(result.data.postId);
      router.push({
        pathname: "/admin/blog/[postId]",
        params: { postId: result.data.postId },
      });
    });
  }

  function handleTranslateAndSave() {
    setError(null);
    startTransition(async () => {
      if (!content.title.trim()) {
        setError("Title is required before translating.");
        return;
      }

      const scheduledIso =
        status === "scheduled" ? fromDatetimeLocalValue(scheduledFor) : null;
      if (status === "scheduled" && !scheduledIso) {
        setError("Choose a publish time for scheduled posts.");
        return;
      }

      const primary = buildPrimaryTranslation();
      setBusy("translate");
      const translated = await translateBlogLocaleAiAction({
        fromLocale: writingLocale,
        toLocale: otherLocale,
        title: content.title,
        excerpt: content.excerpt,
        bodyPlain: tipTapToMarkdown(content.body_json),
        seo_title: primary.seo_title,
        seo_description: primary.seo_description,
      });
      setBusy(null);
      if (!translated.ok) {
        setError(translated.error);
        return;
      }

      let coverAltEn = writingLocale === "en" ? coverAlt : post?.cover_alt_en ?? coverAlt;
      let coverAltFr = writingLocale === "fr" ? coverAlt : post?.cover_alt_fr ?? coverAlt;
      if (writingLocale === "en") coverAltFr = coverAltFr || coverAlt;
      else coverAltEn = coverAltEn || coverAlt;

      const result = await saveBlogPostAction({
        postId,
        status,
        scheduled_for: scheduledIso,
        category_id: categoryId || null,
        tag_ids: post?.tag_ids ?? [],
        cover_storage_path: coverPath,
        cover_alt_en: coverAltEn || null,
        cover_alt_fr: coverAltFr || null,
        translations: [
          primary,
          {
            locale: otherLocale,
            slug: slugifyBlog(translated.data.title),
            title: translated.data.title,
            excerpt: translated.data.excerpt,
            body_json: clonePlainJson(translated.data.body_json),
            seo_title: translated.data.seo_title || translated.data.title,
            seo_description: translated.data.seo_description || translated.data.excerpt,
            og_title: translated.data.seo_title || translated.data.title,
            og_description: translated.data.seo_description || translated.data.excerpt,
          },
        ],
      });

      if (!result.ok) {
        setError(result.error);
        return;
      }

      setPostId(result.data.postId);
      router.push({
        pathname: "/admin/blog/[postId]",
        params: { postId: result.data.postId },
      });
    });
  }

  return (
    <div className="blog-writer">
      <div className="blog-writer-main">
        {error ? (
          <p className="text-[length:var(--text-sm)] text-destructive" role="alert">
            {error}
          </p>
        ) : null}

        <div className="blog-writer-canvas">
          <textarea
            ref={titleRef}
            className="blog-writer-title"
            value={content.title}
            disabled={disabled}
            rows={1}
            placeholder="Article title"
            onChange={(e) => {
              const title = e.target.value;
              patchContent({
                title,
                slug: content.slug || slugifyBlog(title),
              });
            }}
          />

          <textarea
            className="blog-writer-excerpt"
            value={content.excerpt}
            disabled={disabled}
            rows={2}
            placeholder="A short summary for the listing and SEO…"
            onChange={(e) => patchContent({ excerpt: e.target.value })}
          />

          <p className="blog-writer-hint">
            Type / for blocks · select text to format or rewrite
          </p>

          <BlogTipTapEditor
            value={content.body_json}
            disabled={disabled}
            onChange={(body_json) => patchContent({ body_json })}
            onUploadImage={handleUploadInline}
            onGenerateAiImage={handleGenerateInlineAiImage}
            onRewriteSelection={handleRewriteSelection}
            onRemoveInlineImage={handleRemoveInlineImage}
          />
        </div>
      </div>

      <aside className="blog-writer-sidebar" aria-label="Post settings">
        <header className="blog-writer-sidebar-header">
          <div className="blog-writer-sidebar-top">
            <Link href="/admin/blog" className="blog-writer-sidebar-back">
              ← Blog
            </Link>
            <p className="blog-writer-sidebar-eyebrow">Settings</p>
          </div>
          <div className="blog-writer-sidebar-actions">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={disabled}
              onClick={handleTranslateAndSave}
            >
              {busy === "translate"
                ? `Translating…`
                : `Translate to ${localeLabels[otherLocale]}`}
            </Button>
            <Button type="button" size="sm" disabled={disabled} onClick={handleSave}>
              {pending && busy !== "translate"
                ? "Saving…"
                : postId
                  ? "Save"
                  : "Save draft"}
            </Button>
          </div>
        </header>

        <div className="blog-writer-sidebar-body">
          <details className="blog-writer-panel" open>
            <summary>Publishing</summary>
            <div className="blog-writer-panel-body">
              <div className="blog-writer-sidebar-field">
                <Label htmlFor="writing-locale">Language</Label>
                <select
                  id="writing-locale"
                  aria-label="Writing language"
                  className="blog-writer-sidebar-select"
                  value={writingLocale}
                  disabled={disabled}
                  onChange={(e) => {
                    const next = e.target.value as AppLocale;
                    setWritingLocale(next);
                    setContent(contentFromTranslation(post, next));
                  }}
                >
                  <option value="en">{localeLabels.en}</option>
                  <option value="fr">{localeLabels.fr}</option>
                </select>
              </div>

              <div className="blog-writer-sidebar-field">
                <Label htmlFor="post-status">Status</Label>
                <select
                  id="post-status"
                  aria-label="Status"
                  className="blog-writer-sidebar-select"
                  value={status}
                  disabled={disabled}
                  onChange={(e) => setStatus(e.target.value as BlogPostStatus)}
                >
                  <option value="draft">Draft</option>
                  <option value="scheduled">Scheduled</option>
                  <option value="published">Published</option>
                  <option value="archived">Archived</option>
                </select>
              </div>

              {status === "scheduled" ? (
                <div className="blog-writer-sidebar-field">
                  <Label htmlFor="publish-at">Publish at</Label>
                  <Input
                    id="publish-at"
                    type="datetime-local"
                    aria-label="Publish at"
                    value={scheduledFor}
                    disabled={disabled}
                    onChange={(e) => setScheduledFor(e.target.value)}
                  />
                </div>
              ) : null}

              {categories.length > 0 ? (
                <div className="blog-writer-sidebar-field">
                  <Label htmlFor="post-category">Category</Label>
                  <select
                    id="post-category"
                    aria-label="Category"
                    className="blog-writer-sidebar-select"
                    value={categoryId}
                    disabled={disabled}
                    onChange={(e) => setCategoryId(e.target.value)}
                  >
                    <option value="">No category</option>
                    {categories.map((category) => (
                      <option key={category.id} value={category.id}>
                        {writingLocale === "fr" ? category.name_fr : category.name_en}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}
            </div>
          </details>

          <details className="blog-writer-panel">
            <summary>Write with AI</summary>
            <div className="blog-writer-panel-body">
              <p className="text-[length:var(--text-xs)] text-[var(--fg-3)]">
                Models are auto-routed by the platform AI quality preset.
              </p>
              <div className="blog-writer-sidebar-field">
                <Label htmlFor="ai-topic">Topic</Label>
                <Input
                  id="ai-topic"
                  value={aiTopic}
                  disabled={disabled}
                  onChange={(e) => setAiTopic(e.target.value)}
                  placeholder="e.g. Best CRMs for French SMBs in 2026"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <Button type="button" disabled={disabled} onClick={() => void handleWriteWithAi()}>
                  {busy === "ai" ? "Writing…" : "Generate article"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={disabled}
                  onClick={() => void handleExpandBody()}
                >
                  {busy === "body" ? "Writing…" : "Generate body only"}
                </Button>
              </div>
              <div className="blog-writer-sidebar-field border-t border-[var(--border-1)] pt-4">
                <Label htmlFor="rewrite-instructions">Rewrite whole article</Label>
                <textarea
                  id="rewrite-instructions"
                  value={rewriteInstructions}
                  disabled={disabled}
                  rows={3}
                  onChange={(e) => setRewriteInstructions(e.target.value)}
                  placeholder="e.g. Soften competitor claims, add a clearer OSTRATA CTA, shorten the intro…"
                  className="min-h-[4.5rem] w-full rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-2)] px-3 py-2 text-[length:var(--text-sm)] text-[var(--fg-1)]"
                />
                <div>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={disabled || !rewriteInstructions.trim()}
                    onClick={() => void handleRewriteArticle()}
                  >
                    {busy === "rewrite" ? "Rewriting…" : "Rewrite article"}
                  </Button>
                </div>
              </div>
            </div>
          </details>

          <details className="blog-writer-panel">
            <summary>Cover image</summary>
            <div className="blog-writer-panel-body">
              <div className="blog-writer-cover-preview">
                {coverUrl && busy !== "cover" ? (
                  <Image
                    src={coverUrl}
                    alt={coverAlt || content.title || "Cover"}
                    fill
                    className="object-cover"
                    unoptimized
                  />
                ) : null}
                {busy === "cover" ? (
                  <div className="blog-writer-cover-loading" aria-live="polite">
                    <span className="blog-image-placeholder-spinner" aria-hidden />
                    <span>Generating cover…</span>
                  </div>
                ) : !coverUrl ? (
                  <span className="blog-writer-cover-empty">No cover yet</span>
                ) : null}
              </div>

              <div className="blog-writer-sidebar-field">
                <Label htmlFor="cover-prompt">Image description</Label>
                <Input
                  id="cover-prompt"
                  value={coverPrompt}
                  disabled={disabled}
                  onChange={(e) => setCoverPrompt(e.target.value)}
                  placeholder={
                    content.title
                      ? `e.g. Editorial cover about “${content.title}”`
                      : "e.g. Modern abstract CRM dashboard, soft light, no text"
                  }
                />
              </div>

              <div className="flex flex-wrap gap-2">
                <Button type="button" disabled={disabled} onClick={requestCoverGenerate}>
                  {busy === "cover" ? "Generating…" : "Generate cover"}
                </Button>
                <label className="inline-flex">
                  <Button type="button" variant="outline" asChild disabled={disabled}>
                    <span>Upload</span>
                  </Button>
                  <input
                    ref={coverUploadRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    className="sr-only"
                    disabled={disabled}
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      event.target.value = "";
                      if (file) requestCoverUpload(file);
                    }}
                  />
                </label>
                {coverPath ? (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={disabled}
                    className="text-destructive hover:text-destructive"
                    onClick={requestCoverRemove}
                  >
                    Remove
                  </Button>
                ) : null}
              </div>
            </div>
          </details>

          <details className="blog-writer-panel">
            <summary>SEO</summary>
            <div className="blog-writer-panel-body">
              <div className="blog-writer-sidebar-field">
                <Label htmlFor="seo-title">SEO title</Label>
                <Input
                  id="seo-title"
                  value={content.seo_title}
                  disabled={disabled}
                  onChange={(e) => patchContent({ seo_title: e.target.value })}
                  placeholder={content.title || "SEO title"}
                />
              </div>
              <div className="blog-writer-sidebar-field">
                <Label htmlFor="seo-description">SEO description</Label>
                <textarea
                  id="seo-description"
                  value={content.seo_description}
                  disabled={disabled}
                  rows={3}
                  onChange={(e) => patchContent({ seo_description: e.target.value })}
                  placeholder={content.excerpt || "SEO description"}
                  className="min-h-[4.5rem] w-full rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-2)] px-3 py-2 text-[length:var(--text-sm)] text-[var(--fg-1)]"
                />
              </div>
              <div className="blog-writer-sidebar-field">
                <Label htmlFor="post-slug">Slug</Label>
                <Input
                  id="post-slug"
                  value={content.slug}
                  disabled={disabled}
                  onChange={(e) => patchContent({ slug: e.target.value })}
                  placeholder={slugifyBlog(content.title) || "url-slug"}
                />
              </div>
            </div>
          </details>
        </div>
      </aside>

      <ConfirmDialog
        open={mediaConfirm !== null}
        title={
          mediaConfirm?.kind === "inline-remove"
            ? "Remove this image?"
            : mediaConfirm?.kind === "cover-remove"
              ? "Remove cover image?"
              : "Replace cover image?"
        }
        description={
          mediaConfirm?.kind === "inline-remove"
            ? "This permanently deletes the image from storage. You can’t undo this."
            : mediaConfirm?.kind === "cover-remove"
              ? "This permanently deletes the cover from storage and clears it on the post."
              : "The current cover will be permanently deleted from storage and replaced."
        }
        confirmLabel={
          mediaConfirm?.kind === "cover-replace-generate" ||
          mediaConfirm?.kind === "cover-replace-upload"
            ? "Replace"
            : "Delete"
        }
        cancelLabel="Cancel"
        pending={confirmPending}
        onClose={closeMediaConfirm}
        onConfirm={() => void confirmMediaAction()}
      />
    </div>
  );
}
