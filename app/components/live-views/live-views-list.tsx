"use client";

import { LayoutGrid, List, SearchIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState } from "react";

import { deleteLiveViewAction } from "@/app/[locale]/dashboard/views/actions";
import { LiveViewCard } from "@/components/live-views/live-view-card";
import { LiveViewListRow } from "@/components/live-views/live-view-list-row";
import { LiveViewPreviewBackfillProvider } from "@/components/live-views/live-view-preview-backfill";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Link } from "@/i18n/navigation";
import {
  LIVE_VIEWS_LAYOUT_STORAGE_KEY,
  LIVE_VIEWS_PAGE_SIZE,
  type LiveViewsLayoutMode,
} from "@/lib/live-views/live-view-list-helpers";
import type { LiveViewListItemDisplay } from "@/lib/live-views/types";
import { cn } from "@/lib/utils";

type Props = {
  items: LiveViewListItemDisplay[];
};

const LAYOUT_MODE_IDS = ["grid", "list"] as const;

function LiveViewsLayoutToggle({
  mode,
  onChange,
}: {
  mode: LiveViewsLayoutMode;
  onChange: (mode: LiveViewsLayoutMode) => void;
}) {
  const t = useTranslations("views");

  return (
    <div
      className="live-views-layout-toggle flex shrink-0 rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-2)] p-0.5"
      role="group"
      aria-label={t("layout")}
    >
      {LAYOUT_MODE_IDS.map((id) => {
        const active = mode === id;
        const label = id === "grid" ? t("layoutGrid") : t("layoutList");
        const Icon = id === "grid" ? LayoutGrid : List;
        return (
          <button
            key={id}
            type="button"
            aria-pressed={active}
            aria-label={t("layoutView", { layout: label })}
            title={t("layoutView", { layout: label })}
            className={cn(
              "inline-flex h-8 w-8 items-center justify-center rounded-[calc(var(--radius-sm)-2px)] text-[var(--fg-3)] transition-colors",
              active && "bg-[var(--surface-1)] text-[var(--fg-1)] shadow-[var(--shadow-1)]",
              !active && "hover:text-[var(--fg-2)]",
            )}
            onClick={() => onChange(id)}
          >
            <Icon className="size-4" strokeWidth={1.75} aria-hidden />
          </button>
        );
      })}
    </div>
  );
}

function matchesLiveViewSearch(item: LiveViewListItemDisplay, query: string): boolean {
  const normalized = query.trim().toLowerCase();
  if (!normalized) {
    return true;
  }

  return (
    item.title.toLowerCase().includes(normalized) ||
    item.description.toLowerCase().includes(normalized) ||
    item.ownerDisplayName.toLowerCase().includes(normalized) ||
    item.editedAtLabel.toLowerCase().includes(normalized)
  );
}

export function LiveViewsList({ items }: Props) {
  const t = useTranslations("views");
  const router = useRouter();
  const searchInputId = useId();
  const loadMoreRef = useRef<HTMLDivElement>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [layoutMode, setLayoutMode] = useState<LiveViewsLayoutMode>(() => {
    if (typeof window === "undefined") return "grid";
    const stored = localStorage.getItem(LIVE_VIEWS_LAYOUT_STORAGE_KEY);
    return stored === "grid" || stored === "list" ? stored : "grid";
  });
  const [visibleCount, setVisibleCount] = useState(LIVE_VIEWS_PAGE_SIZE);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<{
    viewId: string;
    title: string;
  } | null>(null);

  const filteredItems = useMemo(
    () => items.filter((item) => matchesLiveViewSearch(item, searchQuery)),
    [items, searchQuery],
  );

  const listResetKey = `${searchQuery}\0${layoutMode}\0${items.length}`;
  const [prevListResetKey, setPrevListResetKey] = useState(listResetKey);
  if (listResetKey !== prevListResetKey) {
    setPrevListResetKey(listResetKey);
    if (visibleCount !== LIVE_VIEWS_PAGE_SIZE) setVisibleCount(LIVE_VIEWS_PAGE_SIZE);
  }

  const visibleItems = filteredItems.slice(0, visibleCount);
  const hasMore = visibleCount < filteredItems.length;

  useEffect(() => {
    const sentinel = loadMoreRef.current;
    if (!sentinel || !hasMore) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount((prev) =>
            Math.min(prev + LIVE_VIEWS_PAGE_SIZE, filteredItems.length),
          );
        }
      },
      { rootMargin: "240px" },
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, filteredItems.length]);

  const isSearching = searchQuery.trim().length > 0;

  const listHeading = (() => {
    if (items.length === 0) {
      return null;
    }

    if (isSearching) {
      if (filteredItems.length === 0) {
        return t("noMatchingViews");
      }

      return t("viewCountFiltered", {
        filtered: filteredItems.length,
        total: items.length,
      });
    }

    return t("viewCount", { count: items.length });
  })();

  function handleLayoutChange(mode: LiveViewsLayoutMode) {
    setLayoutMode(mode);
    localStorage.setItem(LIVE_VIEWS_LAYOUT_STORAGE_KEY, mode);
  }

  async function handleDeleteConfirmed() {
    if (!deleteConfirm) return;
    const { viewId } = deleteConfirm;
    setDeletingId(viewId);
    const result = await deleteLiveViewAction(viewId);
    setDeletingId(null);
    if (result.ok) {
      setDeleteConfirm(null);
      router.refresh();
    }
  }

  if (items.length === 0) {
    return (
      <div className="rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] p-[length:var(--space-8)] text-center">
        <p className="text-[length:var(--text-md)] font-medium text-[var(--fg-1)]">{t("emptyTitle")}</p>
        <p className="mt-[length:var(--space-2)] text-[length:var(--text-sm)] text-[var(--fg-3)]">
          {t("emptyBody")}
        </p>
        <Link
          href="/dashboard/operations"
          className="mt-[length:var(--space-4)] inline-flex text-[length:var(--text-sm)] font-medium text-[var(--accent)] hover:underline"
        >
          {t("openOperations")}
        </Link>
      </div>
    );
  }

  return (
    <LiveViewPreviewBackfillProvider>
      <div className="mb-[length:var(--space-4)] flex flex-wrap items-center justify-between gap-[length:var(--space-3)]">
        {listHeading ? (
          <p
            id="live-views-list-heading"
            className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]"
          >
            {listHeading}
          </p>
        ) : (
          <span />
        )}
        <div className="flex w-full items-center gap-[length:var(--space-2)] sm:w-auto">
          <LiveViewsLayoutToggle mode={layoutMode} onChange={handleLayoutChange} />
          <div className="relative min-w-0 flex-1 sm:w-[16rem] sm:flex-none">
            <SearchIcon
              className="pointer-events-none absolute top-1/2 left-[length:var(--space-3)] size-4 -translate-y-1/2 text-[var(--fg-4)]"
              aria-hidden
            />
            <Input
              id={searchInputId}
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder={t("searchPlaceholder")}
              aria-label={t("searchAria")}
              className="h-9 w-full border-[var(--border-1)] bg-[var(--surface-2)] pr-[length:var(--space-3)] pl-9 text-[length:var(--text-sm)]"
            />
          </div>
        </div>
      </div>

      {filteredItems.length === 0 ? (
        <div className="rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] p-[length:var(--space-6)] text-center">
          <p className="text-[length:var(--text-sm)] text-[var(--fg-2)]">
            {t("noSearchResults", { query: searchQuery.trim() })}
          </p>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="mt-[length:var(--space-2)]"
            onClick={() => setSearchQuery("")}
          >
            {t("clearSearch")}
          </Button>
        </div>
      ) : layoutMode === "grid" ? (
        <ul
          className="grid grid-cols-1 gap-[length:var(--space-5)] sm:grid-cols-2 lg:grid-cols-3"
          aria-labelledby="live-views-list-heading"
        >
          {visibleItems.map((item) => (
            <li key={item.id} className="min-h-0">
              <LiveViewCard
                item={item}
                onRequestRemove={() =>
                  setDeleteConfirm({ viewId: item.id, title: item.title })
                }
              />
            </li>
          ))}
        </ul>
      ) : (
        <ul
          className="flex flex-col gap-[length:var(--space-3)]"
          aria-labelledby="live-views-list-heading"
        >
          {visibleItems.map((item) => (
            <li key={item.id}>
              <LiveViewListRow
                item={item}
                onRequestRemove={() =>
                  setDeleteConfirm({ viewId: item.id, title: item.title })
                }
              />
            </li>
          ))}
        </ul>
      )}

      {hasMore ? (
        <div
          ref={loadMoreRef}
          className="flex h-8 items-center justify-center pt-[length:var(--space-4)]"
          aria-hidden
        >
          <span className="text-[length:var(--text-2xs)] text-[var(--fg-4)]">{t("loadingMore")}</span>
        </div>
      ) : null}

      <ConfirmDialog
        open={deleteConfirm !== null}
        title={t("removeTitle")}
        description={
          deleteConfirm ? t("removeBody", { title: deleteConfirm.title }) : null
        }
        confirmLabel={t("remove")}
        pending={deletingId !== null}
        onClose={() => {
          if (!deletingId) {
            setDeleteConfirm(null);
          }
        }}
        onConfirm={() => void handleDeleteConfirmed()}
      />
    </LiveViewPreviewBackfillProvider>
  );
}
