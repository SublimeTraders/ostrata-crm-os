"use client";

import "@/app/operations.css";

import {
  Crosshair,
  Loader2,
  MessageSquare,
  PanelRightClose,
  Send,
  Sparkles,
  Square,
  User,
  X,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import {
  getLiveViewThreadAction,
  runLiveViewChatTurnAction,
} from "@/app/[locale]/dashboard/views/actions";
import {
  buildSelectedElementPromptBlock,
  describeSelectedElement,
  type LiveViewSelectedElement,
} from "@/lib/live-views/live-view-element-picker";
import { PilotMessageContent } from "@/components/operations/pilot-message-content";
import { PilotThinkingIndicator } from "@/components/operations/pilot-thinking-indicator";
import { catchPilotTransportError, isServerActionTransportError, logUnlessPilotTransportError } from "@/lib/operations/server-action-errors";
import { Button } from "@/components/ui/button";
import { WorkspaceAvatar } from "@/components/workspace/workspace-branding";
import type { PilotMessage } from "@/lib/operations/types";
import { useClientOnly } from "@/lib/hooks/use-client-only";
import { cn } from "@/lib/utils";

function PilotChatAvatar({
  pilotName,
  pilotAvatarUrl,
}: {
  pilotName: string;
  pilotAvatarUrl?: string | null;
}) {
  if (pilotAvatarUrl) {
    return (
      <WorkspaceAvatar
        name={pilotName}
        imageUrl={pilotAvatarUrl}
        size="sm"
        className="size-full rounded-[inherit] border-0 bg-transparent"
      />
    );
  }

  return <Sparkles className="size-3.5 text-[var(--accent)]" strokeWidth={1.75} />;
}

const WORKING_STATUS_KEYS = [
  "workingReading",
  "workingRegenerating",
  "workingApplying",
] as const;

function ChatMessageRow({
  message,
  pilotName,
  pilotAvatarUrl,
}: {
  message: PilotMessage;
  pilotName: string;
  pilotAvatarUrl?: string | null;
}) {
  const isUser = message.role === "user";

  return (
    <article
      className={cn(
        "pilot-message",
        isUser ? "pilot-message--user" : "pilot-message--assistant",
      )}
    >
      {!isUser ? (
        <div className="pilot-message-avatar" aria-hidden="true">
          <PilotChatAvatar pilotName={pilotName} pilotAvatarUrl={pilotAvatarUrl} />
        </div>
      ) : null}

      <div className={cn("pilot-message-bubble", isUser && "pilot-message-bubble--user")}>
        <header className="mb-[length:var(--space-1)] flex flex-wrap items-center gap-x-[length:var(--space-2)] gap-y-0.5">
          <span className={cn("t-label", isUser ? "text-[var(--fg-2)]" : "text-[var(--fg-3)]")}>
            {isUser ? "You" : pilotName}
          </span>
          {!isUser && message.toolCalls?.length ? (
            <span className="flex flex-wrap gap-[length:var(--space-1)]">
              {message.toolCalls.map((tool, index) => (
                <span key={`${tool.name}-${index}`} className="pilot-tool-chip">
                  {tool.name}
                </span>
              ))}
            </span>
          ) : null}
        </header>
        <PilotMessageContent content={message.content} />
      </div>

      {isUser ? (
        <div className="pilot-message-avatar pilot-message-avatar--user" aria-hidden="true">
          <User className="size-3.5 text-[var(--fg-2)]" strokeWidth={1.75} />
        </div>
      ) : null}
    </article>
  );
}

type ChatWorkingRowProps = {
  status: string;
  pilotName: string;
  pilotAvatarUrl?: string | null;
  onStop: () => void;
};

function ChatWorkingRow({
  status,
  pilotName,
  pilotAvatarUrl,
  onStop,
  stopLabel,
  stopAriaLabel,
}: ChatWorkingRowProps & { stopLabel: string; stopAriaLabel: string }) {
  return (
    <article
      className="pilot-message pilot-message--assistant"
      aria-live="polite"
      aria-label={`${pilotName} is updating the view`}
    >
      <div className="pilot-message-avatar" aria-hidden="true">
        <PilotChatAvatar pilotName={pilotName} pilotAvatarUrl={pilotAvatarUrl} />
      </div>
      <div className="pilot-message-bubble">
        <header className="mb-[length:var(--space-2)] flex flex-wrap items-center gap-x-[length:var(--space-2)] gap-y-1">
          <span className="t-label text-[var(--fg-3)]">{pilotName}</span>
          <span className="pilot-tool-chip">modify_live_view</span>
          <span className="text-[length:var(--text-2xs)] text-[var(--fg-3)]">{status}</span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="ml-auto h-7 gap-1 px-2 text-[length:var(--text-2xs)] text-[var(--fg-3)]"
            onClick={onStop}
            aria-label={stopAriaLabel}
          >
            <Square className="size-3 fill-current" strokeWidth={0} />
            {stopLabel}
          </Button>
        </header>
        <PilotThinkingIndicator compact />
      </div>
    </article>
  );
}

type ModifyButtonProps = {
  open: boolean;
  busy?: boolean;
  onOpenChange: (open: boolean) => void;
};

export function LiveViewModifyButton({ open, busy = false, onOpenChange }: ModifyButtonProps) {
  const t = useTranslations("views");

  return (
    <Button
      type="button"
      variant={open ? "secondary" : "outline"}
      size="sm"
      className="gap-[length:var(--space-2)]"
      onClick={() => onOpenChange(!open)}
      aria-label={
        busy && !open
          ? `${t("modify")} — ${t("workingApplying")}`
          : open
            ? t("closeChat")
            : t("modifyChat")
      }
      aria-pressed={open}
      aria-busy={busy}
    >
      {busy && !open ? (
        <Loader2 className="size-4 animate-spin" strokeWidth={1.5} aria-hidden="true" />
      ) : (
        <MessageSquare className="size-4" strokeWidth={1.5} />
      )}
      {t("modify")}
    </Button>
  );
}

type PanelProps = {
  open: boolean;
  viewId: string;
  pilotName: string;
  pilotAvatarUrl?: string | null;
  onMinimize: () => void;
  onClose: () => void;
  onViewUpdated: (htmlVersion: number) => void;
  onBusyChange?: (busy: boolean) => void;
  /** Element targeting (click-to-select in the view). */
  selectedElement?: LiveViewSelectedElement | null;
  selectingElement?: boolean;
  onToggleSelectElement?: () => void;
  onClearSelectedElement?: () => void;
};

export function LiveViewChatPanel({
  open,
  viewId,
  pilotName,
  pilotAvatarUrl,
  onMinimize,
  onClose,
  onViewUpdated,
  onBusyChange,
  selectedElement,
  selectingElement = false,
  onToggleSelectElement,
  onClearSelectedElement,
}: PanelProps) {
  const t = useTranslations("views");
  const [messages, setMessages] = useState<PilotMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [workingStatusIndex, setWorkingStatusIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const inflightRequestIdRef = useRef(0);
  const cancelledRequestIdsRef = useRef(new Set<number>());
  const portalReady = useClientOnly();
  const [prevSending, setPrevSending] = useState(sending);
  if (sending !== prevSending) {
    setPrevSending(sending);
    if (!sending && workingStatusIndex !== 0) setWorkingStatusIndex(0);
  }

  useEffect(() => {
    let cancelled = false;
    void catchPilotTransportError(
      getLiveViewThreadAction(viewId).then((result) => {
        if (!cancelled && result.ok) {
          setMessages(result.messages);
        }
      }),
      "[live-view-chat-dock] load thread",
    );
    return () => {
      cancelled = true;
    };
  }, [viewId]);

  useEffect(() => {
    const scrollEl = scrollRef.current;
    if (!scrollEl) return;
    scrollEl.scrollTo({ top: scrollEl.scrollHeight, behavior: "smooth" });
  }, [messages, sending, workingStatusIndex]);

  useEffect(() => {
    if (!sending) {
      return;
    }

    const interval = window.setInterval(() => {
      setWorkingStatusIndex((index) => (index + 1) % WORKING_STATUS_KEYS.length);
    }, 2400);

    return () => window.clearInterval(interval);
  }, [sending]);

  useEffect(() => {
    onBusyChange?.(sending);
  }, [onBusyChange, sending]);

  const stopInflightRequest = useCallback(() => {
    const requestId = inflightRequestIdRef.current;
    if (!requestId || cancelledRequestIdsRef.current.has(requestId)) {
      return;
    }
    cancelledRequestIdsRef.current.add(requestId);
    setSending(false);
    setError(null);
    setMessages((prev) => [
      ...prev,
      {
        id: `stopped-${requestId}`,
        role: "assistant",
        content: "Update stopped.",
        createdAt: Date.now(),
      },
    ]);
  }, []);

  async function handleSend() {
    const text = draft.trim();
    if (!text) {
      if (sending) {
        stopInflightRequest();
      }
      return;
    }
    if (sending) return;

    const requestId = ++inflightRequestIdRef.current;
    cancelledRequestIdsRef.current.delete(requestId);

    setSending(true);
    setError(null);
    setDraft("");

    const elementBlock = selectedElement
      ? `\n\n${buildSelectedElementPromptBlock(selectedElement)}`
      : "";
    const fullText = `${text}${elementBlock}`;

    const optimisticUser: PilotMessage = {
      id: `tmp-${Date.now()}`,
      role: "user",
      content: selectedElement
        ? `${text}\n\n→ ${describeSelectedElement(selectedElement)}`
        : text,
      createdAt: Date.now(),
    };
    setMessages((prev) => [...prev, optimisticUser]);
    onClearSelectedElement?.();

    try {
      const result = await runLiveViewChatTurnAction({ viewId, userText: fullText });

      if (cancelledRequestIdsRef.current.has(requestId)) {
        return;
      }

      if (!result.ok) {
        setError(result.error);
        return;
      }

      setMessages((prev) => [...prev, result.assistantMessage]);
      onViewUpdated(result.htmlVersion);
    } catch (error) {
      if (cancelledRequestIdsRef.current.has(requestId)) {
        return;
      }
      logUnlessPilotTransportError("[live-view-chat-dock] chat turn", error);
      if (!isServerActionTransportError(error)) {
        setError(error instanceof Error ? error.message : "Something went wrong.");
      }
    } finally {
      if (!cancelledRequestIdsRef.current.has(requestId)) {
        setSending(false);
      }
    }
  }

  const workingStatus = t(WORKING_STATUS_KEYS[workingStatusIndex] ?? WORKING_STATUS_KEYS[0]);

  const panel = (
    <aside
      className={cn(
        "live-view-chat-panel fixed right-0 z-[180] flex w-[min(28rem,94vw)] max-w-[94vw] flex-col overflow-hidden border-l border-[var(--border-1)] bg-[var(--surface-1)] shadow-xl transition-transform duration-200 ease-out",
        "top-[var(--site-nav-height)] bottom-0",
        open ? "translate-x-0" : "pointer-events-none translate-x-full",
      )}
      role="dialog"
      aria-label={t("modifyDialogAria")}
      aria-hidden={!open}
      inert={!open ? true : undefined}
      data-live-view-modify-panel
    >
      <header className="flex shrink-0 items-center justify-between gap-[length:var(--space-3)] border-b border-[var(--border-1)] bg-[var(--surface-1)] px-[length:var(--space-4)] py-[length:var(--space-3)]">
        <div className="min-w-0">
          <p className="text-[length:var(--text-sm)] font-semibold text-[var(--fg-1)]">
            {t("modifyViewTitle")}
          </p>
          <p className="text-[length:var(--text-2xs)] text-[var(--fg-3)]">
            {t("modifyViewSubtitle")}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-[length:var(--space-1)]">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="text-[var(--accent)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-hover)]"
            onClick={onMinimize}
            aria-label={t("minimizeChat")}
          >
            <PanelRightClose className="size-4" strokeWidth={1.5} />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label={t("closeChat")}
          >
            <X className="size-4" />
          </Button>
        </div>
      </header>

      <div
        ref={scrollRef}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-[length:var(--space-4)] py-[length:var(--space-4)]"
        role="log"
        aria-live="polite"
        aria-relevant="additions"
      >
        {messages.length === 0 && !sending ? (
          <p className="text-[length:var(--text-sm)] leading-[var(--lh-relaxed)] text-[var(--fg-3)]">
            {t("modifyExamples")}
          </p>
        ) : (
          <div className="pilot-thread">
            {messages.map((msg) => (
              <ChatMessageRow
                key={msg.id}
                message={msg}
                pilotName={pilotName}
                pilotAvatarUrl={pilotAvatarUrl}
              />
            ))}
            {sending ? (
              <ChatWorkingRow
                status={workingStatus}
                pilotName={pilotName}
                pilotAvatarUrl={pilotAvatarUrl}
                onStop={stopInflightRequest}
                stopLabel={t("stop")}
                stopAriaLabel={t("stopUpdatingAria")}
              />
            ) : null}
            <div ref={endRef} />
          </div>
        )}
        {error ? (
          <p className="mt-[length:var(--space-4)] text-[length:var(--text-sm)] text-[var(--danger)]">
            {error}
          </p>
        ) : null}
      </div>

      <footer className="live-view-chat-panel__footer shrink-0 border-t border-[var(--border-1)] bg-[var(--surface-1)] px-6 pt-4 pb-5">
        {onToggleSelectElement ? (
          <div className="live-view-chat-panel__footer-tools">
            <Button
              type="button"
              variant={selectingElement ? "secondary" : "outline"}
              size="sm"
              className="gap-[length:var(--space-1)]"
              onClick={onToggleSelectElement}
              aria-pressed={selectingElement}
            >
              <Crosshair className="size-3.5" strokeWidth={1.5} />
              {selectingElement ? t("clickElement") : t("selectElement")}
            </Button>
            {selectedElement ? (
              <span className="inline-flex max-w-full items-center gap-[length:var(--space-1)] truncate rounded-[length:var(--radius-pill)] bg-[var(--accent-soft)] px-[length:var(--space-2)] py-0.5 text-[length:var(--text-2xs)] text-[var(--accent)]">
                <span className="truncate">{describeSelectedElement(selectedElement)}</span>
                <button
                  type="button"
                  className="shrink-0 hover:text-[var(--accent-hover)]"
                  onClick={onClearSelectedElement}
                  aria-label={t("clearSelectedElement")}
                >
                  <X className="size-3" />
                </button>
              </span>
            ) : null}
          </div>
        ) : null}
        <div className="live-view-chat-panel__footer-compose">
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            rows={2}
            placeholder={
              sending
                ? t("updatingPlaceholder")
                : selectedElement
                  ? t("changeSelectedPlaceholder")
                  : t("changePlaceholder")
            }
            className="min-h-[2.5rem] flex-1 resize-none rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-0)] px-[length:var(--space-3)] py-[length:var(--space-2)] text-[length:var(--text-sm)] text-[var(--fg-1)]"
            onKeyDown={(e) => {
              if (e.key === "Escape" && sending) {
                e.preventDefault();
                stopInflightRequest();
                return;
              }
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void handleSend();
              }
            }}
          />
          {sending ? (
            <Button
              type="button"
              size="icon"
              variant="secondary"
              className="shrink-0"
              onClick={stopInflightRequest}
              aria-label={t("stopUpdatingAria")}
            >
              <Square className="size-3.5 fill-current" strokeWidth={0} />
            </Button>
          ) : (
            <Button
              type="button"
              size="icon"
              disabled={!draft.trim()}
              onClick={() => void handleSend()}
              aria-label={t("sendAria")}
            >
              <Send className="size-4" />
            </Button>
          )}
        </div>
        <p className="live-view-chat-panel__footer-hint">
          {sending ? (
            <span className="text-[var(--accent)]">
              {t("footerHintSending", { status: workingStatus })}{" "}
              <button
                type="button"
                className="underline decoration-dotted underline-offset-2 hover:text-[var(--fg-2)]"
                onClick={stopInflightRequest}
              >
                {t("stop")}
              </button>
            </span>
          ) : (
            t("footerHintIdle")
          )}
        </p>
      </footer>
    </aside>
  );

  if (!portalReady) {
    return null;
  }

  return createPortal(panel, document.body);
}
