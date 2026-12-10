"use client";

import { Info } from "lucide-react";
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";

import { cn } from "@/lib/utils";

type InfoHintProps = {
  label: string;
  children: ReactNode;
  className?: string;
  /** Anchor bubble from the trigger's start (left) or end (right). */
  align?: "start" | "end";
};

type PanelPosition = {
  top: number;
  left: number;
  width: number;
};

function measurePanelPosition(
  button: HTMLButtonElement,
  align: "start" | "end",
): PanelPosition {
  const rect = button.getBoundingClientRect();
  const width = Math.min(288, window.innerWidth - 16);
  const left =
    align === "end"
      ? Math.max(8, rect.right - width)
      : Math.min(Math.max(8, rect.left), window.innerWidth - width - 8);

  return {
    top: rect.bottom + 8,
    left,
    width,
  };
}

export function InfoHint({ label, children, className, align = "start" }: InfoHintProps) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLSpanElement>(null);
  const [position, setPosition] = useState<PanelPosition | null>(null);

  useLayoutEffect(() => {
    if (!open || !buttonRef.current) {
      setPosition(null);
      return;
    }

    function updatePosition() {
      const button = buttonRef.current;
      if (!button) {
        return;
      }
      setPosition(measurePanelPosition(button, align));
    }

    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open, align]);

  useEffect(() => {
    if (!open) {
      return;
    }

    function handlePointerDown(event: MouseEvent) {
      const target = event.target as Node;
      if (buttonRef.current?.contains(target) || panelRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  return (
    <>
      <span className={cn("inline-flex", className)}>
        <button
          ref={buttonRef}
          type="button"
          className="inline-flex size-7 items-center justify-center rounded-[length:var(--radius-sm)] text-[var(--fg-3)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--fg-1)]"
          aria-label={label}
          aria-expanded={open}
          aria-controls={open ? panelId : undefined}
          onClick={() => setOpen((value) => !value)}
        >
          <Info className="size-4" strokeWidth={1.75} aria-hidden />
        </button>
      </span>
      {open && position
        ? createPortal(
            <span
              ref={panelRef}
              id={panelId}
              role="tooltip"
              className="fixed z-[200] rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-2)] p-[length:var(--space-3)] text-left text-[length:var(--text-xs)] leading-[var(--lh-normal)] text-[var(--fg-2)] shadow-lg"
              style={{
                top: position.top,
                left: position.left,
                width: position.width,
              }}
            >
              {children}
            </span>,
            document.body,
          )
        : null}
    </>
  );
}
