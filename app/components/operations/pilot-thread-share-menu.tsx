"use client";

import { Check, Share2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

import {
  listShareableWorkspaceMembersAction,
  setPilotThreadSharesAction,
  type ShareableWorkspaceMember,
} from "@/app/[locale]/dashboard/operations/pilot-threads-actions";
import { logUnlessPilotTransportError } from "@/lib/operations/server-action-errors";
import { Button } from "@/components/ui/button";
import { InfoHint } from "@/components/ui/info-hint";
import { Input } from "@/components/ui/input";
import type { PilotThreadShareMember } from "@/lib/operations/types";
import { cn } from "@/lib/utils";

type Props = {
  threadId: string;
  sharedWith: PilotThreadShareMember[];
  onSharedWithChange: (sharedWith: PilotThreadShareMember[]) => void;
};

function withSharedFlags(
  members: ShareableWorkspaceMember[],
  sharedIds: Set<string>,
): ShareableWorkspaceMember[] {
  return members.map((member) => ({
    ...member,
    isShared: sharedIds.has(member.userId),
  }));
}

function sharedWithFromMembers(
  members: ShareableWorkspaceMember[],
  sharedIds: Set<string>,
): PilotThreadShareMember[] {
  return members
    .filter((member) => sharedIds.has(member.userId))
    .map((member) => ({
      userId: member.userId,
      displayName: member.displayName,
    }));
}

type SharePanelPosition = {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
};

const SHARE_PANEL_MARGIN = 8;
const SHARE_PANEL_WIDTH = 320;

function getSharePanelPosition(trigger: HTMLElement): SharePanelPosition {
  const rect = trigger.getBoundingClientRect();
  const width = Math.min(SHARE_PANEL_WIDTH, window.innerWidth - SHARE_PANEL_MARGIN * 2);
  let left = rect.right - width;
  left = Math.max(
    SHARE_PANEL_MARGIN,
    Math.min(left, window.innerWidth - width - SHARE_PANEL_MARGIN),
  );
  const top = rect.bottom + SHARE_PANEL_MARGIN;
  const maxHeight = Math.min(384, window.innerHeight - top - SHARE_PANEL_MARGIN);

  return { top, left, width, maxHeight };
}

export function PilotThreadShareMenu({
  threadId,
  sharedWith,
  onSharedWithChange,
}: Props) {
  const t = useTranslations("operations");
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [allMembers, setAllMembers] = useState<ShareableWorkspaceMember[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [panelPosition, setPanelPosition] = useState<SharePanelPosition | null>(null);
  const triggerRef = useRef<HTMLSpanElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const sharedIdsRef = useRef(new Set(sharedWith.map((member) => member.userId)));

  const syncPanelPosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) {
      return;
    }
    setPanelPosition(getSharePanelPosition(trigger));
  }, []);

  useEffect(() => {
    sharedIdsRef.current = new Set(sharedWith.map((member) => member.userId));
    setAllMembers((prev) =>
      prev.length > 0 ? withSharedFlags(prev, sharedIdsRef.current) : prev,
    );
  }, [sharedWith]);

  useEffect(() => {
    if (!open) {
      return;
    }

    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) {
        setLoading(true);
        setLoadError(false);
      }
    });

    void listShareableWorkspaceMembersAction()
      .then((result) => {
        if (cancelled) {
          return;
        }
        if (result.ok) {
          setAllMembers(withSharedFlags(result.members, sharedIdsRef.current));
        } else {
          setLoadError(true);
        }
      })
      .catch((error) => {
        logUnlessPilotTransportError("[pilot-thread-share] load members", error);
        if (!cancelled) {
          setLoadError(true);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [open]);

  const [prevOpen, setPrevOpen] = useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (!open && panelPosition !== null) setPanelPosition(null);
  }

  useEffect(() => {
    if (!open) {
      return;
    }

    syncPanelPosition();

    function onPointerDown(event: PointerEvent) {
      const target = event.target as Node;
      if (!triggerRef.current?.contains(target) && !panelRef.current?.contains(target)) {
        setOpen(false);
      }
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    const onReposition = () => syncPanelPosition();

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
  }, [open, syncPanelPosition]);

  const filteredMembers = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return allMembers;
    }
    return allMembers.filter(
      (member) =>
        member.displayName.toLowerCase().includes(q) ||
        (member.email?.toLowerCase().includes(q) ?? false),
    );
  }, [allMembers, query]);

  async function toggleMember(userId: string, nextChecked: boolean) {
    const previousIds = new Set(sharedIdsRef.current);
    const nextIds = new Set(previousIds);
    if (nextChecked) {
      nextIds.add(userId);
    } else {
      nextIds.delete(userId);
    }

    const previousMembers = allMembers;
    const optimisticMembers = withSharedFlags(allMembers, nextIds);
    const optimisticShared = sharedWithFromMembers(optimisticMembers, nextIds);

    sharedIdsRef.current = nextIds;
    setAllMembers(optimisticMembers);
    onSharedWithChange(optimisticShared);
    setSaving(true);

    const result = await setPilotThreadSharesAction({
      threadId,
      sharedUserIds: [...nextIds],
    });

    setSaving(false);

    if (!result.ok) {
      sharedIdsRef.current = previousIds;
      setAllMembers(previousMembers);
      onSharedWithChange(sharedWithFromMembers(previousMembers, previousIds));
      return;
    }

    sharedIdsRef.current = new Set(result.sharedWith.map((member) => member.userId));
    setAllMembers((prev) => withSharedFlags(prev, sharedIdsRef.current));
    onSharedWithChange(result.sharedWith);
  }

  const sharePanel =
    open && panelPosition
      ? createPortal(
          <div
            ref={panelRef}
            className="pilot-thread-share-panel"
            style={{
              position: "fixed",
              top: panelPosition.top,
              left: panelPosition.left,
              width: panelPosition.width,
              maxHeight: panelPosition.maxHeight,
              zIndex: 50,
            }}
          >
            <div className="flex items-start justify-between gap-[length:var(--space-2)]">
              <p className="text-[length:var(--text-xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]">
                {t("shareThread")}
              </p>
              <InfoHint align="end" label={t("shareHintLabel")}>
                {t("shareHint")}
              </InfoHint>
            </div>

            {sharedWith.length > 0 ? (
              <div className="mt-[length:var(--space-3)]">
                <p className="text-[length:var(--text-2xs)] font-medium uppercase tracking-wide text-[var(--fg-4)]">
                  {t("sharedWith")}
                </p>
                <ul className="mt-[length:var(--space-2)] flex flex-wrap gap-[length:var(--space-2)]">
                  {sharedWith.map((member) => (
                    <li
                      key={member.userId}
                      className="rounded-[length:var(--radius-xs)] bg-[var(--surface-3)] px-[length:var(--space-2)] py-0.5 text-[length:var(--text-2xs)] text-[var(--fg-2)]"
                    >
                      {member.displayName}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            <div className="mt-[length:var(--space-4)]">
              <Input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t("searchMembers")}
                className="h-8 text-[length:var(--text-sm)]"
                autoComplete="off"
                disabled={loading}
              />
            </div>

            <ul className="pilot-thread-share-member-list" aria-busy={loading || saving}>
              {loading ? (
                <li className="pilot-thread-share-member-empty">{t("loadingMembers")}</li>
              ) : loadError ? (
                <li className="pilot-thread-share-member-empty">{t("couldNotLoadMembers")}</li>
              ) : filteredMembers.length === 0 ? (
                <li className="pilot-thread-share-member-empty">{t("noMembersFound")}</li>
              ) : (
                filteredMembers.map((member) => (
                  <li key={member.userId}>
                    <label
                      className={cn(
                        "pilot-thread-share-member-row",
                        member.isShared && "pilot-thread-share-member-row--active",
                      )}
                    >
                      <input
                        type="checkbox"
                        className="sr-only"
                        checked={member.isShared}
                        disabled={saving}
                        onChange={(event) =>
                          void toggleMember(member.userId, event.target.checked)
                        }
                      />
                      <span className="pilot-thread-share-member-check" aria-hidden>
                        {member.isShared ? <Check className="size-3" /> : null}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[length:var(--text-sm)] text-[var(--fg-1)]">
                          {member.displayName}
                        </span>
                        {member.email ? (
                          <span className="block truncate font-mono text-[length:var(--text-2xs)] text-[var(--fg-4)]">
                            {member.email}
                          </span>
                        ) : null}
                      </span>
                    </label>
                  </li>
                ))
              )}
            </ul>
          </div>,
          document.body,
        )
      : null;

  return (
    <>
      <span ref={triggerRef} className="inline-flex">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="h-8 gap-[length:var(--space-2)] px-3"
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
        >
          <Share2 className="size-3.5" aria-hidden />
          {t("share")}
        </Button>
      </span>
      {sharePanel}
    </>
  );
}
