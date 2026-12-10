"use client";

import { Loader2, Pin } from "lucide-react";
import { useTranslations } from "next-intl";
import { memo, useRef, useState } from "react";

import { PilotThreadRowMenu } from "@/components/operations/pilot-thread-row-menu";
import { SwipeDeleteThreadRow } from "@/components/operations/swipe-delete-thread-row";
import { ThreadRenameField } from "@/components/operations/thread-rename-field";
import type { PilotChatThread } from "@/lib/operations/types";
import { cn } from "@/lib/utils";

type SwipeRowHandle = {
  close: () => void;
};

type Props = {
  thread: PilotChatThread;
  active: boolean;
  canDelete: boolean;
  canRename?: boolean;
  isPinned?: boolean;
  messageCount?: number;
  showUnopenedIndicator?: boolean;
  showAttentionDot?: boolean;
  attentionAriaLabel?: string;
  isThinking?: boolean;
  thinkingAriaLabel?: string;
  pinPending?: boolean;
  relativeTime: string;
  onSelect: () => void;
  onPrefetch?: () => void;
  onRename: (title: string) => void;
  onRequestDelete: () => void;
  onTogglePin: () => void;
};

export const PilotThreadListItem = memo(function PilotThreadListItem({
  thread,
  active,
  canDelete,
  canRename = true,
  isPinned = false,
  messageCount,
  showUnopenedIndicator = false,
  showAttentionDot = false,
  attentionAriaLabel,
  isThinking = false,
  thinkingAriaLabel,
  pinPending = false,
  relativeTime,
  onSelect,
  onPrefetch,
  onRename,
  onRequestDelete,
  onTogglePin,
}: Props) {
  const t = useTranslations("operations");
  const count = messageCount ?? thread.messages.length;
  const [isRenaming, setIsRenaming] = useState(false);
  const swipeRef = useRef<SwipeRowHandle>(null);

  function handleSelect() {
    swipeRef.current?.close();
    onSelect();
  }

  if (isRenaming) {
    return (
      <li className="operations-thread-li operations-thread-li--editing">
        <ThreadRenameField
          key={thread.id}
          value={thread.title}
          onCommit={(title) => {
            onRename(title);
            setIsRenaming(false);
          }}
          onCancel={() => setIsRenaming(false)}
        />
      </li>
    );
  }

  return (
    <li
      className={cn(
        "operations-thread-li",
        isThinking && "operations-thread-li--in-progress",
      )}
    >
      <SwipeDeleteThreadRow
        ref={swipeRef}
        canDelete={canDelete}
        deleteLabel={`Delete ${thread.title}`}
        onDeleteRequest={onRequestDelete}
      >
        <div
          className={cn(
            "operations-thread-item",
            active && "operations-thread-item--active",
            isThinking && "operations-thread-item--in-progress",
            isPinned && "operations-thread-item--pinned",
          )}
          onMouseEnter={onPrefetch}
          onFocusCapture={onPrefetch}
        >
          <button
            type="button"
            className="operations-thread-item-main"
            aria-current={active ? "true" : undefined}
            onClick={handleSelect}
            onDoubleClick={
              canRename
                ? (e) => {
                    e.preventDefault();
                    swipeRef.current?.close();
                    setIsRenaming(true);
                  }
                : undefined
            }
            title={canRename ? t("doubleClickRename") : undefined}
          >
            <span className="operations-thread-item-row">
              <span className="operations-thread-item-title-row">
                {isPinned ? (
                  <Pin
                    className="operations-thread-pin-icon size-2.5 shrink-0 text-[var(--fg-4)]"
                    strokeWidth={1.75}
                    aria-hidden
                  />
                ) : null}
                <span className="operations-thread-item-title">{thread.title}</span>
                {!isThinking && showAttentionDot ? (
                  <span
                    className="operations-thread-attention-dot"
                    aria-label={attentionAriaLabel}
                  />
                ) : !isThinking && showUnopenedIndicator ? (
                  <span
                    className="operations-thread-unopened-dot"
                    aria-label={t("newSharedThread")}
                  />
                ) : null}
              </span>
              <span className="operations-thread-item-meta">
                {isThinking ? (
                  <span
                    className="operations-thread-working"
                    aria-label={thinkingAriaLabel ?? t("threadPilotWorking")}
                  >
                    <Loader2 className="operations-thread-working-spinner" aria-hidden />
                  </span>
                ) : null}
                {relativeTime}
                {count > 0 ? (
                  <span className="operations-thread-item-count">
                    · {t("threadMessageCount", { count })}
                  </span>
                ) : null}
                {!canRename && thread.ownerDisplayName ? (
                  <span className="operations-thread-item-count">· {thread.ownerDisplayName}</span>
                ) : null}
              </span>
            </span>
          </button>
          <PilotThreadRowMenu
            isPinned={isPinned}
            canRename={canRename}
            canDelete={canDelete}
            pinPending={pinPending}
            onRename={() => setIsRenaming(true)}
            onTogglePin={onTogglePin}
            onDelete={onRequestDelete}
          />
        </div>
      </SwipeDeleteThreadRow>
    </li>
  );
});
