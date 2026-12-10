"use client";

import { ChevronDownIcon, MoreHorizontal, MoreVertical, Plus } from "lucide-react";
import * as React from "react";
import { createPortal } from "react-dom";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type MenuPosition = {
  top: number;
  left: number;
  placement: "below" | "above";
  /** When true, menu left edge aligns to trigger left (Create). Else right-aligned. */
  flushStart: boolean;
};

const MENU_MIN_WIDTH_PX = 144; // min-w-[9rem]

function getMenuPosition(
  trigger: HTMLElement,
  menuHeight: number,
  align: "start" | "end",
): MenuPosition {
  const rect = trigger.getBoundingClientRect();
  const spaceBelow = window.innerHeight - rect.bottom;
  const openAbove = spaceBelow < menuHeight + 8;
  const edgePad = 8;

  if (align === "start") {
    const maxLeft = Math.max(edgePad, window.innerWidth - MENU_MIN_WIDTH_PX - edgePad);
    return {
      left: Math.min(Math.max(edgePad, rect.left), maxLeft),
      top: openAbove ? rect.top - 4 : rect.bottom + 4,
      placement: openAbove ? "above" : "below",
      flushStart: true,
    };
  }

  return {
    left: rect.right,
    top: openAbove ? rect.top - 4 : rect.bottom + 4,
    placement: openAbove ? "above" : "below",
    flushStart: false,
  };
}

export const ROW_ACTIONS_MENU_ITEM_CLASS =
  "block w-full px-[length:var(--space-3)] py-[length:var(--space-2)] text-left text-[length:var(--text-sm)] text-[var(--fg-1)] transition-colors hover:bg-[var(--surface-3)]";

export const ROW_ACTIONS_MENU_DANGER_ITEM_CLASS =
  "block w-full px-[length:var(--space-3)] py-[length:var(--space-2)] text-left text-[length:var(--text-sm)] text-[var(--danger)] transition-colors hover:bg-[color-mix(in_oklch,var(--danger)_10%,var(--surface-2))]";

type RowActionsMenuProps = {
  /** aria-label for the trigger button, e.g. `Actions for ${name}`. */
  ariaLabel: string;
  /** Estimated menu height used to decide whether to open above or below. */
  menuHeight?: number;
  /**
   * Trigger glyph.
   * - `chevron` — table rows (default)
   * - `more` — horizontal ⋯
   * - `moreVertical` — vertical ⋮
   * - `plus` — create / add menus
   */
  triggerIcon?: "chevron" | "more" | "moreVertical" | "plus";
  /** Optional visible label next to the icon (e.g. Create). */
  triggerLabel?: string;
  /** Compact trigger for dense sidebars. */
  triggerSize?: "default" | "sm";
  /** `ghost` = icon only, no border/container. */
  triggerVariant?: "outline" | "ghost";
  /** Extra classes on the trigger button (e.g. accent color). */
  triggerClassName?: string;
  /** Align trigger within its flex wrapper. Default `end` for row actions. */
  align?: "start" | "end";
  /** Disables the trigger (e.g. while a mutation is pending). */
  disabled?: boolean;
  /** Render prop for menu items; call `closeMenu` when an item is activated. */
  children: (closeMenu: () => void) => React.ReactNode;
};

export function RowActionsMenu({
  ariaLabel,
  menuHeight = 88,
  triggerIcon = "chevron",
  triggerLabel,
  triggerSize = "default",
  triggerVariant = "outline",
  triggerClassName,
  align = "end",
  disabled = false,
  children,
}: RowActionsMenuProps) {
  const [menuOpen, setMenuOpen] = React.useState(false);
  const [menuPosition, setMenuPosition] = React.useState<MenuPosition | null>(null);
  const triggerRef = React.useRef<HTMLDivElement>(null);
  const menuRef = React.useRef<HTMLDivElement>(null);

  const syncMenuPosition = React.useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) {
      return;
    }
    setMenuPosition(getMenuPosition(trigger, menuHeight, align));
  }, [menuHeight, align]);

  React.useEffect(() => {
    if (!menuOpen) {
      return;
    }

    syncMenuPosition();

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!triggerRef.current?.contains(target) && !menuRef.current?.contains(target)) {
        setMenuOpen(false);
      }
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
      }
    };

    const onReposition = () => syncMenuPosition();

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", onReposition);
    window.addEventListener("scroll", onReposition, true);

    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", onReposition);
      window.removeEventListener("scroll", onReposition, true);
    };
  }, [menuOpen, syncMenuPosition]);

  const closeMenu = React.useCallback(() => setMenuOpen(false), []);

  const menu =
    menuOpen && menuPosition
      ? createPortal(
          <div
            ref={menuRef}
            role="menu"
            style={{
              position: "fixed",
              top: menuPosition.placement === "below" ? menuPosition.top : undefined,
              bottom:
                menuPosition.placement === "above"
                  ? window.innerHeight - menuPosition.top
                  : undefined,
              left: menuPosition.left,
              transform: menuPosition.flushStart ? undefined : "translateX(-100%)",
              // Above mobile app-shell drawer (z-index 185); below site nav user menus (~220).
              zIndex: 210,
            }}
            className={cn(
              "min-w-[9rem] overflow-hidden rounded-[5px] border border-[var(--border-1)] bg-[var(--surface-1)] py-[length:var(--space-1)] shadow-[var(--shadow-3)]",
            )}
          >
            {children(closeMenu)}
          </div>,
          document.body,
        )
      : null;

  const Icon =
    triggerIcon === "moreVertical"
      ? MoreVertical
      : triggerIcon === "more"
        ? MoreHorizontal
        : triggerIcon === "plus"
          ? Plus
          : ChevronDownIcon;
  const labeled = Boolean(triggerLabel);

  return (
    <>
      <div
        className={cn(
          "relative flex",
          align === "start" ? "min-w-0 w-full justify-start" : "shrink-0 justify-end",
        )}
      >
        {/* Ref on shrink-wrapped trigger — not the flex:1 row — so menu anchors to the button. */}
        <div ref={triggerRef} className="relative inline-flex shrink-0">
          <Button
            type="button"
            variant={triggerVariant}
            size={labeled ? "sm" : "icon"}
            className={cn(
              "shrink-0",
              labeled
                ? "h-8 min-h-8 gap-1 px-2.5 text-[length:var(--text-xs)]"
                : triggerSize === "sm"
                  ? "h-7 w-7"
                  : "h-8 w-8",
              triggerVariant === "outline" && "border-[var(--border-1)] bg-[var(--surface-1)]",
              triggerVariant === "ghost" &&
                "border-0 bg-transparent shadow-none hover:bg-[var(--surface-2)]",
              triggerClassName,
            )}
            aria-label={ariaLabel}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            disabled={disabled}
            onClick={() => {
              if (!menuOpen) {
                syncMenuPosition();
              }
              setMenuOpen((open) => !open);
            }}
          >
            <Icon
              className={cn("size-3.5", labeled ? undefined : "text-[var(--fg-3)]")}
              strokeWidth={1.75}
              aria-hidden
            />
            {triggerLabel ? (
              <span className="truncate">{triggerLabel}</span>
            ) : null}
          </Button>
        </div>
      </div>

      {menu}
    </>
  );
}
