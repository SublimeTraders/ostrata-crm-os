"use client";

import { useLocale } from "next-intl";
import { MessageSquarePlus } from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";

import { continueCompanyCreateFlowAction } from "@/app/[locale]/dashboard/operations/company-create-flow-action";
import type { AppLocale } from "@/i18n/config";
import {
  createTelegramThreadAction,
  getTelegramChatBootstrapAction,
  saveTelegramThreadMessagesAction,
  sendTelegramChatMessageAction,
} from "@/app/[locale]/telegram/actions";
import { PilotComposer } from "@/components/operations/pilot-composer";
import { PilotThread } from "@/components/operations/pilot-thread";
import { Button } from "@/components/ui/button";
import { WorkspaceAvatar } from "@/components/workspace/workspace-branding";
import { patchRecordCreateReviewConfirmed } from "@/lib/operations/patch-thread-record";
import type {
  PilotMessage,
  PilotRecordCard,
  PilotRecordPermissions,
} from "@/lib/operations/types";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";

type ChatState = {
  currentUserId: string;
  workspaceName: string;
  workspaceAvatarUrl: string | null;
  pilotName: string;
  workspaceDefaultCurrency?: string;
  recordPermissions: PilotRecordPermissions;
  schemas: CustomObjectSchemaListItem[];
  threadId: string;
  threadTitle: string;
  messages: PilotMessage[];
};

export function TelegramChatView() {
  const router = useRouter();
  const locale = useLocale() as AppLocale;
  const [state, setState] = React.useState<ChatState | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [draft, setDraft] = React.useState("");
  const [isThinking, setIsThinking] = React.useState(false);
  const [companyCreateFlowPendingMessageId, setCompanyCreateFlowPendingMessageId] =
    React.useState<string | null>(null);

  React.useEffect(() => {
    async function load() {
      const result = await getTelegramChatBootstrapAction();
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setState({
        currentUserId: result.currentUserId,
        workspaceName: result.workspaceName,
        workspaceAvatarUrl: result.workspaceAvatarUrl,
        pilotName: result.pilotName,
        workspaceDefaultCurrency: result.workspaceDefaultCurrency,
        recordPermissions: result.recordPermissions,
        schemas: result.schemas,
        threadId: result.thread.id,
        threadTitle: result.thread.title,
        messages: result.thread.messages,
      });
    }
    void load();
  }, []);

  const persistMessages = React.useCallback(
    (threadId: string, messages: PilotMessage[]) => {
      void saveTelegramThreadMessagesAction({ threadId, messages });
    },
    [],
  );

  function patchMessage(
    messageId: string,
    patch: (message: PilotMessage) => PilotMessage,
  ) {
    setState((prev) => {
      if (!prev) return prev;
      const messages = prev.messages.map((message) =>
        message.id === messageId ? patch(message) : message,
      );
      persistMessages(prev.threadId, messages);
      return { ...prev, messages };
    });
  }

  function updateMessageRecord(messageId: string, updated: PilotRecordCard) {
    patchMessage(messageId, (message) => {
      if (message.meta?.type === "record_list") {
        return {
          ...message,
          meta: {
            ...message.meta,
            records: message.meta.records.map((record) =>
              record.id === updated.id ? { ...record, ...updated } : record,
            ),
          },
        };
      }
      if (message.meta?.type === "record_created") {
        return {
          ...message,
          meta: {
            ...message.meta,
            records: message.meta.records.map((record) =>
              record.id === updated.id ? { ...record, ...updated } : record,
            ),
          },
        };
      }
      return message;
    });
  }

  function handleCreateConfirmed(messageId: string, updated: PilotRecordCard) {
    setState((prev) => {
      if (!prev) return prev;
      const messages = patchRecordCreateReviewConfirmed(
        prev.messages,
        messageId,
        updated,
        locale,
      );
      persistMessages(prev.threadId, messages);
      return { ...prev, messages };
    });
  }

  const handleCompanyCreateFlowContinue = React.useCallback(
    async (
      messageId: string,
      input: { mode?: "standard" | "enriched"; siren?: string },
    ) => {
      if (!state) return;

      const message = state.messages.find((item) => item.id === messageId);
      if (message?.meta?.type !== "company_create_flow") return;

      setCompanyCreateFlowPendingMessageId(messageId);

      try {
        const result = await continueCompanyCreateFlowAction({
          threadId: state.threadId,
          messageId,
          requestId: message.meta.requestId,
          continue:
            input.mode != null
              ? { action: "select_mode", mode: input.mode }
              : { action: "select_registry", siren: input.siren ?? "" },
        });

        if (!result.ok) return;

        setState((prev) => {
          if (!prev) return prev;
          const messages = prev.messages.map((item) =>
            item.id === messageId ? result.message : item,
          );
          persistMessages(prev.threadId, messages);
          return { ...prev, messages };
        });
      } finally {
        setCompanyCreateFlowPendingMessageId(null);
      }
    },
    [persistMessages, state],
  );

  async function send() {
    if (!state || isThinking) return;
    const text = draft.trim();
    if (!text) return;

    const optimistic: PilotMessage = {
      id: `optimistic-${Date.now()}`,
      role: "user",
      content: text,
      createdAt: Date.now(),
      authorUserId: state.currentUserId,
    };

    setDraft("");
    setIsThinking(true);
    setState((prev) =>
      prev ? { ...prev, messages: [...prev.messages, optimistic] } : prev,
    );

    const result = await sendTelegramChatMessageAction({
      threadId: state.threadId,
      userText: text,
    });

    setIsThinking(false);
    setState((prev) => {
      if (!prev) return prev;
      const withoutOptimistic = prev.messages.filter(
        (message) => message.id !== optimistic.id,
      );
      if (!result.ok) {
        const failure: PilotMessage = {
          id: `error-${Date.now()}`,
          role: "assistant",
          content: `Something went wrong: ${result.error}`,
          createdAt: Date.now(),
        };
        return {
          ...prev,
          messages: [...withoutOptimistic, optimistic, failure],
        };
      }
      const title =
        withoutOptimistic.length === 0 ? text.slice(0, 60) : prev.threadTitle;
      return {
        ...prev,
        threadTitle: title,
        messages: [...withoutOptimistic, result.userMessage, result.assistantMessage],
      };
    });
  }

  async function startNewThread() {
    if (isThinking) return;
    const result = await createTelegramThreadAction();
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setState((prev) =>
      prev
        ? {
            ...prev,
            threadId: result.thread.id,
            threadTitle: result.thread.title,
            messages: result.thread.messages,
          }
        : prev,
    );
  }

  if (error) {
    return (
      <p className="pilot-related-panel-status pilot-related-panel-status--error">{error}</p>
    );
  }

  if (!state) {
    return <p className="telegram-mini-app-status">Loading…</p>;
  }

  return (
    <div className="telegram-chat">
      <header className="telegram-chat-header">
        <div className="telegram-chat-header-workspace" title={state.workspaceName}>
          <WorkspaceAvatar
            name={state.workspaceName}
            imageUrl={state.workspaceAvatarUrl}
            size="sm"
          />
          <div className="telegram-chat-header-text">
            <p className="telegram-chat-header-pilot">{state.pilotName}</p>
            <p className="telegram-chat-header-thread">{state.threadTitle}</p>
          </div>
        </div>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => void startNewThread()}
          aria-label="New thread"
        >
          <MessageSquarePlus className="size-4" strokeWidth={1.75} aria-hidden />
          New
        </Button>
      </header>

      <div className="telegram-chat-body">
        {state.messages.length === 0 && !isThinking ? (
          <p className="telegram-mini-app-status">
            Ask {state.pilotName} anything — search, create, or update records.
          </p>
        ) : (
          <PilotThread
            messages={state.messages}
            isThinking={isThinking}
            pilotName={state.pilotName}
            pilotAvatarUrl={state.workspaceAvatarUrl}
            currentUserId={state.currentUserId}
            participantFirstNames={new Map()}
            recordPermissions={state.recordPermissions}
            schemas={state.schemas}
            workspaceDefaultCurrency={state.workspaceDefaultCurrency}
            onRecordUpdated={updateMessageRecord}
            onCreateConfirmed={handleCreateConfirmed}
            onCompanyCreateFlowContinue={(messageId, input) =>
              void handleCompanyCreateFlowContinue(messageId, input)
            }
            companyCreateFlowPendingMessageId={companyCreateFlowPendingMessageId}
            onOpenLinkedRecord={(_schemaId, recordId) =>
              router.push(`/telegram/record/${recordId}`)
            }
          />
        )}
      </div>

      <footer className="telegram-chat-footer">
        <PilotComposer
          value={draft}
          onChange={setDraft}
          onSend={() => void send()}
          isLoading={isThinking}
          objectSchemas={state.schemas}
          placeholder={`Message ${state.pilotName}…`}
        />
      </footer>
    </div>
  );
}
