"use client";

import { useEffect, useRef } from "react";

/**
 * Shared chrome for native <dialog> modals (single source for the layout
 * class string previously copy-pasted across every dialog component).
 */
export const NATIVE_DIALOG_BASE_CLASS =
  "fixed inset-0 z-50 m-auto overflow-y-auto rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] p-0 text-left text-[var(--fg-1)] shadow-[var(--shadow-3)] backdrop:bg-[oklch(0.08_0.01_240/0.55)] open:flex open:flex-col";

export const NATIVE_DIALOG_CLASS = `${NATIVE_DIALOG_BASE_CLASS} w-[min(28rem,calc(100vw-2rem))] max-h-[min(90vh,40rem)]`;

/**
 * Syncs a native <dialog> element's open state with a boolean.
 *
 * `modal: false` uses `show()` instead of `showModal()`. Modal dialogs put a
 * top-layer backdrop over the page that captures every click outside the
 * dialog — even when that backdrop is transparent. Stripe's test-mode badge
 * is injected outside the dialog, so it can only be clicked from a non-modal
 * dialog.
 */
export function useNativeDialog(open: boolean, options?: { modal?: boolean }) {
  const modal = options?.modal ?? true;
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }
    if (open) {
      if (!dialog.open) {
        if (modal) {
          dialog.showModal();
        } else {
          dialog.show();
        }
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open, modal]);

  return dialogRef;
}
