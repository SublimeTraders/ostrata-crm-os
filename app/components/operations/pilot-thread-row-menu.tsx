"use client";

import { MoreHorizontal, Pencil, Pin, PinOff, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Props = {
  isPinned: boolean;
  canRename: boolean;
  canDelete: boolean;
  pinPending?: boolean;
  onRename: () => void;
  onTogglePin: () => void;
  onDelete: () => void;
};

export function PilotThreadRowMenu({
  isPinned,
  canRename,
  canDelete,
  pinPending = false,
  onRename,
  onTogglePin,
  onDelete,
}: Props) {
  const t = useTranslations("operations");
  const menuId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [menuStyle, setMenuStyle] = useState<{ top: number; right: number } | null>(null);

  const menuItemCount = 1 + (canRename ? 1 : 0) + (canDelete ? 1 : 0);
  const estimatedMenuHeight = menuItemCount * 36 + 8;

  useLayoutEffect(() => {
    if (!open || !triggerRef.current) {
      setMenuStyle(null);
      return;
    }

    function updatePosition() {
      const trigger = triggerRef.current;
      if (!trigger) {
        return;
      }

      const triggerRect = trigger.getBoundingClientRect();
      const container = trigger.closest(".operations-thread-item");
      const anchorRect = container?.getBoundingClientRect() ?? triggerRect;
      const menuEl = menuRef.current;
      const menuHeight = menuEl?.offsetHeight ?? estimatedMenuHeight;
      const padding = 8;

      let top = triggerRect.bottom + 4;
      const right = Math.max(padding, window.innerWidth - anchorRect.right);

      if (top + menuHeight > window.innerHeight - padding) {
        top = triggerRect.top - menuHeight - 4;
      }

      setMenuStyle({ top, right });
    }

    updatePosition();
    const frame = requestAnimationFrame(updatePosition);
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open, estimatedMenuHeight, canDelete, canRename]);

  useEffect(() => {
    if (!open) {
      return;
    }

    function handlePointerDown(event: MouseEvent) {
      const target = event.target as Node;
      if (rootRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [open]);

  function closeAndRun(action: () => void) {
    setOpen(false);
    action();
  }

  const menuPanel =
    open && menuStyle ? (
      <div
        ref={menuRef}
        id={menuId}
        role="menu"
        className="fixed z-[100] min-w-[10.5rem] overflow-hidden rounded-[length:var(--radius-md)] border border-[var(--accent)] bg-[var(--surface-2)] py-1 shadow-none"
        style={{ top: menuStyle.top, right: menuStyle.right, left: "auto" }}
        onClick={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          role="menuitem"
          disabled={pinPending}
          className={cn(
            "flex w-full items-center gap-[length:var(--space-2)] px-[length:var(--space-3)] py-[length:var(--space-2)] text-left text-[length:var(--text-sm)] text-[var(--fg-2)] hover:bg-[var(--surface-3)]",
            pinPending && "opacity-60",
          )}
          onClick={() => closeAndRun(onTogglePin)}
        >
          {isPinned ? (
            <PinOff className="size-3.5 shrink-0" strokeWidth={1.75} aria-hidden />
          ) : (
            <Pin className="size-3.5 shrink-0" strokeWidth={1.75} aria-hidden />
          )}
          {isPinned ? t("threadMenuUnpin") : t("threadMenuPin")}
        </button>
        {canRename ? (
          <button
            type="button"
            role="menuitem"
            className="flex w-full items-center gap-[length:var(--space-2)] px-[length:var(--space-3)] py-[length:var(--space-2)] text-left text-[length:var(--text-sm)] text-[var(--fg-2)] hover:bg-[var(--surface-3)]"
            onClick={() => closeAndRun(onRename)}
          >
            <Pencil className="size-3.5 shrink-0" strokeWidth={1.75} aria-hidden />
            {t("threadMenuRename")}
          </button>
        ) : null}
        {canDelete ? (
          <button
            type="button"
            role="menuitem"
            className="flex w-full items-center gap-[length:var(--space-2)] px-[length:var(--space-3)] py-[length:var(--space-2)] text-left text-[length:var(--text-sm)] text-[var(--danger)] hover:bg-[var(--surface-3)]"
            onClick={() => closeAndRun(onDelete)}
          >
            <Trash2 className="size-3.5 shrink-0" strokeWidth={1.75} aria-hidden />
            {t("threadMenuDelete")}
          </button>
        ) : null}
      </div>
    ) : null;

  return (
    <div ref={rootRef} className="operations-thread-row-menu">
      <button
        ref={triggerRef}
        type="button"
        className={cn(
          buttonVariants({ variant: "ghost", size: "icon" }),
          "operations-thread-row-menu-trigger size-7 border-0 bg-transparent text-[var(--fg-3)] hover:bg-[var(--surface-3)] hover:text-[var(--fg-1)]",
          open && "opacity-100",
        )}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={t("threadMenuActions")}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          setOpen((value) => !value);
        }}
      >
        <MoreHorizontal className="size-4" strokeWidth={1.75} aria-hidden />
      </button>

      {typeof document !== "undefined" && menuPanel
        ? createPortal(menuPanel, document.body)
        : null}
    </div>
  );
}
