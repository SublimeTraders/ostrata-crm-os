"use client";

import { useEffect } from "react";

import { PilotEmailComposePanel } from "@/components/operations/pilot-email-compose-panel";
import type { PilotEmailComposeMeta } from "@/lib/operations/types";
import { cn } from "@/lib/utils";

type Props = {
  open: boolean;
  meta: PilotEmailComposeMeta | null;
  contactsSchemaId: string;
  loading?: boolean;
  error?: string | null;
  onClose: () => void;
  onMetaChange: (meta: PilotEmailComposeMeta) => void;
};

export function EmailComposeBottomSheet({
  open,
  meta,
  contactsSchemaId,
  loading = false,
  error = null,
  onClose,
  onMetaChange,
}: Props) {
  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      onClose();
    }
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [onClose, open]);

  if (!open) {
    return null;
  }

  return (
    <div className="email-compose-bottom-sheet-host" role="presentation">
      <button
        type="button"
        className="email-compose-bottom-sheet-scrim"
        aria-label="Close email compose"
        onClick={onClose}
      />
      <div
        className={cn(
          "email-compose-bottom-sheet",
          loading && "email-compose-bottom-sheet--loading",
          meta?.status === "sent" && "email-compose-bottom-sheet--sent",
        )}
        role="dialog"
        aria-modal="true"
      >
        {loading ? (
          <div className="email-compose-bottom-sheet-loading" data-testid="email-compose-panel">
            …
          </div>
        ) : error ? (
          <p className="email-compose-bottom-sheet-error">{error}</p>
        ) : meta ? (
          <PilotEmailComposePanel
            meta={meta}
            contactsSchemaId={contactsSchemaId}
            onDismiss={onClose}
            onMetaChange={(next) => {
              onMetaChange(next);
              if (next.status === "cancelled") {
                onClose();
              }
            }}
          />
        ) : null}
      </div>
    </div>
  );
}
