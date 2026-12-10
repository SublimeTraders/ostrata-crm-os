"use client";

import { MessageSquarePlus } from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";

import {
  createTelegramThreadAction,
  getTelegramAppContextAction,
  getTelegramThreadsAction,
  switchTelegramThreadAction,
} from "@/app/[locale]/telegram/actions";
import { TelegramMiniAppHeader } from "@/components/telegram/telegram-mini-app-header";
import { TelegramMiniAppShell } from "@/components/telegram/telegram-mini-app-shell";
import { TelegramTabBar } from "@/components/telegram/telegram-tab-bar";
import { Button } from "@/components/ui/button";
import { formatRelativeTimeFromIso } from "@/lib/format/relative-time";
import { cn } from "@/lib/utils";

export function TelegramThreadsView() {
  const router = useRouter();
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [switchingId, setSwitchingId] = React.useState<string | null>(null);
  const [workspaceName, setWorkspaceName] = React.useState<string | null>(null);
  const [workspaceAvatarUrl, setWorkspaceAvatarUrl] = React.useState<string | null>(null);
  const [pilotName, setPilotName] = React.useState("Pilot");
  const [activeThreadId, setActiveThreadId] = React.useState<string | null>(null);
  const [threads, setThreads] = React.useState<
    { id: string; title: string; updatedAt: string; messageCount: number }[]
  >([]);

  React.useEffect(() => {
    async function load() {
      const [contextResult, threadsResult] = await Promise.all([
        getTelegramAppContextAction(),
        getTelegramThreadsAction(),
      ]);

      if (!contextResult.ok || !threadsResult.ok) {
        setError("Could not load workspace data.");
        setLoading(false);
        return;
      }

      setWorkspaceName(contextResult.workspaceName);
      setWorkspaceAvatarUrl(contextResult.workspaceAvatarUrl);
      setPilotName(contextResult.pilotName);
      setThreads(threadsResult.threads);
      setActiveThreadId(threadsResult.activeThreadId);
      setLoading(false);
    }
    void load();
  }, []);

  async function openThread(threadId: string) {
    if (switchingId) return;
    setSwitchingId(threadId);
    const result = await switchTelegramThreadAction(threadId);
    if (!result.ok) {
      setError(result.error);
      setSwitchingId(null);
      return;
    }
    router.push("/telegram");
  }

  async function startNewThread() {
    if (switchingId) return;
    setSwitchingId("new");
    const result = await createTelegramThreadAction();
    if (!result.ok) {
      setError(result.error);
      setSwitchingId(null);
      return;
    }
    router.push("/telegram");
  }

  return (
    <TelegramMiniAppShell>
      <div className="operations-sidebar-inner telegram-mini-app-pane">
        <TelegramMiniAppHeader
          eyebrow="Operations"
          workspaceName={workspaceName}
          workspaceAvatarUrl={workspaceAvatarUrl}
          hint={`Your ${pilotName} threads — also available in the bot chat.`}
        >
          <Button
            type="button"
            variant="default"
            size="sm"
            className="operations-new-thread-btn mt-[length:var(--space-4)] w-full"
            disabled={switchingId !== null}
            onClick={() => void startNewThread()}
          >
            <MessageSquarePlus className="size-4" strokeWidth={1.75} aria-hidden />
            New thread
          </Button>
        </TelegramMiniAppHeader>
        <main className="telegram-mini-app-main">
          <nav className="operations-thread-list" aria-label="Threads">
            {loading ? (
              <p className="operations-thread-empty">Loading threads…</p>
            ) : error ? (
              <p className="pilot-related-panel-status pilot-related-panel-status--error">
                {error}
              </p>
            ) : threads.length === 0 ? (
              <p className="operations-thread-empty">No threads yet</p>
            ) : (
              <ul className="operations-thread-ul">
                {threads.map((thread) => (
                  <li key={thread.id} className="operations-thread-li">
                    <button
                      type="button"
                      className={cn(
                        "operations-thread-item telegram-thread-item",
                        thread.id === activeThreadId && "operations-thread-item--active",
                      )}
                      disabled={switchingId !== null}
                      aria-current={thread.id === activeThreadId ? "true" : undefined}
                      onClick={() => void openThread(thread.id)}
                    >
                      <span className="operations-thread-item-title-row">
                        <span className="operations-thread-item-title">{thread.title}</span>
                      </span>
                      <span className="operations-thread-item-meta">
                        {switchingId === thread.id
                          ? "Opening…"
                          : formatRelativeTimeFromIso(thread.updatedAt)}
                        {thread.messageCount > 0 ? (
                          <span className="operations-thread-item-count">
                            {" "}
                            · {thread.messageCount} msgs
                          </span>
                        ) : null}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </nav>
        </main>
      </div>
      <TelegramTabBar />
    </TelegramMiniAppShell>
  );
}
