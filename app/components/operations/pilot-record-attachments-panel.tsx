"use client";

import { ArrowLeft, ArrowRight } from "lucide-react";
import { useEffect, useRef } from "react";
import { useTranslations } from "next-intl";

import { PilotRecordAttachmentsBody } from "@/components/operations/pilot-record-attachments-section";
import { getEffectiveSchemaPermissions } from "@/lib/operations/member-record-permissions";
import { scrollPilotWorkspaceToElement } from "@/lib/operations/pilot-thread-scroll";
import type { PilotRecordPermissions } from "@/lib/operations/types";
import { cn } from "@/lib/utils";

type Target = {
  schemaId: string;
  recordId: string;
  recordName: string;
};

type Props = {
  target: Target;
  onClose: () => void;
  permissions?: PilotRecordPermissions;
  className?: string;
  /** Left-docked panels close toward the record, so the arrow points right. */
  closeArrow?: "left" | "right";
};

export function PilotRecordAttachmentsPanel({
  target,
  onClose,
  permissions,
  className,
  closeArrow,
}: Props) {
  const panelRef = useRef<HTMLElement | null>(null);
  const t = useTranslations("operations.recordCard");
  const dockedLeft = Boolean(className?.includes("sv-record-notes-panel"));
  const CloseIcon =
    (closeArrow ?? (dockedLeft ? "right" : "left")) === "right" ? ArrowRight : ArrowLeft;
  const canUpdate = permissions
    ? getEffectiveSchemaPermissions(permissions, target.schemaId).canUpdate
    : true;

  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    const frame = requestAnimationFrame(() => scrollPilotWorkspaceToElement(panel));
    return () => cancelAnimationFrame(frame);
  }, [target.recordId, target.schemaId]);

  return (
    <aside
      ref={panelRef}
      className={cn("pilot-related-panel pilot-attachments-panel", className)}
      role="complementary"
      aria-label={t("attachments")}
    >
      <div className="pilot-related-panel-header">
        <button
          type="button"
          className="pilot-related-panel-back"
          onClick={onClose}
          aria-label={t("backToRecord")}
        >
          <CloseIcon className="size-4" strokeWidth={2} aria-hidden />
        </button>
        <div className="pilot-related-panel-heading">
          <p className="pilot-related-panel-eyebrow">{t("attachments")}</p>
          <h3 className="pilot-related-panel-title">{target.recordName}</h3>
        </div>
      </div>

      <div className="pilot-related-panel-body">
        <PilotRecordAttachmentsBody
          schemaId={target.schemaId}
          recordId={target.recordId}
          active
          canUpdate={canUpdate}
        />
      </div>
    </aside>
  );
}
