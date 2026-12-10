"use client";

import { useEffect, useRef, type RefObject } from "react";

import { PilotMessageRow } from "@/components/operations/pilot-message";
import { PilotThinkingIndicator } from "@/components/operations/pilot-thinking-indicator";
import {
  isPilotThreadNearBottom,
  queryPilotRecordElement,
  scrollPilotWorkspaceToElement,
  shouldAutoScrollPilotThread,
} from "@/lib/operations/pilot-thread-scroll";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import type { PilotLookupCreateRequest } from "@/lib/operations/pilot-lookup-create";
import type {
  PilotEmailComposeMeta,
  PilotFollowupBatchMeta,
  PilotMessage,
  PilotRecordCard,
  PilotRecordPermissions,
} from "@/lib/operations/types";

type Props = {
  threadId?: string | null;
  scrollContainerRef?: RefObject<HTMLElement | null>;
  messages: PilotMessage[];
  isThinking?: boolean;
  thinkingSteps?: import("@/lib/ai/tool-registry/types").AgentStepEvent[];
  pilotName: string;
  pilotAvatarUrl?: string | null;
  currentUserId: string;
  participantFirstNames: Map<string, string>;
  participantAvatarUrls?: Map<string, string | null>;
  ownerUserId?: string;
  isSharedThread?: boolean;
  recordPermissions: PilotRecordPermissions;
  schemas: CustomObjectSchemaListItem[];
  workspaceDefaultCurrency?: string;
  onRecordUpdated?: (messageId: string, updated: PilotRecordCard) => void;
  onCreateConfirmed?: (messageId: string, updated: PilotRecordCard) => void;
  onRecordDeleted?: (messageId: string, recordId: string) => void;
  onOpenLinkedRecord?: (targetSchemaId: string, recordId: string) => void;
  onCreateLookupRecord?: (request: PilotLookupCreateRequest) => void;
  onCreateReviewDiscarded?: (messageId: string) => void;
  onCompanyCreateFlowContinue?: (
    messageId: string,
    input: { mode?: "standard" | "enriched"; siren?: string },
  ) => void;
  companyCreateFlowPendingMessageId?: string | null;
  onEmailComposeMetaChange?: (messageId: string, meta: PilotEmailComposeMeta) => void;
  onFollowupBatchMetaChange?: (messageId: string, meta: PilotFollowupBatchMeta) => void;
  onAskQuestionsChoice?: (
    messageId: string,
    label: string,
    detail?: { questionIndex: number; header: string },
  ) => void;
  onWriteEmail?: (input: {
    contactId: string;
    contactName: string;
    instructions?: string;
    sourceRecord?: PilotEmailComposeMeta["sourceRecord"];
  }) => void;
  onWriteEmailFromCase?: (input: {
    caseSchemaId: string;
    caseRecordId: string;
    caseName: string;
    sourceRecord: NonNullable<PilotEmailComposeMeta["sourceRecord"]>;
  }) => void;
  gmailConnected?: boolean;
  aiConfigured?: boolean;
  /** Viewer-side role: shows the Top up CTA on credits_exhausted messages. */
  viewerIsWorkspaceAdmin?: boolean;
  onRegenerateAiField?: (input: {
    schemaId: string;
    recordId: string;
    fieldApiName: string;
  }) => Promise<
    | { ok: true; record: PilotRecordCard }
    | { ok: false; error: string; record?: PilotRecordCard }
  >;
  hasRecordAiUpdated?: (recordId: string) => boolean;
  onMarkRecordAiUpdated?: (recordId: string) => void;
  onClearRecordAiUpdated?: (recordId: string) => void;
  viewportRecordId?: string | null;
  viewportRecordSchemaId?: string | null;
  viewportRecordNonce?: number;
  viewIdBySchemaId?: ReadonlyMap<string, string>;
};

export function PilotThread({
  threadId = null,
  scrollContainerRef,
  messages,
  isThinking = false,
  thinkingSteps = [],
  pilotName,
  pilotAvatarUrl,
  currentUserId,
  participantFirstNames,
  participantAvatarUrls,
  ownerUserId,
  isSharedThread = false,
  recordPermissions,
  schemas,
  workspaceDefaultCurrency,
  onRecordUpdated,
  onCreateConfirmed,
  onRecordDeleted,
  onOpenLinkedRecord,
  onCreateLookupRecord,
  onCreateReviewDiscarded,
  onCompanyCreateFlowContinue,
  companyCreateFlowPendingMessageId = null,
  onEmailComposeMetaChange,
  onFollowupBatchMetaChange,
  onAskQuestionsChoice,
  onWriteEmail,
  onWriteEmailFromCase,
  gmailConnected = false,
  aiConfigured = true,
  viewerIsWorkspaceAdmin = false,
  onRegenerateAiField,
  hasRecordAiUpdated,
  onMarkRecordAiUpdated,
  onClearRecordAiUpdated,
  viewportRecordId = null,
  viewportRecordSchemaId = null,
  viewportRecordNonce = 0,
  viewIdBySchemaId,
}: Props) {
  const endRef = useRef<HTMLDivElement>(null);
  const prevThreadIdRef = useRef<string | null>(null);
  const userNearBottomRef = useRef(true);
  const threadScrollRef = useRef<{ messageCount: number; lastMessageId: string | null }>({
    messageCount: 0,
    lastMessageId: null,
  });

  useEffect(() => {
    const container = scrollContainerRef?.current;
    if (!container) {
      return;
    }

    const syncNearBottom = () => {
      userNearBottomRef.current = isPilotThreadNearBottom(container);
    };

    syncNearBottom();
    container.addEventListener("scroll", syncNearBottom, { passive: true });
    return () => container.removeEventListener("scroll", syncNearBottom);
  }, [scrollContainerRef, threadId]);

  useEffect(() => {
    const messageCount = messages.length;
    const lastMessageId = messages[messageCount - 1]?.id ?? null;
    const threadChanged = Boolean(threadId && threadId !== prevThreadIdRef.current);
    if (threadChanged) {
      threadScrollRef.current = { messageCount: 0, lastMessageId: null };
      userNearBottomRef.current = true;
    }
    prevThreadIdRef.current = threadId;
    const prev = threadScrollRef.current;
    const isInitial = prev.lastMessageId === null && prev.messageCount === 0;
    const countGrew = messageCount > prev.messageCount;
    const tailChanged = lastMessageId !== prev.lastMessageId;

    threadScrollRef.current = { messageCount, lastMessageId };

    if (
      viewportRecordNonce > 0 &&
      viewportRecordId &&
      countGrew &&
      !threadChanged &&
      !isInitial
    ) {
      return;
    }

    const container = scrollContainerRef?.current;
    const userNearBottom = container
      ? isPilotThreadNearBottom(container)
      : userNearBottomRef.current;

    if (
      !shouldAutoScrollPilotThread({
        threadChanged,
        isInitial,
        countGrew,
        tailChanged,
        userNearBottom,
      })
    ) {
      return;
    }

    userNearBottomRef.current = true;
    endRef.current?.scrollIntoView({
      behavior: threadChanged ? "instant" : countGrew ? "smooth" : "auto",
      block: "end",
    });
  }, [messages, scrollContainerRef, threadId, viewportRecordId, viewportRecordNonce]);

  useEffect(() => {
    if (!isThinking) {
      return;
    }

    const container = scrollContainerRef?.current;
    const userNearBottom = container
      ? isPilotThreadNearBottom(container)
      : userNearBottomRef.current;
    if (!userNearBottom) {
      return;
    }

    userNearBottomRef.current = true;
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [isThinking, scrollContainerRef]);

  useEffect(() => {
    if (!viewportRecordNonce || !viewportRecordId) {
      return;
    }
    const container = scrollContainerRef?.current;
    if (!container) {
      return;
    }

    const frame = requestAnimationFrame(() => {
      const el = queryPilotRecordElement(
        container,
        viewportRecordId,
        viewportRecordSchemaId ?? undefined,
      );
      if (!el) {
        return;
      }
      scrollPilotWorkspaceToElement(el);
      userNearBottomRef.current = isPilotThreadNearBottom(container);
    });
    return () => cancelAnimationFrame(frame);
  }, [scrollContainerRef, viewportRecordId, viewportRecordSchemaId, viewportRecordNonce]);

  return (
    <div className="pilot-thread" role="log">
      {messages.map((message) => (
        <PilotMessageRow
          key={message.id}
          message={message}
          pilotName={pilotName}
          pilotAvatarUrl={pilotAvatarUrl}
          currentUserId={currentUserId}
          participantFirstNames={participantFirstNames}
          participantAvatarUrls={participantAvatarUrls}
          ownerUserId={ownerUserId}
          isSharedThread={isSharedThread}
          recordPermissions={recordPermissions}
          schemas={schemas}
          viewerIsWorkspaceAdmin={viewerIsWorkspaceAdmin}
          workspaceDefaultCurrency={workspaceDefaultCurrency}
          onRecordUpdated={onRecordUpdated}
          onCreateConfirmed={onCreateConfirmed}
          onRecordDeleted={onRecordDeleted}
          onOpenLinkedRecord={onOpenLinkedRecord}
          onCreateLookupRecord={onCreateLookupRecord}
          onCreateReviewDiscarded={onCreateReviewDiscarded}
          onCompanyCreateFlowContinue={onCompanyCreateFlowContinue}
          companyCreateFlowPendingMessageId={companyCreateFlowPendingMessageId}
          onEmailComposeMetaChange={onEmailComposeMetaChange}
          onFollowupBatchMetaChange={onFollowupBatchMetaChange}
          onAskQuestionsChoice={onAskQuestionsChoice}
          onWriteEmail={onWriteEmail}
          onWriteEmailFromCase={onWriteEmailFromCase}
          gmailConnected={gmailConnected}
          aiConfigured={aiConfigured}
          onRegenerateAiField={onRegenerateAiField}
          hasRecordAiUpdated={hasRecordAiUpdated}
          onMarkRecordAiUpdated={onMarkRecordAiUpdated}
          onClearRecordAiUpdated={onClearRecordAiUpdated}
          viewIdBySchemaId={viewIdBySchemaId}
        />
      ))}

      {isThinking ? (
        <PilotThinkingIndicator
          ariaLabel={`${pilotName} is responding`}
          steps={thinkingSteps}
        />
      ) : null}

      <div ref={endRef} />
    </div>
  );
}
