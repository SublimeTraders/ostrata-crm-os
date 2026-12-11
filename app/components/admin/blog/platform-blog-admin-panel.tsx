// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-nocheck -- OSS stub: blog admin panel references removed blog actions, type checking disabled for stub
"use client";

import { Sparkles } from "lucide-react";
import * as React from "react";

import {
  cancelBlogAiScheduleAction,
  clearFinishedBlogAiSchedulesAction,
  createBlogAiScheduleAction,
  deleteBlogAiScheduleAction,
  deleteBlogCategoryAction,
  deleteBlogPostAction,
  deleteBlogTagAction,
  runBlogAiScheduleNowAction,
  upsertBlogCategoryAction,
  upsertBlogTagAction,
} from "@/app/[locale]/admin/blog/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Link, useRouter } from "@/i18n/navigation";
import type {
  BlogAiSchedule,
  BlogCategory,
  BlogPostStatus,
  BlogPostWithRelations,
  BlogTag,
} from "@/lib/blog/types";
import { translationForLocale } from "@/lib/blog/types";
import { cn } from "@/lib/utils";

type PlatformBlogAdminPanelProps = {
  posts: BlogPostWithRelations[];
  categories: BlogCategory[];
  tags: BlogTag[];
  schedules: BlogAiSchedule[];
};

type TabId = "posts" | "categories" | "tags" | "schedules";

const TAB_IDS: TabId[] = ["posts", "categories", "tags", "schedules"];

function tabFromSearch(): TabId {
  if (typeof window === "undefined") return "posts";
  const value = new URLSearchParams(window.location.search).get("tab");
  return TAB_IDS.includes(value as TabId) ? (value as TabId) : "posts";
}

const STATUS_OPTIONS: Array<{ value: BlogPostStatus | "all"; label: string }> = [
  { value: "all", label: "All" },
  { value: "draft", label: "Draft" },
  { value: "scheduled", label: "Scheduled" },
  { value: "published", label: "Published" },
  { value: "archived", label: "Archived" },
];

function fromDatetimeLocalValue(value: string): string | null {
  if (!value.trim()) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

function formatWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function postTitle(post: BlogPostWithRelations): string {
  return translationForLocale(post.translations, "en")?.title || "(Untitled)";
}

function statusBadgeClass(status: BlogPostStatus): string {
  switch (status) {
    case "published":
      return "bg-[color-mix(in_oklch,var(--success)_14%,transparent)] text-[var(--success)]";
    case "scheduled":
      return "bg-[color-mix(in_oklch,var(--accent)_14%,transparent)] text-[var(--accent)]";
    case "archived":
      return "bg-[var(--surface-3)] text-[var(--fg-3)]";
    default:
      return "bg-[var(--surface-2)] text-[var(--fg-3)]";
  }
}

function scheduleStatusClass(status: BlogAiSchedule["status"]): string {
  switch (status) {
    case "completed":
      return "bg-[color-mix(in_oklch,var(--success)_14%,transparent)] text-[var(--success)]";
    case "failed":
      return "bg-[color-mix(in_oklch,var(--destructive)_14%,transparent)] text-destructive";
    case "running":
      return "bg-[color-mix(in_oklch,var(--accent)_14%,transparent)] text-[var(--accent)]";
    case "cancelled":
      return "bg-[var(--surface-3)] text-[var(--fg-3)]";
    default:
      return "bg-[var(--surface-2)] text-[var(--fg-2)]";
  }
}

export function PlatformBlogAdminPanel({
  posts,
  categories,
  tags,
  schedules,
}: PlatformBlogAdminPanelProps) {
  const router = useRouter();
  const [tab, setTab] = React.useState<TabId>(tabFromSearch);
  const [pending, startTransition] = React.useTransition();
  const [error, setError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState<string | null>(null);

  const [statusFilter, setStatusFilter] = React.useState<BlogPostStatus | "all">("all");
  const [search, setSearch] = React.useState("");

  const [editingCategoryId, setEditingCategoryId] = React.useState<string | null>(null);
  const [catSlug, setCatSlug] = React.useState("");
  const [catNameEn, setCatNameEn] = React.useState("");
  const [catNameFr, setCatNameFr] = React.useState("");
  const [catDescEn, setCatDescEn] = React.useState("");
  const [catDescFr, setCatDescFr] = React.useState("");
  const [catSortOrder, setCatSortOrder] = React.useState("0");

  const [editingTagId, setEditingTagId] = React.useState<string | null>(null);
  const [tagSlug, setTagSlug] = React.useState("");
  const [tagNameEn, setTagNameEn] = React.useState("");
  const [tagNameFr, setTagNameFr] = React.useState("");

  const [aiTopic, setAiTopic] = React.useState("");
  const [aiKeywords, setAiKeywords] = React.useState("");
  const [aiOutline, setAiOutline] = React.useState("");
  const [aiTone, setAiTone] = React.useState("");
  const [aiScheduledFor, setAiScheduledFor] = React.useState("");
  const [aiAutoPublish, setAiAutoPublish] = React.useState(false);
  const [aiGenerateCover, setAiGenerateCover] = React.useState(true);
  const [aiInlineCount, setAiInlineCount] = React.useState("0");
  const [aiRunImmediately, setAiRunImmediately] = React.useState(true);

  const filteredPosts = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return posts.filter((post) => {
      if (statusFilter !== "all" && post.status !== statusFilter) return false;
      if (!q) return true;
      return post.translations.some(
        (t) =>
          t.title.toLowerCase().includes(q) ||
          t.slug.toLowerCase().includes(q) ||
          t.excerpt.toLowerCase().includes(q),
      );
    });
  }, [posts, search, statusFilter]);

  function resetCategoryForm() {
    setEditingCategoryId(null);
    setCatSlug("");
    setCatNameEn("");
    setCatNameFr("");
    setCatDescEn("");
    setCatDescFr("");
    setCatSortOrder("0");
  }

  function loadCategoryForEdit(category: BlogCategory) {
    setEditingCategoryId(category.id);
    setCatSlug(category.slug);
    setCatNameEn(category.name_en);
    setCatNameFr(category.name_fr);
    setCatDescEn(category.description_en ?? "");
    setCatDescFr(category.description_fr ?? "");
    setCatSortOrder(String(category.sort_order));
    setError(null);
    setSuccess(null);
  }

  function resetTagForm() {
    setEditingTagId(null);
    setTagSlug("");
    setTagNameEn("");
    setTagNameFr("");
  }

  function loadTagForEdit(tag: BlogTag) {
    setEditingTagId(tag.id);
    setTagSlug(tag.slug);
    setTagNameEn(tag.name_en);
    setTagNameFr(tag.name_fr);
    setError(null);
    setSuccess(null);
  }

  function selectTab(next: TabId) {
    setTab(next);
    setError(null);
    setSuccess(null);
    const url = new URL(window.location.href);
    if (next === "posts") url.searchParams.delete("tab");
    else url.searchParams.set("tab", next);
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  }

  function reloadOnSuccess(message: string) {
    setSuccess(message);
    // Soft refresh keeps the current tab (full reload was bouncing back to Posts).
    router.refresh();
  }

  function openGeneratedPost(postId: string) {
    setSuccess("AI post generated. Opening draft…");
    router.push({
      pathname: "/admin/blog/[postId]",
      params: { postId },
    });
  }

  const tabs: Array<{ id: TabId; label: string }> = [
    { id: "posts", label: "Posts" },
    { id: "categories", label: "Categories" },
    { id: "tags", label: "Tags" },
    { id: "schedules", label: "AI schedules" },
  ];

  return (
    <div className="flex flex-col gap-[length:var(--space-6)]">
      <div className="flex flex-wrap items-center gap-[length:var(--space-3)]">
        {tabs.map((item) => (
          <Button
            key={item.id}
            type="button"
            size="sm"
            variant={tab === item.id ? "default" : "outline"}
            onClick={() => {
              selectTab(item.id);
            }}
          >
            {item.label}
          </Button>
        ))}
        {tab === "posts" ? (
          <Button type="button" size="sm" className="ml-auto" asChild>
            <Link href="/admin/blog/new">New post</Link>
          </Button>
        ) : null}
      </div>

      {error ? (
        <p className="text-[length:var(--text-xs)] text-destructive" role="alert">
          {error}
        </p>
      ) : null}
      {success ? (
        <p className="text-[length:var(--text-xs)] text-[var(--success)]" role="status">
          {success}
        </p>
      ) : null}

      {tab === "posts" ? (
        <section
          aria-labelledby="blog-posts-heading"
          className="overflow-hidden rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)]"
        >
          <div className="border-b border-[var(--border-1)] px-[length:var(--space-4)] py-[length:var(--space-3)]">
            <div className="flex flex-wrap items-center justify-between gap-[length:var(--space-3)]">
              <h3
                id="blog-posts-heading"
                className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]"
              >
                Posts
              </h3>
              <p className="font-mono text-[length:var(--text-2xs)] tabular-nums text-[var(--fg-4)]">
                {filteredPosts.length}/{posts.length}
              </p>
            </div>
            <div className="mt-[length:var(--space-3)] grid gap-[length:var(--space-3)] sm:grid-cols-[minmax(0,12rem)_minmax(0,1fr)]">
              <div className="flex min-w-0 flex-col gap-[length:var(--space-2)]">
                <Label htmlFor="blog-status-filter">Status</Label>
                <select
                  id="blog-status-filter"
                  className="h-9 w-full rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-2)] px-3 text-[length:var(--text-sm)] text-[var(--fg-1)]"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as BlogPostStatus | "all")}
                >
                  {STATUS_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex min-w-0 flex-col gap-[length:var(--space-2)]">
                <Label htmlFor="blog-post-search">Search</Label>
                <Input
                  id="blog-post-search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Title, slug, or excerpt…"
                  autoComplete="off"
                />
              </div>
            </div>
          </div>

          <div className="overflow-auto">
            {posts.length === 0 ? (
              <p className="px-[length:var(--space-4)] py-[length:var(--space-5)] text-[length:var(--text-sm)] text-[var(--fg-3)]">
                No posts yet. Create one or schedule AI generation.
              </p>
            ) : filteredPosts.length === 0 ? (
              <p className="px-[length:var(--space-4)] py-[length:var(--space-5)] text-[length:var(--text-sm)] text-[var(--fg-3)]">
                No posts match your filters.
              </p>
            ) : (
              <table className="w-full min-w-[44rem] border-collapse text-left text-[length:var(--text-sm)]">
                <thead className="bg-[var(--surface-2)] text-[length:var(--text-2xs)] uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Title</th>
                    <th className="px-3 py-2 font-semibold">Status</th>
                    <th className="px-3 py-2 font-semibold">Updated</th>
                    <th className="px-3 py-2 font-semibold">Scheduled</th>
                    <th className="px-3 py-2 font-semibold" />
                  </tr>
                </thead>
                <tbody>
                  {filteredPosts.map((post) => (
                    <tr key={post.id} className="border-t border-[var(--border-1)]">
                      <td className="px-3 py-2">
                        <Link
                          href={{ pathname: "/admin/blog/[postId]", params: { postId: post.id } }}
                          className="font-medium text-[var(--fg-1)] hover:text-[var(--accent)] hover:underline"
                        >
                          {postTitle(post)}
                        </Link>
                      </td>
                      <td className="px-3 py-2">
                        <span
                          className={cn(
                            "rounded-[length:var(--radius-xs)] px-1.5 py-px font-mono text-[length:var(--text-2xs)] uppercase",
                            statusBadgeClass(post.status),
                          )}
                        >
                          {post.status}
                        </span>
                      </td>
                      <td className="px-3 py-2 font-mono text-[length:var(--text-xs)] text-[var(--fg-3)]">
                        {formatWhen(post.updated_at)}
                      </td>
                      <td className="px-3 py-2 font-mono text-[length:var(--text-xs)] text-[var(--fg-3)]">
                        {post.scheduled_for ? formatWhen(post.scheduled_for) : "—"}
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex flex-wrap gap-[length:var(--space-2)]">
                          <Button type="button" size="sm" variant="outline" asChild>
                            <Link
                              href={{
                                pathname: "/admin/blog/[postId]",
                                params: { postId: post.id },
                              }}
                            >
                              Edit
                            </Link>
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={pending}
                            className="text-destructive hover:text-destructive"
                            onClick={() => {
                              if (!window.confirm(`Delete "${postTitle(post)}"?`)) return;
                              setError(null);
                              startTransition(async () => {
                                const result = await deleteBlogPostAction(post.id);
                                if (!result.ok) {
                                  setError(result.error);
                                  return;
                                }
                                reloadOnSuccess("Post deleted.");
                              });
                            }}
                          >
                            Delete
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>
      ) : null}

      {tab === "categories" ? (
        <div className="grid items-start gap-[length:var(--space-6)] lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]">
          <section className="rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] px-[length:var(--space-6)] py-[length:var(--space-5)]">
            <h3 className="text-[length:var(--text-sm)] font-semibold text-[var(--fg-1)]">
              {editingCategoryId ? "Edit category" : "New category"}
            </h3>
            <form
              className="mt-[length:var(--space-5)] flex flex-col gap-[length:var(--space-4)]"
              onSubmit={(e) => {
                e.preventDefault();
                setError(null);
                startTransition(async () => {
                  const result = await upsertBlogCategoryAction({
                    id: editingCategoryId ?? undefined,
                    slug: catSlug,
                    name_en: catNameEn,
                    name_fr: catNameFr,
                    description_en: catDescEn || null,
                    description_fr: catDescFr || null,
                    sort_order: Number(catSortOrder) || 0,
                  });
                  if (!result.ok) {
                    setError(result.error);
                    return;
                  }
                  reloadOnSuccess(editingCategoryId ? "Category updated." : "Category created.");
                });
              }}
            >
              <div className="grid gap-[length:var(--space-4)] sm:grid-cols-2">
                <div className="flex min-w-0 flex-col gap-[length:var(--space-2)]">
                  <Label htmlFor="cat-name-en">Name (EN)</Label>
                  <Input
                    id="cat-name-en"
                    value={catNameEn}
                    onChange={(e) => setCatNameEn(e.target.value)}
                    required
                    disabled={pending}
                  />
                </div>
                <div className="flex min-w-0 flex-col gap-[length:var(--space-2)]">
                  <Label htmlFor="cat-name-fr">Name (FR)</Label>
                  <Input
                    id="cat-name-fr"
                    value={catNameFr}
                    onChange={(e) => setCatNameFr(e.target.value)}
                    disabled={pending}
                  />
                </div>
              </div>
              <div className="flex min-w-0 flex-col gap-[length:var(--space-2)]">
                <Label htmlFor="cat-slug">Slug</Label>
                <Input
                  id="cat-slug"
                  value={catSlug}
                  onChange={(e) => setCatSlug(e.target.value)}
                  placeholder="Auto from name if empty"
                  disabled={pending}
                />
              </div>
              <div className="grid gap-[length:var(--space-4)] sm:grid-cols-2">
                <div className="flex min-w-0 flex-col gap-[length:var(--space-2)]">
                  <Label htmlFor="cat-desc-en">Description (EN)</Label>
                  <Input
                    id="cat-desc-en"
                    value={catDescEn}
                    onChange={(e) => setCatDescEn(e.target.value)}
                    disabled={pending}
                  />
                </div>
                <div className="flex min-w-0 flex-col gap-[length:var(--space-2)]">
                  <Label htmlFor="cat-desc-fr">Description (FR)</Label>
                  <Input
                    id="cat-desc-fr"
                    value={catDescFr}
                    onChange={(e) => setCatDescFr(e.target.value)}
                    disabled={pending}
                  />
                </div>
              </div>
              <div className="flex min-w-0 flex-col gap-[length:var(--space-2)] sm:max-w-[8rem]">
                <Label htmlFor="cat-sort">Sort order</Label>
                <Input
                  id="cat-sort"
                  type="number"
                  value={catSortOrder}
                  onChange={(e) => setCatSortOrder(e.target.value)}
                  disabled={pending}
                />
              </div>
              <div className="flex flex-wrap gap-[length:var(--space-3)]">
                <Button type="submit" disabled={pending}>
                  {editingCategoryId ? "Save category" : "Create category"}
                </Button>
                {editingCategoryId ? (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={pending}
                    onClick={resetCategoryForm}
                  >
                    Cancel
                  </Button>
                ) : null}
              </div>
            </form>
          </section>

          <section className="overflow-hidden rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)]">
            <div className="border-b border-[var(--border-1)] px-[length:var(--space-4)] py-[length:var(--space-3)]">
              <h3 className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]">
                Categories ({categories.length})
              </h3>
            </div>
            <div className="overflow-auto">
              {categories.length === 0 ? (
                <p className="px-[length:var(--space-4)] py-[length:var(--space-5)] text-[length:var(--text-sm)] text-[var(--fg-3)]">
                  No categories yet.
                </p>
              ) : (
                <table className="w-full min-w-[32rem] border-collapse text-left text-[length:var(--text-sm)]">
                  <thead className="bg-[var(--surface-2)] text-[length:var(--text-2xs)] uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]">
                    <tr>
                      <th className="px-3 py-2 font-semibold">Name</th>
                      <th className="px-3 py-2 font-semibold">Slug</th>
                      <th className="px-3 py-2 font-semibold">Order</th>
                      <th className="px-3 py-2 font-semibold" />
                    </tr>
                  </thead>
                  <tbody>
                    {categories.map((category) => (
                      <tr
                        key={category.id}
                        className={cn(
                          "border-t border-[var(--border-1)]",
                          editingCategoryId === category.id && "bg-[var(--accent-soft)]",
                        )}
                      >
                        <td className="px-3 py-2 text-[var(--fg-1)]">{category.name_en}</td>
                        <td className="px-3 py-2 font-mono text-[length:var(--text-xs)] text-[var(--fg-3)]">
                          {category.slug}
                        </td>
                        <td className="px-3 py-2 tabular-nums">{category.sort_order}</td>
                        <td className="px-3 py-2">
                          <div className="flex flex-wrap gap-[length:var(--space-2)]">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={pending}
                              onClick={() => loadCategoryForEdit(category)}
                            >
                              Edit
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={pending}
                              className="text-destructive hover:text-destructive"
                              onClick={() => {
                                if (!window.confirm(`Delete category "${category.name_en}"?`)) return;
                                startTransition(async () => {
                                  const result = await deleteBlogCategoryAction(category.id);
                                  if (!result.ok) {
                                    setError(result.error);
                                    return;
                                  }
                                  reloadOnSuccess("Category deleted.");
                                });
                              }}
                            >
                              Delete
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </section>
        </div>
      ) : null}

      {tab === "tags" ? (
        <div className="grid items-start gap-[length:var(--space-6)] lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]">
          <section className="rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] px-[length:var(--space-6)] py-[length:var(--space-5)]">
            <h3 className="text-[length:var(--text-sm)] font-semibold text-[var(--fg-1)]">
              {editingTagId ? "Edit tag" : "New tag"}
            </h3>
            <form
              className="mt-[length:var(--space-5)] flex flex-col gap-[length:var(--space-4)]"
              onSubmit={(e) => {
                e.preventDefault();
                setError(null);
                startTransition(async () => {
                  const result = await upsertBlogTagAction({
                    id: editingTagId ?? undefined,
                    slug: tagSlug,
                    name_en: tagNameEn,
                    name_fr: tagNameFr,
                  });
                  if (!result.ok) {
                    setError(result.error);
                    return;
                  }
                  reloadOnSuccess(editingTagId ? "Tag updated." : "Tag created.");
                });
              }}
            >
              <div className="grid gap-[length:var(--space-4)] sm:grid-cols-2">
                <div className="flex min-w-0 flex-col gap-[length:var(--space-2)]">
                  <Label htmlFor="tag-name-en">Name (EN)</Label>
                  <Input
                    id="tag-name-en"
                    value={tagNameEn}
                    onChange={(e) => setTagNameEn(e.target.value)}
                    required
                    disabled={pending}
                  />
                </div>
                <div className="flex min-w-0 flex-col gap-[length:var(--space-2)]">
                  <Label htmlFor="tag-name-fr">Name (FR)</Label>
                  <Input
                    id="tag-name-fr"
                    value={tagNameFr}
                    onChange={(e) => setTagNameFr(e.target.value)}
                    disabled={pending}
                  />
                </div>
              </div>
              <div className="flex min-w-0 flex-col gap-[length:var(--space-2)]">
                <Label htmlFor="tag-slug">Slug</Label>
                <Input
                  id="tag-slug"
                  value={tagSlug}
                  onChange={(e) => setTagSlug(e.target.value)}
                  placeholder="Auto from name if empty"
                  disabled={pending}
                />
              </div>
              <div className="flex flex-wrap gap-[length:var(--space-3)]">
                <Button type="submit" disabled={pending}>
                  {editingTagId ? "Save tag" : "Create tag"}
                </Button>
                {editingTagId ? (
                  <Button type="button" variant="outline" disabled={pending} onClick={resetTagForm}>
                    Cancel
                  </Button>
                ) : null}
              </div>
            </form>
          </section>

          <section className="overflow-hidden rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)]">
            <div className="border-b border-[var(--border-1)] px-[length:var(--space-4)] py-[length:var(--space-3)]">
              <h3 className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]">
                Tags ({tags.length})
              </h3>
            </div>
            <div className="overflow-auto">
              {tags.length === 0 ? (
                <p className="px-[length:var(--space-4)] py-[length:var(--space-5)] text-[length:var(--text-sm)] text-[var(--fg-3)]">
                  No tags yet.
                </p>
              ) : (
                <table className="w-full min-w-[28rem] border-collapse text-left text-[length:var(--text-sm)]">
                  <thead className="bg-[var(--surface-2)] text-[length:var(--text-2xs)] uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]">
                    <tr>
                      <th className="px-3 py-2 font-semibold">Name</th>
                      <th className="px-3 py-2 font-semibold">Slug</th>
                      <th className="px-3 py-2 font-semibold" />
                    </tr>
                  </thead>
                  <tbody>
                    {tags.map((tag) => (
                      <tr
                        key={tag.id}
                        className={cn(
                          "border-t border-[var(--border-1)]",
                          editingTagId === tag.id && "bg-[var(--accent-soft)]",
                        )}
                      >
                        <td className="px-3 py-2 text-[var(--fg-1)]">{tag.name_en}</td>
                        <td className="px-3 py-2 font-mono text-[length:var(--text-xs)] text-[var(--fg-3)]">
                          {tag.slug}
                        </td>
                        <td className="px-3 py-2">
                          <div className="flex flex-wrap gap-[length:var(--space-2)]">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={pending}
                              onClick={() => loadTagForEdit(tag)}
                            >
                              Edit
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={pending}
                              className="text-destructive hover:text-destructive"
                              onClick={() => {
                                if (!window.confirm(`Delete tag "${tag.name_en}"?`)) return;
                                startTransition(async () => {
                                  const result = await deleteBlogTagAction(tag.id);
                                  if (!result.ok) {
                                    setError(result.error);
                                    return;
                                  }
                                  reloadOnSuccess("Tag deleted.");
                                });
                              }}
                            >
                              Delete
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </section>
        </div>
      ) : null}

      {tab === "schedules" ? (
        <div className="grid items-start gap-[length:var(--space-6)] lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]">
          <section className="rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] px-[length:var(--space-6)] py-[length:var(--space-5)]">
            <div className="flex items-center gap-[length:var(--space-2)]">
              <Sparkles className="h-4 w-4 text-[var(--accent)]" />
              <h3 className="text-[length:var(--text-sm)] font-semibold text-[var(--fg-1)]">
                Schedule AI post
              </h3>
            </div>
            <p className="mt-[length:var(--space-2)] text-[length:var(--text-xs)] text-[var(--fg-3)]">
              Generate a bilingual draft (EN+FR) with optional cover and inline images. Use
              Generate now for immediate runs, or schedule for later (Vercel cron every 5 minutes
              in production).
            </p>
            <form
              className="mt-[length:var(--space-5)] flex flex-col gap-[length:var(--space-4)]"
              onSubmit={(e) => {
                e.preventDefault();
                setError(null);
                setSuccess(null);
                const scheduledIso = fromDatetimeLocalValue(aiScheduledFor);
                if (!aiRunImmediately && !scheduledIso) {
                  setError("Scheduled time is required when not generating immediately.");
                  return;
                }
                startTransition(async () => {
                  const keywords = aiKeywords
                    .split(",")
                    .map((k) => k.trim())
                    .filter(Boolean);
                  const result = await createBlogAiScheduleAction({
                    brief: {
                      topic: aiTopic,
                      keywords: keywords.length ? keywords : undefined,
                      outline: aiOutline || undefined,
                      tone: aiTone || undefined,
                      auto_publish: aiAutoPublish,
                      generate_cover: aiGenerateCover,
                      inline_image_count: Math.max(0, Math.min(3, Number(aiInlineCount) || 0)),
                    },
                    scheduled_for: scheduledIso ?? new Date().toISOString(),
                    run_immediately: aiRunImmediately,
                  });
                  if (!result.ok) {
                    setError(result.error);
                    return;
                  }
                  setAiTopic("");
                  setAiKeywords("");
                  setAiOutline("");
                  setAiTone("");
                  setAiScheduledFor("");
                  setAiAutoPublish(false);
                  setAiGenerateCover(true);
                  setAiInlineCount("0");
                  setAiRunImmediately(true);
                  if (result.data.postId) {
                    openGeneratedPost(result.data.postId);
                    return;
                  }
                  reloadOnSuccess(
                    aiRunImmediately
                      ? "AI generation finished."
                      : "AI schedule queued for cron.",
                  );
                });
              }}
            >
              <p className="text-[length:var(--text-xs)] text-[var(--fg-3)]">
                Models are auto-routed by the platform AI quality preset.
              </p>
              <div className="flex min-w-0 flex-col gap-[length:var(--space-2)]">
                <Label htmlFor="ai-topic">Topic</Label>
                <Input
                  id="ai-topic"
                  value={aiTopic}
                  onChange={(e) => setAiTopic(e.target.value)}
                  required
                  disabled={pending}
                />
              </div>
              <div className="flex min-w-0 flex-col gap-[length:var(--space-2)]">
                <Label htmlFor="ai-keywords">Keywords (comma-separated)</Label>
                <Input
                  id="ai-keywords"
                  value={aiKeywords}
                  onChange={(e) => setAiKeywords(e.target.value)}
                  placeholder="crm, automation, sales"
                  disabled={pending}
                />
              </div>
              <div className="flex min-w-0 flex-col gap-[length:var(--space-2)]">
                <Label htmlFor="ai-outline">Outline</Label>
                <textarea
                  id="ai-outline"
                  value={aiOutline}
                  onChange={(e) => setAiOutline(e.target.value)}
                  rows={4}
                  disabled={pending}
                  className="min-h-[6rem] w-full rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-2)] px-3 py-2 text-[length:var(--text-sm)] text-[var(--fg-1)]"
                />
              </div>
              <div className="flex min-w-0 flex-col gap-[length:var(--space-2)]">
                <Label htmlFor="ai-tone">Tone</Label>
                <Input
                  id="ai-tone"
                  value={aiTone}
                  onChange={(e) => setAiTone(e.target.value)}
                  placeholder="precise, minimal"
                  disabled={pending}
                />
              </div>
              <div className="flex min-w-0 flex-col gap-[length:var(--space-2)]">
                <Label htmlFor="ai-run-immediately">Generate now</Label>
                <div className="flex h-9 items-center gap-[length:var(--space-3)]">
                  <Switch
                    id="ai-run-immediately"
                    checked={aiRunImmediately}
                    onCheckedChange={setAiRunImmediately}
                    disabled={pending}
                  />
                  <span className="text-[length:var(--text-xs)] text-[var(--fg-3)]">
                    Run immediately instead of waiting for cron
                  </span>
                </div>
              </div>
              <div className="flex min-w-0 flex-col gap-[length:var(--space-2)]">
                <Label htmlFor="ai-scheduled-for">Run at</Label>
                <Input
                  id="ai-scheduled-for"
                  type="datetime-local"
                  value={aiScheduledFor}
                  onChange={(e) => setAiScheduledFor(e.target.value)}
                  required={!aiRunImmediately}
                  disabled={pending || aiRunImmediately}
                />
              </div>
              <div className="grid gap-[length:var(--space-4)] sm:grid-cols-2">
                <div className="flex min-w-0 flex-col gap-[length:var(--space-2)]">
                  <Label htmlFor="ai-auto-publish">Auto-publish</Label>
                  <div className="flex h-9 items-center">
                    <Switch
                      id="ai-auto-publish"
                      checked={aiAutoPublish}
                      onCheckedChange={setAiAutoPublish}
                      disabled={pending}
                    />
                  </div>
                </div>
                <div className="flex min-w-0 flex-col gap-[length:var(--space-2)]">
                  <Label htmlFor="ai-generate-cover">Generate cover</Label>
                  <div className="flex h-9 items-center">
                    <Switch
                      id="ai-generate-cover"
                      checked={aiGenerateCover}
                      onCheckedChange={setAiGenerateCover}
                      disabled={pending}
                    />
                  </div>
                </div>
              </div>
              <div className="flex min-w-0 flex-col gap-[length:var(--space-2)] sm:max-w-[8rem]">
                <Label htmlFor="ai-inline-count">Inline images (0–3)</Label>
                <Input
                  id="ai-inline-count"
                  type="number"
                  min={0}
                  max={3}
                  value={aiInlineCount}
                  onChange={(e) => setAiInlineCount(e.target.value)}
                  disabled={pending}
                />
              </div>
              <Button type="submit" disabled={pending}>
                {pending
                  ? aiRunImmediately
                    ? "Generating… (1–3 min)"
                    : "Scheduling…"
                  : aiRunImmediately
                    ? "Generate now"
                    : "Schedule generation"}
              </Button>
            </form>
          </section>

          <section className="overflow-hidden rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)]">
            <div className="flex flex-wrap items-center justify-between gap-[length:var(--space-3)] border-b border-[var(--border-1)] px-[length:var(--space-4)] py-[length:var(--space-3)]">
              <h3 className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]">
                Queue ({schedules.length})
              </h3>
              {schedules.some((s) =>
                ["cancelled", "completed", "failed"].includes(s.status),
              ) ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={pending}
                  onClick={() => {
                    setError(null);
                    setSuccess(null);
                    startTransition(async () => {
                      const result = await clearFinishedBlogAiSchedulesAction();
                      if (!result.ok) {
                        setError(result.error);
                        return;
                      }
                      reloadOnSuccess(
                        result.data.removed
                          ? `Cleared ${result.data.removed} finished job${result.data.removed === 1 ? "" : "s"}.`
                          : "Nothing to clear.",
                      );
                    });
                  }}
                >
                  Clear finished
                </Button>
              ) : null}
            </div>
            <div className="overflow-auto">
              {schedules.length === 0 ? (
                <p className="px-[length:var(--space-4)] py-[length:var(--space-5)] text-[length:var(--text-sm)] text-[var(--fg-3)]">
                  No AI schedules yet.
                </p>
              ) : (
                <table className="w-full min-w-[40rem] border-collapse text-left text-[length:var(--text-sm)]">
                  <thead className="bg-[var(--surface-2)] text-[length:var(--text-2xs)] uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]">
                    <tr>
                      <th className="px-3 py-2 font-semibold">Topic</th>
                      <th className="px-3 py-2 font-semibold">Run at</th>
                      <th className="px-3 py-2 font-semibold">Status</th>
                      <th className="px-3 py-2 font-semibold">Result</th>
                      <th className="px-3 py-2 font-semibold" />
                    </tr>
                  </thead>
                  <tbody>
                    {schedules.map((schedule) => (
                      <tr key={schedule.id} className="border-t border-[var(--border-1)]">
                        <td className="px-3 py-2 text-[var(--fg-1)]">{schedule.brief.topic}</td>
                        <td className="px-3 py-2 font-mono text-[length:var(--text-xs)] text-[var(--fg-3)]">
                          {formatWhen(schedule.scheduled_for)}
                        </td>
                        <td className="px-3 py-2">
                          <span
                            className={cn(
                              "rounded-[length:var(--radius-xs)] px-1.5 py-px font-mono text-[length:var(--text-2xs)] uppercase",
                              scheduleStatusClass(schedule.status),
                            )}
                          >
                            {schedule.status}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-[length:var(--text-xs)] text-[var(--fg-3)]">
                          {schedule.result_post_id ? (
                            <Link
                              href={{
                                pathname: "/admin/blog/[postId]",
                                params: { postId: schedule.result_post_id },
                              }}
                              className="text-[var(--accent)] hover:underline"
                            >
                              View post
                            </Link>
                          ) : schedule.error ? (
                            <span className="text-destructive">{schedule.error}</span>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td className="px-3 py-2">
                          {schedule.status === "pending" ? (
                            <div className="flex flex-wrap gap-[length:var(--space-2)]">
                              <Button
                                type="button"
                                size="sm"
                                disabled={pending}
                                onClick={() => {
                                  setError(null);
                                  setSuccess(null);
                                  startTransition(async () => {
                                    const result = await runBlogAiScheduleNowAction(schedule.id);
                                    if (!result.ok) {
                                      setError(result.error);
                                      return;
                                    }
                                    if (result.data.postId) {
                                      openGeneratedPost(result.data.postId);
                                      return;
                                    }
                                    reloadOnSuccess("AI generation finished.");
                                  });
                                }}
                              >
                                {pending ? "Running…" : "Run now"}
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={pending}
                                onClick={() => {
                                  startTransition(async () => {
                                    const result = await cancelBlogAiScheduleAction(schedule.id);
                                    if (!result.ok) {
                                      setError(result.error);
                                      return;
                                    }
                                    reloadOnSuccess("Schedule cancelled.");
                                  });
                                }}
                              >
                                Cancel
                              </Button>
                            </div>
                          ) : schedule.status === "running" ? null : (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={pending}
                              onClick={() => {
                                startTransition(async () => {
                                  const result = await deleteBlogAiScheduleAction(schedule.id);
                                  if (!result.ok) {
                                    setError(result.error);
                                    return;
                                  }
                                  reloadOnSuccess("Removed from queue.");
                                });
                              }}
                            >
                              Remove
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </section>
        </div>
      ) : null}
    </div>
  );
}
