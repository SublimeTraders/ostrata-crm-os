"use client";

import { MessageSquarePlus, MessageSquareWarning } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";

import { SidebarCollapseButton } from "@/components/layout/collapsible-sidebar";
import { WorkspaceAvatar } from "@/components/workspace/workspace-branding";
import { DeletePilotThreadDialog } from "@/components/operations/delete-pilot-thread-dialog";
import { SubmitFeedbackModal } from "@/components/operations/submit-feedback-modal";
import { PilotThreadListModeToggle } from "@/components/operations/pilot-thread-list-mode-toggle";
import { PilotThreadListItem } from "@/components/operations/pilot-thread-list-item";
import { Button } from "@/components/ui/button";
import type { PilotThreadListItem as PilotThreadListItemType } from "@/lib/operations/pilot-threads-db";
import {
  shouldShowThreadAttentionDot,
  threadAttentionAriaKey,
} from "@/lib/operations/pilot-thread-attention-logic";
import type { PilotChatThread, PilotThreadListMode } from "@/lib/operations/types";
import { formatRelativeTimeFromTimestamp } from "@/lib/format/relative-time";

type Props = {
  threads: PilotChatThread[];
  summaries: PilotThreadListItemType[];
  listMode: PilotThreadListMode;
  listLoading?: boolean;
  activeThreadId: string | null;
  workspaceName?: string | null;
  workspaceAvatarUrl?: string | null;
  getThread?: (threadId: string) => PilotChatThread | null;
  isThinkingOnThread?: (threadId: string) => boolean;
  hasUnreadCompletion?: (threadId: string) => boolean;
  onListModeChange: (mode: PilotThreadListMode) => void;
  onSelect: (threadId: string) => void;
  onPrefetch?: (threadId: string) => void;
  onCreate: () => void;
  onRename: (threadId: string, title: string) => void;
  onDelete: (threadId: string) => void;
  onTogglePin: (threadId: string) => void;
  unopenedSharedCount?: number;
};

const formatRelativeTime = formatRelativeTimeFromTimestamp;

function ThreadRows({
  items,
  summaries,
  listMode,
  threads,
  activeThreadId,
  getThread,
  isThinkingOnThread,
  hasUnreadCompletion,
  onSelect,
  onPrefetch,
  onRename,
  onRequestDelete,
  onTogglePin,
  t,
}: {
  items: PilotThreadListItemType[];
  summaries: PilotThreadListItemType[];
  listMode: PilotThreadListMode;
  threads: PilotChatThread[];
  activeThreadId: string | null;
  getThread?: (threadId: string) => PilotChatThread | null;
  isThinkingOnThread?: (threadId: string) => boolean;
  hasUnreadCompletion?: (threadId: string) => boolean;
  onSelect: (threadId: string) => void;
  onPrefetch?: (threadId: string) => void;
  onRename: (threadId: string, title: string) => void;
  onRequestDelete: (thread: PilotChatThread) => void;
  onTogglePin: (threadId: string) => void;
  t: ReturnType<typeof useTranslations<"operations">>;
}) {
  return (
    <>
      {items.map((summary) => {
        const thread =
          threads.find((item) => item.id === summary.id) ??
          ({
            id: summary.id,
            title: summary.title,
            messages: [],
            createdAt: summary.updatedAt,
            updatedAt: summary.updatedAt,
            isOwner: summary.isOwner,
            ownerDisplayName: summary.ownerDisplayName,
            sharedWithCount: summary.sharedWithCount,
          } satisfies PilotChatThread);

        const cachedThread = getThread?.(summary.id) ?? thread;
        const isThinking = isThinkingOnThread?.(summary.id) ?? false;
        const unread = hasUnreadCompletion?.(summary.id) ?? false;
        const showAttentionDot =
          !isThinking &&
          shouldShowThreadAttentionDot({
            threadId: summary.id,
            activeThreadId,
            thread: cachedThread,
            hasUnreadCompletion: unread,
          });
        const attentionKey = threadAttentionAriaKey({
          hasUnreadCompletion: unread,
          thread: cachedThread,
        });
        const isOwner = summary.isOwner ?? thread.isOwner ?? listMode === "personal";

        return (
          <PilotThreadListItem
            key={summary.id}
            thread={thread}
            active={summary.id === activeThreadId}
            canDelete={isOwner && listMode === "personal" && summaries.length > 1}
            canRename={isOwner}
            isPinned={Boolean(summary.isPinned)}
            messageCount={summary.messageCount}
            showUnopenedIndicator={
              listMode === "shared" && summary.shareOpenedAt === null
            }
            showAttentionDot={showAttentionDot}
            attentionAriaLabel={attentionKey ? t(attentionKey) : undefined}
            isThinking={isThinking}
            thinkingAriaLabel={t("threadPilotWorking")}
            relativeTime={formatRelativeTime(thread.updatedAt)}
            onSelect={() => onSelect(summary.id)}
            onPrefetch={onPrefetch ? () => onPrefetch(summary.id) : undefined}
            onRename={(title) => onRename(summary.id, title)}
            onRequestDelete={() => onRequestDelete(thread)}
            onTogglePin={() => onTogglePin(summary.id)}
          />
        );
      })}
    </>
  );
}

export function PilotThreadSidebar({
  threads,
  summaries,
  listMode,
  listLoading = false,
  activeThreadId,
  workspaceName,
  workspaceAvatarUrl,
  getThread,
  isThinkingOnThread,
  hasUnreadCompletion,
  onListModeChange,
  onSelect,
  onPrefetch,
  onCreate,
  onRename,
  onDelete,
  onTogglePin,
  unopenedSharedCount = 0,
}: Props) {
  const t = useTranslations("operations");
  const [threadToDelete, setThreadToDelete] = useState<PilotChatThread | null>(null);
  const [feedbackOpen, setFeedbackOpen] = useState(false);

  const { pinned, recent } = useMemo(() => {
    const pinnedItems = summaries.filter((item) => item.isPinned);
    const recentItems = summaries.filter((item) => !item.isPinned);
    return { pinned: pinnedItems, recent: recentItems };
  }, [summaries]);

  const showPinnedSection = pinned.length > 0;

  return (
    <div className="operations-sidebar-inner">
      <div className="operations-sidebar-header">
        <div className="app-shell-sidebar-title-row">
          <p className="operations-sidebar-eyebrow">{t("title")}</p>
          <SidebarCollapseButton label={t("hideThreads")} />
        </div>
        {workspaceName ? (
          <div
            className="operations-sidebar-workspace flex min-w-0 items-center gap-[length:var(--space-2)]"
            title={workspaceName}
          >
            <WorkspaceAvatar name={workspaceName} imageUrl={workspaceAvatarUrl} size="sm" />
            <p className="truncate">{workspaceName}</p>
          </div>
        ) : null}
        {listMode === "personal" ? (
          <Button
            type="button"
            variant="default"
            size="sm"
            className="operations-new-thread-btn mt-[length:var(--space-4)] w-full"
            onClick={onCreate}
          >
            <MessageSquarePlus className="size-4" strokeWidth={1.75} aria-hidden />
            {t("newThread")}
          </Button>
        ) : null}
        <PilotThreadListModeToggle
          mode={listMode}
          disabled={listLoading}
          unopenedSharedCount={unopenedSharedCount}
          onChange={onListModeChange}
        />
      </div>

      <nav className="operations-thread-list" aria-label={t("threadsNav")}>
        {listLoading ? (
          <p className="operations-thread-empty">{t("loadingThreads")}</p>
        ) : summaries.length === 0 ? (
          <p className="operations-thread-empty">
            {listMode === "personal" ? t("noThreadsYet") : t("noSharedThreads")}
          </p>
        ) : (
          <ul className="operations-thread-ul">
            {showPinnedSection ? (
              <>
                <li className="operations-thread-section-label" aria-hidden>
                  {t("threadSectionPinned")}
                </li>
                <ThreadRows
                  items={pinned}
                  summaries={summaries}
                  listMode={listMode}
                  threads={threads}
                  activeThreadId={activeThreadId}
                  getThread={getThread}
                  isThinkingOnThread={isThinkingOnThread}
                  hasUnreadCompletion={hasUnreadCompletion}
                  onSelect={onSelect}
                  onPrefetch={onPrefetch}
                  onRename={onRename}
                  onRequestDelete={setThreadToDelete}
                  onTogglePin={onTogglePin}
                  t={t}
                />
                {recent.length > 0 ? (
                  <li className="operations-thread-section-label" aria-hidden>
                    {t("threadSectionRecent")}
                  </li>
                ) : null}
              </>
            ) : null}
            <ThreadRows
              items={showPinnedSection ? recent : summaries}
              summaries={summaries}
              listMode={listMode}
              threads={threads}
              activeThreadId={activeThreadId}
              getThread={getThread}
              isThinkingOnThread={isThinkingOnThread}
              hasUnreadCompletion={hasUnreadCompletion}
              onSelect={onSelect}
              onPrefetch={onPrefetch}
              onRename={onRename}
              onRequestDelete={setThreadToDelete}
              onTogglePin={onTogglePin}
              t={t}
            />
          </ul>
        )}
      </nav>

      <footer className="operations-sidebar-footer">
        <button
          type="button"
          className="operations-sidebar-feedback-btn"
          onClick={() => setFeedbackOpen(true)}
        >
          <MessageSquareWarning className="size-4 shrink-0" strokeWidth={1.75} aria-hidden />
          {t("submitFeedback")}
        </button>
      </footer>

      <SubmitFeedbackModal open={feedbackOpen} onClose={() => setFeedbackOpen(false)} />

      <DeletePilotThreadDialog
        thread={threadToDelete}
        onClose={() => setThreadToDelete(null)}
        onConfirm={() => {
          if (threadToDelete) onDelete(threadToDelete.id);
        }}
      />
    </div>
  );
}
