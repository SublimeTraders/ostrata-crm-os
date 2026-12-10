"use client";

import {
  ChevronDown,
  ChevronUp,
  GripVertical,
  HelpCircle,
  MessageSquareWarning,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useRef, useState } from "react";

import { SidebarCollapseButton, useSidebarOptional } from "@/components/layout/collapsible-sidebar";
import { useHelpPanelOptional } from "@/components/help/help-panel-context";
import { SubmitFeedbackModal } from "@/components/operations/submit-feedback-modal";
import { StandardViewIcon } from "@/components/standard-views/standard-view-icon";
import {
  ROW_ACTIONS_MENU_DANGER_ITEM_CLASS,
  ROW_ACTIONS_MENU_ITEM_CLASS,
  RowActionsMenu,
} from "@/components/workspace/row-actions-menu";
import { MOBILE_SIDEBAR_QUERY } from "@/lib/layout/use-collapsible-sidebar";
import type {
  StandardViewUserCategory,
  StandardViewUserSidebarItem,
} from "@/lib/standard-views/types";
import { cn } from "@/lib/utils";

type DragPayload =
  | { kind: "category"; categoryId: string }
  | { kind: "item"; itemId: string; fromCategoryId: string | null };

export function StandardViewsObjectsSidebar({
  categories,
  items,
  selectedViewId,
  isAdmin,
  pending,
  onSelectView,
  onAddCategory,
  onAddObject,
  onEditCategory,
  onDeleteCategory,
  onEditItem,
  onRemoveItem,
  onReorder,
}: {
  categories: StandardViewUserCategory[];
  items: StandardViewUserSidebarItem[];
  selectedViewId: string | null;
  isAdmin: boolean;
  pending: boolean;
  onSelectView: (viewId: string) => void;
  onAddCategory: () => void;
  onAddObject: () => void;
  onEditCategory: (categoryId: string) => void;
  onDeleteCategory: (categoryId: string) => void;
  onEditItem: (itemId: string) => void;
  onRemoveItem: (itemId: string) => void;
  onReorder: (next: {
    categories: StandardViewUserCategory[];
    items: StandardViewUserSidebarItem[];
  }) => void;
}) {
  const t = useTranslations("views.standard");
  const tNav = useTranslations("nav");
  const tOps = useTranslations("operations");
  const helpPanel = useHelpPanelOptional();
  const sidebar = useSidebarOptional();
  const dragRef = useRef<DragPayload | null>(null);
  const [dropHint, setDropHint] = useState<string | null>(null);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [collapsedCategoryIds, setCollapsedCategoryIds] = useState<Set<string>>(
    () => new Set(),
  );

  function withdrawMobileSidebar() {
    if (typeof window === "undefined") return;
    if (!window.matchMedia(MOBILE_SIDEBAR_QUERY).matches) return;
    sidebar?.closeSidebar();
  }

  function toggleCategoryCollapsed(categoryId: string) {
    setCollapsedCategoryIds((prev) => {
      const next = new Set(prev);
      if (next.has(categoryId)) next.delete(categoryId);
      else next.add(categoryId);
      return next;
    });
  }

  const itemsByCategory = useCallback(
    (categoryId: string | null) =>
      items
        .filter((item) => item.categoryId === categoryId)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [items],
  );

  function applyReorder(
    nextCategories: StandardViewUserCategory[],
    nextItems: StandardViewUserSidebarItem[],
  ) {
    const normalizedCats = nextCategories.map((cat, index) => ({
      ...cat,
      sortOrder: index,
    }));
    const normalizedItems: StandardViewUserSidebarItem[] = [];
    for (const cat of normalizedCats) {
      const catItems = nextItems
        .filter((item) => item.categoryId === cat.id)
        .sort((a, b) => a.sortOrder - b.sortOrder);
      catItems.forEach((item, index) => {
        normalizedItems.push({ ...item, sortOrder: index });
      });
    }
    const uncategorized = nextItems
      .filter((item) => item.categoryId === null)
      .sort((a, b) => a.sortOrder - b.sortOrder);
    uncategorized.forEach((item, index) => {
      normalizedItems.push({ ...item, sortOrder: index });
    });
    onReorder({ categories: normalizedCats, items: normalizedItems });
  }

  function handleDropOnCategory(targetCategoryId: string | null, beforeItemId?: string) {
    const drag = dragRef.current;
    dragRef.current = null;
    setDropHint(null);
    if (!drag) return;

    if (drag.kind === "category") {
      if (targetCategoryId === null || drag.categoryId === targetCategoryId) return;
      const fromIndex = categories.findIndex((c) => c.id === drag.categoryId);
      const toIndex = categories.findIndex((c) => c.id === targetCategoryId);
      if (fromIndex < 0 || toIndex < 0) return;
      const next = [...categories];
      const [moved] = next.splice(fromIndex, 1);
      if (!moved) return;
      next.splice(toIndex, 0, moved);
      applyReorder(next, items);
      return;
    }

    const moving = items.find((item) => item.id === drag.itemId);
    if (!moving) return;

    const nextItems = items.filter((item) => item.id !== drag.itemId);
    const targetList = nextItems
      .filter((item) => item.categoryId === targetCategoryId)
      .sort((a, b) => a.sortOrder - b.sortOrder);
    const insertAt = beforeItemId
      ? Math.max(
          0,
          targetList.findIndex((item) => item.id === beforeItemId),
        )
      : targetList.length;
    const safeInsert = beforeItemId && insertAt < 0 ? targetList.length : insertAt;
    const updated: StandardViewUserSidebarItem = {
      ...moving,
      categoryId: targetCategoryId,
      sortOrder: safeInsert,
    };
    const rebuilt: StandardViewUserSidebarItem[] = [];
    let inserted = false;
    for (const cat of [...categories.map((c) => c.id), null] as Array<string | null>) {
      const list = nextItems
        .filter((item) => item.categoryId === cat)
        .sort((a, b) => a.sortOrder - b.sortOrder);
      if (cat === targetCategoryId) {
        const copy = [...list];
        copy.splice(safeInsert, 0, updated);
        copy.forEach((item, index) => rebuilt.push({ ...item, sortOrder: index }));
        inserted = true;
      } else {
        list.forEach((item, index) => rebuilt.push({ ...item, sortOrder: index }));
      }
    }
    if (!inserted) rebuilt.push(updated);
    applyReorder(categories, rebuilt);
  }

  const sortedCategories = [...categories].sort((a, b) => a.sortOrder - b.sortOrder);
  const categoryIds = new Set(categories.map((category) => category.id));
  // Orphaned category_id (missing category row) must still render — otherwise
  // empty categories + tagged items looks like a blank sidebar.
  const uncategorized = items
    .filter((item) => item.categoryId == null || !categoryIds.has(item.categoryId))
    .sort((a, b) => a.sortOrder - b.sortOrder);

  return (
    <div className="operations-sidebar-inner">
      <div className="operations-sidebar-header">
        <div className="app-shell-sidebar-title-row">
          <RowActionsMenu
            ariaLabel={t("create")}
            menuHeight={isAdmin ? 88 : 56}
            triggerIcon="plus"
            triggerLabel={t("create")}
            triggerSize="sm"
            triggerVariant="ghost"
            align="start"
            triggerClassName="box-border h-8 min-h-8 max-w-full rounded-[var(--radius-sm)] border border-[var(--accent)] font-semibold text-[var(--accent)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent)]"
            disabled={pending}
          >
            {(close) => (
              <>
                {isAdmin ? (
                  <button
                    type="button"
                    role="menuitem"
                    className={ROW_ACTIONS_MENU_ITEM_CLASS}
                    disabled={pending}
                    onClick={() => {
                      close();
                      withdrawMobileSidebar();
                      onAddObject();
                    }}
                  >
                    {t("createView")}
                  </button>
                ) : null}
                <button
                  type="button"
                  role="menuitem"
                  className={ROW_ACTIONS_MENU_ITEM_CLASS}
                  disabled={pending}
                  onClick={() => {
                    close();
                    withdrawMobileSidebar();
                    onAddCategory();
                  }}
                >
                  {t("createCategory")}
                </button>
              </>
            )}
          </RowActionsMenu>
          <SidebarCollapseButton label={t("collapseSidebar")} />
        </div>
      </div>

      <nav className="operations-thread-list" aria-label={t("objects")}>
        {sortedCategories.length === 0 && uncategorized.length === 0 ? (
          <p className="operations-thread-empty">{t("pickObjectBody")}</p>
        ) : (
          <ul className="operations-thread-ul">
            {sortedCategories.map((category) => {
              const rows = itemsByCategory(category.id);
              const labelColor = category.labelColor || "#64748b";
              const collapsed = collapsedCategoryIds.has(category.id);
              return (
                <li
                  key={category.id}
                  className={cn(
                    "list-none",
                    dropHint === `cat:${category.id}` &&
                      "rounded-[var(--radius-sm)] bg-[var(--surface-2)]",
                  )}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDropHint(`cat:${category.id}`);
                  }}
                  onDragLeave={() => setDropHint(null)}
                  onDrop={(e) => {
                    e.preventDefault();
                    handleDropOnCategory(category.id);
                  }}
                >
                  <div className="group mb-0.5 flex min-w-0 items-center gap-0.5 px-1">
                    <button
                      type="button"
                      className="shrink-0 cursor-grab touch-none p-1 text-[var(--fg-3)] opacity-0 group-hover:opacity-100"
                      draggable
                      onDragStart={() => {
                        dragRef.current = { kind: "category", categoryId: category.id };
                      }}
                      onDragEnd={() => {
                        dragRef.current = null;
                        setDropHint(null);
                      }}
                      aria-label={t("dragCategory")}
                    >
                      <GripVertical className="size-3.5" aria-hidden />
                    </button>
                    <button
                      type="button"
                      className="flex size-7 shrink-0 items-center justify-center rounded-[var(--radius-sm)] text-[var(--fg-3)] hover:bg-[var(--surface-2)] hover:text-[var(--fg-1)]"
                      aria-expanded={!collapsed}
                      aria-label={
                        collapsed ? t("expandCategory") : t("collapseCategory")
                      }
                      onClick={() => toggleCategoryCollapsed(category.id)}
                    >
                      {collapsed ? (
                        <ChevronDown className="size-3.5" aria-hidden />
                      ) : (
                        <ChevronUp className="size-3.5" aria-hidden />
                      )}
                    </button>
                    <span
                      className="min-w-0 flex-1 truncate rounded-[var(--radius-sm)] px-2 py-1 text-[length:var(--text-xs)] font-medium uppercase tracking-wide"
                      title={category.name}
                      style={{
                        backgroundColor: `${labelColor}22`,
                        color: labelColor,
                      }}
                    >
                      {category.name}
                    </span>
                    <RowActionsMenu
                      ariaLabel={t("categoryActions", { name: category.name })}
                      menuHeight={88}
                      triggerIcon="moreVertical"
                      triggerSize="sm"
                      triggerVariant="ghost"
                    >
                      {(close) => (
                        <>
                          <button
                            type="button"
                            role="menuitem"
                            className={ROW_ACTIONS_MENU_ITEM_CLASS}
                            onClick={() => {
                              close();
                              onEditCategory(category.id);
                            }}
                          >
                            {t("editCategory")}
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            className={ROW_ACTIONS_MENU_DANGER_ITEM_CLASS}
                            onClick={() => {
                              close();
                              onDeleteCategory(category.id);
                            }}
                          >
                            {t("deleteCategory")}
                          </button>
                        </>
                      )}
                    </RowActionsMenu>
                  </div>
                  {!collapsed ? (
                    <ul className="operations-thread-ul">
                      {rows.map((item) => (
                        <SidebarItemRow
                          key={item.id}
                          item={item}
                          active={selectedViewId === item.viewId}
                          isAdmin={isAdmin}
                          onSelect={() => onSelectView(item.viewId)}
                          onEdit={() => onEditItem(item.id)}
                          onRemove={() => onRemoveItem(item.id)}
                          onDragStart={() => {
                            dragRef.current = {
                              kind: "item",
                              itemId: item.id,
                              fromCategoryId: item.categoryId,
                            };
                          }}
                          onDragEnd={() => {
                            dragRef.current = null;
                            setDropHint(null);
                          }}
                          onDragOver={() => setDropHint(`item:${item.id}`)}
                          dropActive={dropHint === `item:${item.id}`}
                          onDropBefore={() => handleDropOnCategory(category.id, item.id)}
                          editLabel={t("editList")}
                          removeLabel={t("removeList")}
                          actionsLabel={t("listActions", { name: item.title })}
                          dragLabel={t("dragList")}
                        />
                      ))}
                    </ul>
                  ) : null}
                </li>
              );
            })}

            {uncategorized.length > 0 ? (
              <li
                className="list-none"
                onDragOver={(e) => {
                  e.preventDefault();
                  setDropHint("cat:null");
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  handleDropOnCategory(null);
                }}
              >
                <p className="operations-thread-section-label">{t("uncategorized")}</p>
                <ul className="operations-thread-ul">
                  {uncategorized.map((item) => (
                    <SidebarItemRow
                      key={item.id}
                      item={item}
                      active={selectedViewId === item.viewId}
                      isAdmin={isAdmin}
                      onSelect={() => onSelectView(item.viewId)}
                      onEdit={() => onEditItem(item.id)}
                      onRemove={() => onRemoveItem(item.id)}
                      onDragStart={() => {
                        dragRef.current = {
                          kind: "item",
                          itemId: item.id,
                          fromCategoryId: null,
                        };
                      }}
                      onDragEnd={() => {
                        dragRef.current = null;
                        setDropHint(null);
                      }}
                      onDragOver={() => setDropHint(`item:${item.id}`)}
                      dropActive={dropHint === `item:${item.id}`}
                      onDropBefore={() => handleDropOnCategory(null, item.id)}
                      editLabel={t("editList")}
                      removeLabel={t("removeList")}
                      actionsLabel={t("listActions", { name: item.title })}
                      dragLabel={t("dragList")}
                    />
                  ))}
                </ul>
              </li>
            ) : null}
          </ul>
        )}
      </nav>

      <footer className="operations-sidebar-footer flex flex-col gap-[length:var(--space-1)]">
        <button
          type="button"
          className="operations-sidebar-feedback-btn"
          onClick={() => helpPanel?.openSetupHelp()}
        >
          <HelpCircle className="size-4 shrink-0" strokeWidth={1.75} aria-hidden />
          {tNav("helpForThisPage")}
        </button>
        <button
          type="button"
          className="operations-sidebar-feedback-btn"
          onClick={() => setFeedbackOpen(true)}
        >
          <MessageSquareWarning className="size-4 shrink-0" strokeWidth={1.75} aria-hidden />
          {tOps("submitFeedback")}
        </button>
      </footer>

      <SubmitFeedbackModal open={feedbackOpen} onClose={() => setFeedbackOpen(false)} />
    </div>
  );
}

function SidebarItemRow({
  item,
  active,
  isAdmin,
  onSelect,
  onEdit,
  onRemove,
  onDragStart,
  onDragEnd,
  onDragOver,
  dropActive,
  onDropBefore,
  editLabel,
  removeLabel,
  actionsLabel,
  dragLabel,
}: {
  item: StandardViewUserSidebarItem;
  active: boolean;
  isAdmin: boolean;
  onSelect: () => void;
  onEdit: () => void;
  onRemove: () => void;
  onDragStart: () => void;
  onDragEnd: () => void;
  onDragOver: () => void;
  dropActive: boolean;
  onDropBefore: () => void;
  editLabel: string;
  removeLabel: string;
  actionsLabel: string;
  dragLabel: string;
}) {
  return (
    <li
      className={cn(
        "operations-thread-li group",
        dropActive && "rounded-[var(--radius-sm)] ring-1 ring-[var(--accent)]",
      )}
      onDragOver={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onDragOver();
      }}
      onDrop={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onDropBefore();
      }}
    >
      <div
        className={cn(
          "operations-thread-item flex min-w-0 items-center gap-0.5 overflow-hidden pr-1",
          active && "operations-thread-item--active",
        )}
      >
        <button
          type="button"
          className="shrink-0 cursor-grab touch-none p-1 text-[var(--fg-3)] opacity-0 group-hover:opacity-100"
          draggable
          onDragStart={onDragStart}
          onDragEnd={onDragEnd}
          aria-label={dragLabel}
        >
          <GripVertical className="size-3.5" aria-hidden />
        </button>
        <button
          type="button"
          className="operations-thread-item-main min-w-0 flex-1 text-left"
          onClick={onSelect}
          title={item.title}
        >
          <span className="operations-thread-item-row">
            <span
              className="flex size-7 shrink-0 items-center justify-center rounded-[var(--radius-sm)]"
              style={{
                backgroundColor: `${item.color}22`,
                color: item.color,
              }}
            >
              <StandardViewIcon name={item.icon} className="size-4" />
            </span>
            <span className="operations-thread-item-title-row min-w-0 flex-1">
              <span className="operations-thread-item-title">{item.title}</span>
            </span>
          </span>
        </button>
        <RowActionsMenu
          ariaLabel={actionsLabel}
          menuHeight={isAdmin ? 88 : 56}
          triggerIcon="moreVertical"
          triggerSize="sm"
          triggerVariant="ghost"
        >
          {(close) => (
            <>
              <button
                type="button"
                role="menuitem"
                className={ROW_ACTIONS_MENU_ITEM_CLASS}
                onClick={() => {
                  close();
                  onEdit();
                }}
              >
                {editLabel}
              </button>
              {isAdmin ? (
                <button
                  type="button"
                  role="menuitem"
                  className={ROW_ACTIONS_MENU_DANGER_ITEM_CLASS}
                  onClick={() => {
                    close();
                    onRemove();
                  }}
                >
                  {removeLabel}
                </button>
              ) : null}
            </>
          )}
        </RowActionsMenu>
      </div>
    </li>
  );
}
