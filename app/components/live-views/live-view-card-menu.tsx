"use client";

import { MoreHorizontal, Pencil, Pin, PinOff, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Props = {
  isPinned: boolean;
  isOwner: boolean;
  pinPending?: boolean;
  onEdit: () => void;
  onTogglePin: () => void;
  onRemove: () => void;
};

export function LiveViewCardMenu({
  isPinned,
  isOwner,
  pinPending = false,
  onEdit,
  onTogglePin,
  onRemove,
}: Props) {
  const t = useTranslations("views");
  const menuId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [menuStyle, setMenuStyle] = useState<{ top: number; left: number } | null>(null);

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

      const rect = trigger.getBoundingClientRect();
      const menuWidth = 160;
      const menuHeight = isOwner ? 132 : 88;
      const padding = 8;

      let top = rect.bottom + 4;
      let left = rect.right - menuWidth;

      if (left < padding) {
        left = padding;
      }
      if (left + menuWidth > window.innerWidth - padding) {
        left = window.innerWidth - menuWidth - padding;
      }
      if (top + menuHeight > window.innerHeight - padding) {
        top = rect.top - menuHeight - 4;
      }

      setMenuStyle({ top, left });
    }

    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open, isOwner]);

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
        className="fixed z-[100] min-w-[10rem] overflow-hidden rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-2)] py-1 shadow-[0_8px_24px_color-mix(in_oklch,var(--fg-1)_18%,transparent)]"
        style={{ top: menuStyle.top, left: menuStyle.left }}
        onClick={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          role="menuitem"
          className="flex w-full items-center gap-[length:var(--space-2)] px-[length:var(--space-3)] py-[length:var(--space-2)] text-left text-[length:var(--text-sm)] text-[var(--fg-2)] hover:bg-[var(--surface-3)]"
          onClick={() => closeAndRun(onEdit)}
        >
          <Pencil className="size-3.5 shrink-0" strokeWidth={1.75} aria-hidden />
          {t("menuEdit")}
        </button>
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
          {isPinned ? t("menuUnpin") : t("menuPin")}
        </button>
        {isOwner ? (
          <button
            type="button"
            role="menuitem"
            className="flex w-full items-center gap-[length:var(--space-2)] px-[length:var(--space-3)] py-[length:var(--space-2)] text-left text-[length:var(--text-sm)] text-[var(--danger)] hover:bg-[var(--surface-3)]"
            onClick={() => closeAndRun(onRemove)}
          >
            <Trash2 className="size-3.5 shrink-0" strokeWidth={1.75} aria-hidden />
            {t("menuRemove")}
          </button>
        ) : null}
      </div>
    ) : null;

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        ref={triggerRef}
        type="button"
        className={cn(
          buttonVariants({ variant: "ghost", size: "icon" }),
          "size-8 border border-[var(--border-1)] bg-[var(--surface-1)] text-[var(--fg-2)] hover:border-[var(--accent)] hover:bg-[var(--surface-1)] hover:text-[var(--fg-1)]",
        )}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={t("menuActions")}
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
