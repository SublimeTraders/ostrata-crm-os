"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import { useTranslations } from "next-intl";

import {
  cloneStandardViewToLiveViewAction,
  createUserStandardViewCategoryAction,
  deleteStandardViewAction,
  deleteUserStandardViewCategoryAction,
  getStandardViewsBootstrapAction,
  loadStandardViewWorkspaceAction,
  renameUserStandardViewCategoryAction,
  reorderUserSidebarAction,
  updateUserSidebarItemAction,
  updateUserStandardViewCategoryAction,
  type StandardViewDetailPayload,
  type StandardViewsBootstrap,
} from "@/app/[locale]/dashboard/views/standard-actions";
import {
  CollapsibleSidebarShell,
  SidebarExpandButton,
} from "@/components/layout/collapsible-sidebar";
import { StandardViewCreateDialog } from "@/components/standard-views/standard-view-create-dialog";
import { StandardViewIcon } from "@/components/standard-views/standard-view-icon";
import { StandardViewsObjectsSidebar } from "@/components/standard-views/standard-views-objects-sidebar";
import { StandardViewTableSkeleton } from "@/components/standard-views/standard-view-table-skeleton";
import { StandardViewWorkspace } from "@/components/standard-views/standard-view-workspace";
import {
  isDashboardsSchema,
  withoutDashboardsFromBootstrap,
} from "@/components/dashboards/is-dashboards-schema";
import { withoutUsersFromBootstrap } from "@/components/workspace/is-users-schema";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { usePathname, useRouter } from "@/i18n/navigation";
import {
  STANDARD_VIEW_CATEGORY_LABEL_COLORS,
  STANDARD_VIEW_COLOR_OPTIONS,
  STANDARD_VIEW_ICON_OPTIONS,
  type StandardViewUserCategory,
  type StandardViewUserSidebarItem,
} from "@/lib/standard-views/types";
import { buildViewIdBySchemaId } from "@/lib/standard-views/record-deep-link";
import type { PilotRecordListItem } from "@/lib/workspace/pilot-records";

type ViewCacheEntry = {
  detail: StandardViewDetailPayload;
  records: PilotRecordListItem[];
  listMeta: {
    totalMatched: number;
    truncated: boolean;
    objectName: string;
  };
};

const VIEW_ID_UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const StandardViewsBootstrapContext = createContext<StandardViewsBootstrap | null>(
  null,
);

export function StandardViewsBootstrapProvider({
  bootstrap,
  children,
}: {
  bootstrap: StandardViewsBootstrap;
  children: ReactNode;
}) {
  return (
    <StandardViewsBootstrapContext.Provider value={bootstrap}>
      {children}
    </StandardViewsBootstrapContext.Provider>
  );
}

function useStandardViewsBootstrap(): StandardViewsBootstrap {
  const value = useContext(StandardViewsBootstrapContext);
  if (!value) {
    throw new Error("useStandardViewsBootstrap requires StandardViewsBootstrapProvider");
  }
  return value;
}

function isValidStandardViewId(value: string | null | undefined): value is string {
  if (!value) return false;
  // Reject Next.js dynamic segment leftovers like "[viewId]"
  if (value.includes("[") || value.includes("]")) return false;
  return VIEW_ID_UUID_RE.test(value);
}

function viewIdFromPath(pathname: string): string | null {
  // Logical (next-intl) or localized browser paths (en + fr).
  const match = pathname.match(
    /(?:\/dashboard\/views\/standard|\/tableau-de-bord\/vues\/standard)\/([^/]+)\/?$/,
  );
  const raw = match?.[1] ? decodeURIComponent(match[1]) : null;
  return isValidStandardViewId(raw) ? raw : null;
}

function replaceStandardViewUrl(viewId: string) {
  if (typeof window === "undefined") return;
  if (!isValidStandardViewId(viewId)) return;
  const current = window.location.pathname;
  const next = current.replace(
    /(\/(?:dashboard\/views|tableau-de-bord\/vues)\/standard)(?:\/[^/]+)?\/?$/,
    `$1/${viewId}`,
  );
  if (next !== current) {
    window.history.replaceState(window.history.state, "", `${next}${window.location.search}`);
  }
}

function fallbackViewId(bootstrap: StandardViewsBootstrap): string | null {
  const filtered = withoutUsersFromBootstrap(withoutDashboardsFromBootstrap(bootstrap));
  return filtered.sidebarItems[0]?.viewId ?? filtered.views[0]?.id ?? null;
}

/**
 * SSR-safe first paint. Bare `/standard` may fall back; `/standard/[viewId]`
 * must keep the route id (fallback + replaceState was wiping refresh URLs).
 */
function initialStandardViewId(input: {
  routeViewId: string | null | undefined;
  pathname: string;
  fallbackViewId: string | null;
}): string | null {
  if (isValidStandardViewId(input.routeViewId)) return input.routeViewId;
  const fromLogical = viewIdFromPath(input.pathname);
  if (fromLogical) return fromLogical;
  if (/\/standard\/?$/.test(input.pathname)) {
    return input.fallbackViewId;
  }
  return null;
}

export function StandardViewsApp({
  initialViewId,
}: {
  /** Server route param from `/standard/[viewId]`, or null on the index. */
  initialViewId: string | null;
}) {
  const t = useTranslations("views.standard");
  const router = useRouter();
  const pathname = usePathname();
  const bootstrap = useStandardViewsBootstrap();
  const listBootstrap = useMemo(
    () => withoutUsersFromBootstrap(withoutDashboardsFromBootstrap(bootstrap)),
    [bootstrap],
  );

  const [categories, setCategories] = useState(listBootstrap.categories);
  const [sidebarItems, setSidebarItems] = useState(listBootstrap.sidebarItems);
  const [views, setViews] = useState(listBootstrap.views);
  const [schemas, setSchemas] = useState(listBootstrap.schemas);
  const [selectedViewId, setSelectedViewId] = useState<string | null>(() =>
    initialStandardViewId({
      routeViewId: initialViewId,
      pathname,
      fallbackViewId: fallbackViewId(bootstrap),
    }),
  );
  /** Gate load/replaceState until address bar is reconciled once. */
  const [urlSyncReady, setUrlSyncReady] = useState(false);

  // Layout bootstrap can remount/replace after seed; keep local sidebar in sync.
  useEffect(() => {
    setCategories(listBootstrap.categories);
    setSidebarItems(listBootstrap.sidebarItems);
    setViews(listBootstrap.views);
    setSchemas(listBootstrap.schemas);
  }, [listBootstrap]);
  const [detail, setDetail] = useState<StandardViewDetailPayload | null>(null);
  const [records, setRecords] = useState<PilotRecordListItem[]>([]);
  const [loadingView, setLoadingView] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [cloning, startClone] = useTransition();
  const [listMeta, setListMeta] = useState<{
    totalMatched: number;
    truncated: boolean;
    objectName: string;
  } | null>(null);
  const viewCacheRef = useRef(new Map<string, ViewCacheEntry>());
  const loadSeqRef = useRef(0);
  const sidebarItemsRef = useRef(sidebarItems);
  sidebarItemsRef.current = sidebarItems;
  const bootstrapRef = useRef(bootstrap);
  bootstrapRef.current = bootstrap;
  const [editCategoryId, setEditCategoryId] = useState<string | null>(null);
  const [categoryNameDraft, setCategoryNameDraft] = useState("");
  const [categoryColorDraft, setCategoryColorDraft] = useState("#64748b");
  const [editItemId, setEditItemId] = useState<string | null>(null);
  const [itemTitleDraft, setItemTitleDraft] = useState("");
  const [itemIconDraft, setItemIconDraft] = useState("box");
  const [itemColorDraft, setItemColorDraft] = useState("#64748b");
  const [createCategoryOpen, setCreateCategoryOpen] = useState(false);
  const [createCategoryName, setCreateCategoryName] = useState("");
  const [confirmAction, setConfirmAction] = useState<
    | { type: "removeList"; itemId: string; name: string; viewId: string }
    | { type: "deleteCategory"; categoryId: string }
    | null
  >(null);

  const activeSidebarItem = useMemo(
    () => sidebarItems.find((item) => item.viewId === selectedViewId) ?? null,
    [sidebarItems, selectedViewId],
  );

  const viewIdBySchemaId = useMemo(() => buildViewIdBySchemaId(views), [views]);

  const applyWorkspacePayload = useCallback(
    (viewId: string, payload: ViewCacheEntry) => {
      viewCacheRef.current.set(viewId, payload);
      setDetail(payload.detail);
      setRecords(payload.records);
      setListMeta(payload.listMeta);
    },
    [],
  );

  const prefetchSidebarViews = useCallback(async (activeViewId: string) => {
    const ids = sidebarItemsRef.current
      .map((item) => item.viewId)
      .filter(
        (id) =>
          isValidStandardViewId(id) &&
          id !== activeViewId &&
          !viewCacheRef.current.has(id),
      );
    if (ids.length === 0) return;

    const concurrency = 3;
    let nextIndex = 0;

    async function worker() {
      while (nextIndex < ids.length) {
        const viewId = ids[nextIndex++];
        if (!viewId || viewCacheRef.current.has(viewId)) continue;
        try {
          const result = await loadStandardViewWorkspaceAction({ viewId });
          if (!result.ok) continue;
          // Don't clobber an entry written by a user navigation while we fetched.
          if (viewCacheRef.current.has(viewId)) continue;
          viewCacheRef.current.set(viewId, {
            detail: result.detail,
            records: result.records,
            listMeta: {
              totalMatched: result.totalMatched,
              truncated: result.truncated,
              objectName: result.detail.schema.name,
            },
          });
        } catch {
          // Prefetch is best-effort; ignore individual failures.
        }
      }
    }

    await Promise.all(
      Array.from({ length: Math.min(concurrency, ids.length) }, () => worker()),
    );
  }, []);

  const loadView = useCallback(
    async (viewId: string) => {
      if (!isValidStandardViewId(viewId)) {
        setError(null);
        setLoadingView(false);
        setDetail(null);
        setRecords([]);
        setListMeta(null);
        const fallback = fallbackViewId(bootstrapRef.current);
        if (fallback && fallback !== viewId) {
          setSelectedViewId(fallback);
          replaceStandardViewUrl(fallback);
        }
        return;
      }

      const seq = ++loadSeqRef.current;
      const cached = viewCacheRef.current.get(viewId);
      if (cached) {
        applyWorkspacePayload(viewId, cached);
        setLoadingView(false);
        setError(null);
      } else {
        setLoadingView(true);
        setError(null);
      }

      const result = await loadStandardViewWorkspaceAction({ viewId });
      if (seq !== loadSeqRef.current) return;

      if (!result.ok) {
        setError(result.error);
        if (!cached) {
          setDetail(null);
          setRecords([]);
          setListMeta(null);
        }
        setLoadingView(false);
        return;
      }

      applyWorkspacePayload(viewId, {
        detail: result.detail,
        records: result.records,
        listMeta: {
          totalMatched: result.totalMatched,
          truncated: result.truncated,
          objectName: result.detail.schema.name,
        },
      });
      setLoadingView(false);
      void prefetchSidebarViews(viewId);
    },
    [applyWorkspacePayload, prefetchSidebarViews],
  );

  // Prefer address-bar viewId (refresh / replaceState) before any fallback or
  // replaceState write — otherwise the first sidebar item overwrote the URL.
  useLayoutEffect(() => {
    const fromWindow = viewIdFromPath(window.location.pathname);
    if (fromWindow) {
      setSelectedViewId((current) => (current === fromWindow ? current : fromWindow));
    } else {
      setSelectedViewId((current) => {
        if (current && isValidStandardViewId(current)) return current;
        return fallbackViewId(bootstrapRef.current);
      });
    }
    setUrlSyncReady(true);
  }, []);

  // Keep selection in sync when the server route param changes (real navigation).
  useEffect(() => {
    if (!urlSyncReady) return;
    if (!isValidStandardViewId(initialViewId)) return;
    setSelectedViewId((current) =>
      current === initialViewId ? current : initialViewId,
    );
  }, [initialViewId, urlSyncReady]);

  const loadViewRef = useRef(loadView);
  loadViewRef.current = loadView;
  useEffect(() => {
    if (!urlSyncReady || !selectedViewId) return;
    void loadViewRef.current(selectedViewId);
  }, [selectedViewId, urlSyncReady]);

  function selectView(viewId: string) {
    if (!isValidStandardViewId(viewId)) return;
    if (viewId === selectedViewId) return;
    setSelectedViewId(viewId);
    const cached = viewCacheRef.current.get(viewId);
    if (cached) {
      applyWorkspacePayload(viewId, cached);
    }
    // Client-only URL sync — avoids remounting the page / losing workspace cache.
    replaceStandardViewUrl(viewId);
  }

  useEffect(() => {
    if (!urlSyncReady) return;
    if (!selectedViewId || !isValidStandardViewId(selectedViewId)) return;
    replaceStandardViewUrl(selectedViewId);
  }, [selectedViewId, urlSyncReady]);

  useEffect(() => {
    function onPopState() {
      const id =
        viewIdFromPath(window.location.pathname) ??
        viewIdFromPath(pathname);
      if (id) {
        setSelectedViewId(id);
        return;
      }
      const fallback = fallbackViewId(bootstrapRef.current);
      if (fallback) {
        setSelectedViewId(fallback);
        replaceStandardViewUrl(fallback);
      }
    }
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [pathname]);

  const handleListMetaChange = useCallback(
    (meta: { totalMatched: number; truncated: boolean; objectName: string }) => {
      setListMeta(meta);
      if (!selectedViewId) return;
      const cached = viewCacheRef.current.get(selectedViewId);
      if (cached) {
        viewCacheRef.current.set(selectedViewId, {
          ...cached,
          listMeta: meta,
        });
      }
    },
    [selectedViewId],
  );

  const handleRecordsChange = useCallback(
    (next: PilotRecordListItem[]) => {
      setRecords(next);
      if (!selectedViewId) return;
      const cached = viewCacheRef.current.get(selectedViewId);
      if (cached) {
        viewCacheRef.current.set(selectedViewId, {
          ...cached,
          records: next,
        });
      }
    },
    [selectedViewId],
  );

  function cloneToLive() {
    if (!selectedViewId) return;
    startClone(async () => {
      const result = await cloneStandardViewToLiveViewAction(selectedViewId);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      router.push({
        pathname: "/dashboard/views/[id]",
        params: { id: result.liveViewId },
      });
    });
  }

  function refreshBootstrap(
    data: Pick<StandardViewsBootstrap, "categories" | "sidebarItems" | "views" | "schemas">,
  ) {
    const filtered = withoutUsersFromBootstrap(withoutDashboardsFromBootstrap(data));
    setCategories(filtered.categories);
    setSidebarItems(filtered.sidebarItems);
    setViews(filtered.views);
    setSchemas(filtered.schemas);
  }

  function addCategory() {
    setCreateCategoryName("");
    setCreateCategoryOpen(true);
  }

  function submitCreateCategory() {
    const name = createCategoryName.trim();
    if (!name) {
      setError(t("categoryNamePrompt"));
      return;
    }
    startTransition(async () => {
      const result = await createUserStandardViewCategoryAction({ name });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setCategories((prev) => [...prev, result.category]);
      setCreateCategoryOpen(false);
      setCreateCategoryName("");
    });
  }

  function requestDeleteCategory(categoryId: string) {
    setConfirmAction({ type: "deleteCategory", categoryId });
  }

  function executeDeleteCategory(categoryId: string) {
    startTransition(async () => {
      const result = await deleteUserStandardViewCategoryAction({ categoryId });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setCategories((prev) => prev.filter((c) => c.id !== categoryId));
      setSidebarItems((prev) =>
        prev.map((item) =>
          item.categoryId === categoryId ? { ...item, categoryId: null } : item,
        ),
      );
      if (editCategoryId === categoryId) setEditCategoryId(null);
      setConfirmAction(null);
    });
  }

  function openEditCategory(categoryId: string) {
    const cat = categories.find((c) => c.id === categoryId);
    if (!cat) return;
    setEditCategoryId(categoryId);
    setCategoryNameDraft(cat.name);
    setCategoryColorDraft(cat.labelColor || "#64748b");
  }

  function openEditItem(itemId: string) {
    const item = sidebarItems.find((row) => row.id === itemId);
    if (!item) return;
    setEditItemId(itemId);
    setItemTitleDraft(item.title);
    setItemIconDraft(item.icon);
    setItemColorDraft(item.color);
  }

  function requestRemoveList(itemId: string) {
    if (!bootstrap.isAdmin) return;
    const item = sidebarItems.find((row) => row.id === itemId);
    if (!item) return;
    setConfirmAction({
      type: "removeList",
      itemId,
      name: item.title,
      viewId: item.viewId,
    });
  }

  function executeRemoveList(itemId: string, viewId: string) {
    startTransition(async () => {
      const result = await deleteStandardViewAction({ viewId });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      const nextItems = sidebarItems.filter((row) => row.id !== itemId);
      const nextViews = views.filter((v) => v.id !== viewId);
      setSidebarItems(nextItems);
      setViews(nextViews);
      if (editItemId === itemId) setEditItemId(null);
      setConfirmAction(null);
      if (selectedViewId === viewId) {
        const fallback = nextItems[0]?.viewId ?? null;
        setSelectedViewId(fallback);
        setDetail(null);
        setRecords([]);
        setListMeta(null);
        viewCacheRef.current.delete(viewId);
        if (fallback) {
          replaceStandardViewUrl(fallback);
        }
      }
    });
  }

  function saveCategoryEdit() {
    if (!editCategoryId) return;
    const name = categoryNameDraft.trim();
    if (!name) {
      setError(t("categoryNamePrompt"));
      return;
    }
    const categoryId = editCategoryId;
    const labelColor = categoryColorDraft;
    startTransition(async () => {
      const [renameResult, colorResult] = await Promise.all([
        renameUserStandardViewCategoryAction({ categoryId, name }),
        updateUserStandardViewCategoryAction({ categoryId, labelColor }),
      ]);
      if (!renameResult.ok) {
        setError(renameResult.error);
        return;
      }
      if (!colorResult.ok) {
        setError(colorResult.error);
        return;
      }
      setCategories((prev) =>
        prev.map((c) => (c.id === categoryId ? { ...c, name, labelColor } : c)),
      );
      setEditCategoryId(null);
    });
  }

  function saveItemEdit() {
    if (!editItemId) return;
    const title = itemTitleDraft.trim();
    if (!title) {
      setError(t("titleLabel"));
      return;
    }
    const itemId = editItemId;
    const icon = itemIconDraft;
    const color = itemColorDraft;
    startTransition(async () => {
      const result = await updateUserSidebarItemAction({
        itemId,
        title,
        icon,
        color,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setSidebarItems((prev) =>
        prev.map((item) => (item.id === itemId ? { ...item, title, icon, color } : item)),
      );
      setEditItemId(null);
    });
  }

  function persistReorder(next: {
    categories: StandardViewUserCategory[];
    items: StandardViewUserSidebarItem[];
  }) {
    setCategories(next.categories);
    setSidebarItems(next.items);
    startTransition(async () => {
      const result = await reorderUserSidebarAction({
        categories: next.categories.map((c) => ({ id: c.id, sortOrder: c.sortOrder })),
        items: next.items.map((item) => ({
          id: item.id,
          categoryId: item.categoryId,
          sortOrder: item.sortOrder,
        })),
      });
      if (!result.ok) setError(result.error);
    });
  }

  const headerTitle = activeSidebarItem?.title ?? detail?.view.title ?? t("title");

  const sidebar = (
    <StandardViewsObjectsSidebar
      categories={categories}
      items={sidebarItems}
      selectedViewId={selectedViewId}
      isAdmin={bootstrap.isAdmin}
      pending={pending}
      onSelectView={selectView}
      onAddCategory={addCategory}
      onAddObject={() => setCreateOpen(true)}
      onEditCategory={openEditCategory}
      onDeleteCategory={requestDeleteCategory}
      onEditItem={openEditItem}
      onRemoveItem={requestRemoveList}
      onReorder={persistReorder}
    />
  );

  return (
    <>
      <CollapsibleSidebarShell
        storageKey="ostrata.standard-views.sidebar"
        sidebar={sidebar}
        sidebarLabel={t("objects")}
        layoutClassName="operations-layout"
        sidebarClassName="operations-sidebar"
        mainClassName="operations-main"
        expandInMainHeader
      >
        <section className="pilot-workspace" aria-label={t("title")}>
          <header className="pilot-workspace-header">
            <SidebarExpandButton
              label={t("expandSidebar")}
              className="pilot-workspace-sidebar-toggle"
            />
            {activeSidebarItem ? (
              <span
                className="flex size-8 shrink-0 items-center justify-center rounded-[var(--radius-md)] sm:size-10"
                style={{
                  backgroundColor: `${activeSidebarItem.color}22`,
                  color: activeSidebarItem.color,
                }}
                aria-hidden
              >
                <StandardViewIcon name={activeSidebarItem.icon} className="size-4 sm:size-5" />
              </span>
            ) : null}
            <div className="min-w-0 flex-1">
              <p className="operations-sidebar-eyebrow">{t("eyebrow")}</p>
              <h1 className="pilot-workspace-title truncate" title={headerTitle}>
                {headerTitle}
              </h1>
              {detail ? (
                <p className="mt-0.5 truncate text-[length:var(--text-xs)] text-[var(--fg-3)]">
                  {t("objectSource", {
                    name: listMeta?.objectName ?? detail.schema.name,
                  })}
                </p>
              ) : null}
            </div>
            {listMeta ? (
              <div
                className="shrink-0 text-right"
                title={t("recordCountHint")}
              >
                <p className="hidden text-[length:var(--text-xs)] font-medium uppercase tracking-wide text-[var(--fg-3)] sm:block">
                  {t("totalRecords")}
                </p>
                <p className="text-[length:var(--text-lg)] font-bold tabular-nums text-[var(--fg-1)] sm:text-[length:var(--text-xl)]">
                  {listMeta.truncated
                    ? `${listMeta.totalMatched}+`
                    : listMeta.totalMatched}
                </p>
              </div>
            ) : null}
          </header>

          <div className="pilot-workspace-body">
            <div className="flex h-full min-h-0 min-w-0 flex-col overflow-x-hidden overflow-y-auto p-[length:var(--space-3)] sm:p-[length:var(--space-4)]">
              {error ? (
                <p className="mb-3 text-[length:var(--text-sm)] text-[var(--danger)]" role="alert">
                  {error}
                </p>
              ) : null}
              {loadingView && !detail ? (
                <StandardViewTableSkeleton columns={5} rows={10} label={t("loading")} />
              ) : null}
              {!selectedViewId ? (
                <p className="text-[var(--fg-3)]">{t("pickObjectBody")}</p>
              ) : null}
              {detail ? (
                <StandardViewWorkspace
                  key={detail.view.id}
                  detail={detail}
                  initialRecords={records}
                  initialTotalMatched={listMeta?.totalMatched ?? records.length}
                  initialTruncated={listMeta?.truncated ?? false}
                  skipInitialRecordsFetch
                  hideTitle
                  viewIdBySchemaId={viewIdBySchemaId}
                  onCloneToLive={
                    isDashboardsSchema(detail.schema) ? undefined : cloneToLive
                  }
                  cloning={cloning}
                  onListMetaChange={handleListMetaChange}
                  onRecordsChange={handleRecordsChange}
                />
              ) : null}
            </div>
          </div>
        </section>
      </CollapsibleSidebarShell>

      {editItemId ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-sm rounded-[var(--radius-lg)] border border-[var(--border-1)] bg-[var(--surface-1)] p-4 shadow-xl">
            <h3 className="font-semibold text-[var(--fg-1)]">{t("objectStyle")}</h3>
            <label className="mt-3 block text-[length:var(--text-sm)] text-[var(--fg-2)]">
              {t("titleLabel")}
              <input
                className="mt-1.5 w-full rounded-[var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-2)] px-3 py-2 text-[var(--fg-1)]"
                value={itemTitleDraft}
                onChange={(e) => setItemTitleDraft(e.target.value)}
              />
            </label>
            <p className="mt-3 text-[length:var(--text-sm)] text-[var(--fg-3)]">{t("pickIconColor")}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {STANDARD_VIEW_ICON_OPTIONS.map((icon) => (
                <button
                  key={icon}
                  type="button"
                  className={`rounded border p-2 ${
                    itemIconDraft === icon
                      ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                      : "border-[var(--border-1)] hover:bg-[var(--surface-2)]"
                  }`}
                  onClick={() => setItemIconDraft(icon)}
                >
                  <StandardViewIcon name={icon} className="size-4" />
                </button>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {STANDARD_VIEW_COLOR_OPTIONS.map((color) => (
                <button
                  key={color}
                  type="button"
                  className={`size-7 rounded-full border-2 ${
                    itemColorDraft === color ? "border-[var(--fg-1)]" : "border-transparent"
                  }`}
                  style={{ backgroundColor: color }}
                  onClick={() => setItemColorDraft(color)}
                  aria-label={color}
                />
              ))}
            </div>
            <div className="mt-4 flex gap-2">
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                onClick={() => setEditItemId(null)}
              >
                {t("cancel")}
              </Button>
              <Button type="button" className="flex-1" onClick={saveItemEdit} disabled={pending}>
                {t("save")}
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {editCategoryId ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-sm rounded-[var(--radius-lg)] border border-[var(--border-1)] bg-[var(--surface-1)] p-4 shadow-xl">
            <h3 className="font-semibold text-[var(--fg-1)]">{t("categoryStyle")}</h3>
            <label className="mt-3 block text-[length:var(--text-sm)] text-[var(--fg-2)]">
              {t("titleLabel")}
              <input
                className="mt-1.5 w-full rounded-[var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-2)] px-3 py-2 text-[var(--fg-1)]"
                value={categoryNameDraft}
                onChange={(e) => setCategoryNameDraft(e.target.value)}
              />
            </label>
            <p className="mt-3 text-[length:var(--text-sm)] text-[var(--fg-3)]">
              {t("pickLabelColor")}
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {STANDARD_VIEW_CATEGORY_LABEL_COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  className={`size-7 rounded-full border-2 ${
                    categoryColorDraft === color ? "border-[var(--fg-1)]" : "border-transparent"
                  }`}
                  style={{ backgroundColor: color }}
                  onClick={() => setCategoryColorDraft(color)}
                  aria-label={color}
                />
              ))}
            </div>
            <div className="mt-4 flex gap-2">
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                onClick={() => setEditCategoryId(null)}
              >
                {t("cancel")}
              </Button>
              <Button
                type="button"
                className="flex-1"
                onClick={saveCategoryEdit}
                disabled={pending}
              >
                {t("save")}
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {createCategoryOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-sm rounded-[var(--radius-lg)] border border-[var(--border-1)] bg-[var(--surface-1)] p-4 shadow-xl">
            <h3 className="font-semibold text-[var(--fg-1)]">{t("addCategory")}</h3>
            <label className="mt-3 block text-[length:var(--text-sm)] text-[var(--fg-2)]">
              {t("categoryNamePrompt")}
              <input
                className="mt-1.5 w-full rounded-[var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-2)] px-3 py-2 text-[var(--fg-1)]"
                value={createCategoryName}
                onChange={(e) => setCreateCategoryName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") submitCreateCategory();
                }}
                autoFocus
              />
            </label>
            <div className="mt-4 flex gap-2">
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                onClick={() => setCreateCategoryOpen(false)}
                disabled={pending}
              >
                {t("cancel")}
              </Button>
              <Button
                type="button"
                className="flex-1"
                onClick={submitCreateCategory}
                disabled={pending}
              >
                {t("save")}
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        open={confirmAction !== null}
        title={
          confirmAction?.type === "removeList"
            ? t("removeList")
            : t("deleteCategory")
        }
        description={
          confirmAction?.type === "removeList"
            ? t("removeListConfirm", { name: confirmAction.name })
            : confirmAction?.type === "deleteCategory"
              ? t("deleteCategoryConfirm")
              : null
        }
        confirmLabel={
          confirmAction?.type === "removeList" ? t("removeList") : t("deleteCategory")
        }
        pending={pending}
        onClose={() => {
          if (!pending) setConfirmAction(null);
        }}
        onConfirm={() => {
          if (!confirmAction) return;
          if (confirmAction.type === "removeList") {
            executeRemoveList(confirmAction.itemId, confirmAction.viewId);
            return;
          }
          executeDeleteCategory(confirmAction.categoryId);
        }}
      />

      {createOpen ? (
        <StandardViewCreateDialog
          schemas={schemas}
          existingSchemaIds={new Set(views.map((v) => v.schemaId))}
          onClose={() => setCreateOpen(false)}
          onCreated={(viewId) => {
            setCreateOpen(false);
            startTransition(async () => {
              const refreshed = await getStandardViewsBootstrapAction();
              if (refreshed.ok) {
                refreshBootstrap(refreshed.data);
              }
              selectView(viewId);
            });
          }}
        />
      ) : null}
    </>
  );
}
