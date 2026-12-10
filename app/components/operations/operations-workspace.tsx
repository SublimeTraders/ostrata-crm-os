"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  getPilotAccessContextAction,
  getPilotRecordListMetaAction,
  resolveLineItemUnitPriceFromProductAction,
  startPilotLookupCreateAction,
  updatePilotRecordAction,
} from "@/app/[locale]/dashboard/operations/actions";
import {
  CollapsibleSidebarShell,
  SidebarExpandButton,
} from "@/components/layout/collapsible-sidebar";
import { WorkspaceAvatar } from "@/components/workspace/workspace-branding";
import { PilotComposer } from "@/components/operations/pilot-composer";
import { PilotEmptyState } from "@/components/operations/pilot-empty-state";
import { PilotThreadHeaderTitle } from "@/components/operations/pilot-thread-header-title";
import { PilotThreadShareMenu } from "@/components/operations/pilot-thread-share-menu";
import { PilotThreadSidebar } from "@/components/operations/pilot-thread-sidebar";
import { PilotThread } from "@/components/operations/pilot-thread";
import { OperationsStandardViewShortcuts, type OpenOpsViewRecord } from "@/components/standard-views/operations-standard-view-shortcuts";
import { listOperationsStandardViewShortcutsAction } from "@/app/[locale]/dashboard/views/standard-actions";
import { runPilotTurnViaApi, fetchPilotThread, refreshAiFieldsViaApi } from "@/lib/operations/pilot-api-client";
import {
  getEmailComposeGmailStatusAction,
  resolveContactIdFromCase,
  startEmailComposeAction,
} from "@/app/[locale]/dashboard/operations/email-compose-actions";
import { continueCompanyCreateFlowAction } from "@/app/[locale]/dashboard/operations/company-create-flow-action";
import { confirmAiCreditTopupAction } from "@/app/[locale]/dashboard/(configure)/ai-and-agents/topup-actions";
import { pilotCreditsToppedUp } from "@/lib/ai/pilot-ui-messages";
import type { AppLocale } from "@/i18n/config";
import { formatObjectSingular } from "@/lib/operations/format-object-label";
import { cn } from "@/lib/utils";
import { getPilotRecordOperationsBasePath } from "@/lib/operations/pilot-record-url";
import { queryPilotRecordElement } from "@/lib/operations/pilot-thread-scroll";
import {
  applyLookupPatchToRecordCard,
  buildLookupFieldValuePatch,
  type PilotLookupCreateRequest,
} from "@/lib/operations/pilot-lookup-create";
import {
  patchRecordByIdInThreadMessages,
  patchRecordCreateReviewConfirmed,
  patchRecordCreateReviewDiscarded,
  patchRecordInThreadMessages,
  removeRecordFromThreadMessages,
} from "@/lib/operations/patch-thread-record";
import { serializeRecordForMeta } from "@/lib/operations/record-display";
import { isLineItemSchemaName } from "@/lib/operations/quote-item-from-product";
import type {
  PilotChatThread,
  PilotEmailComposeMeta,
  PilotFollowupBatchMeta,
  PilotMessage,
  PilotRecordCard,
  PilotRecordPermissions,
} from "@/lib/operations/types";
import {
  buildThreadParticipantAvatarUrls,
  buildThreadParticipantFirstNames,
  createUserPilotMessage,
  isSharedPilotThread,
  prepareThreadMessagesForDisplay,
} from "@/lib/operations/pilot-message-author";
import { usePilotInflight } from "@/lib/operations/use-pilot-inflight";
import {
  collectAiFieldsRefreshedMessageIds,
  findNewSuccessfulAiFieldsRefreshed,
  usePilotRecordAiAttention,
} from "@/lib/operations/pilot-record-ai-attention";
import { usePilotThreadAttention } from "@/lib/operations/pilot-thread-attention";
import { usePilotThreads } from "@/lib/operations/use-pilot-threads";
import {
  catchPilotTransportError,
  isPilotApiTransportError,
  logUnlessPilotTransportError,
} from "@/lib/operations/server-action-errors";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";

type Props = {
  organizationId: string;
  currentUserId: string;
  currentUserFirstName: string;
  currentUserAvatarUrl?: string | null;
  workspaceName: string;
  pilotName: string;
  workspaceAvatarUrl?: string | null;
  workspaceDefaultCurrency?: string;
  recordPermissions: PilotRecordPermissions;
  initialSchemas?: CustomObjectSchemaListItem[];
  initialSchemasError?: string | null;
  aiConfigured?: boolean;
  /** Viewer-side role for the credits_exhausted Top up CTA (never persisted). */
  viewerIsWorkspaceAdmin?: boolean;
};

function nextMessageId() {
  return `msg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function OperationsWorkspace({
  organizationId,
  currentUserId,
  currentUserFirstName,
  currentUserAvatarUrl,
  workspaceName,
  pilotName,
  workspaceAvatarUrl,
  workspaceDefaultCurrency,
  recordPermissions,
  initialSchemas = [],
  initialSchemasError = null,
  aiConfigured = true,
  viewerIsWorkspaceAdmin = false,
}: Props) {
  const t = useTranslations("operations");
  const locale = useLocale() as AppLocale;
  const {
    listMode,
    setListMode,
    threads,
    summaries,
    activeThread,
    activeThreadId,
    loading: threadsLoading,
    hasHydrated,
    selectThread,
    prefetchThread,
    createThread,
    deleteThread,
    updateThreadMessages,
    setThreadCreateDraft,
    renameThread,
    togglePin,
    getThread,
    setActiveThreadFromServer,
    cacheThreadFromServer,
    unopenedSharedCount,
    isThreadHydrated,
  } = usePilotThreads(organizationId);

  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const pendingRecordDeepLinkRef = useRef<{ schemaId: string; recordId: string } | null>(null);
  const consumedRecordDeepLinkRef = useRef<string | null>(null);
  const handledTopupSessionRef = useRef<string | null>(null);
  const [viewIdBySchemaId, setViewIdBySchemaId] = useState<ReadonlyMap<string, string>>(
    () => new Map(),
  );

  useEffect(() => {
    let cancelled = false;
    void catchPilotTransportError(
      listOperationsStandardViewShortcutsAction(),
      "[ops-workspace] standard-view shortcuts",
    ).then((result) => {
      if (cancelled || !result?.ok) {
        return;
      }
      setViewIdBySchemaId(
        new Map(result.shortcuts.map((shortcut) => [shortcut.schemaId, shortcut.viewId])),
      );
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const activeThreadRef = useRef(activeThread);
  const activeThreadIdRef = useRef(activeThreadId);
  const aiRefreshInFlightRef = useRef(new Set<string>());

  useEffect(() => {
    activeThreadRef.current = activeThread;
  }, [activeThread]);

  useEffect(() => {
    activeThreadIdRef.current = activeThreadId;
  }, [activeThreadId]);

  const pendingLookupFillRef = useRef<{
    pending: {
      parentSchemaId: string;
      parentRecordId: string;
      parentFieldApiName: string;
      targetSchemaId: string;
    };
    applyToParentValues?: (patch: Record<string, string>) => void;
  } | null>(null);

  const {
    isThinkingOnThread,
    beginThread,
    endThread,
    cancelThread,
    isCancelled,
  } = usePilotInflight();

  const [thinkingSteps, setThinkingSteps] = useState<
    import("@/lib/ai/tool-registry/types").AgentStepEvent[]
  >([]);

  const {
    markUnreadCompletion,
    clearUnreadCompletion,
    hasUnreadCompletion,
  } = usePilotThreadAttention();

  const {
    markRecordAiUpdated,
    clearRecordAiUpdated,
    hasRecordAiUpdated,
  } = usePilotRecordAiAttention();

  const processedAiRefreshByThreadRef = useRef(new Map<string, Set<string>>());

  const maybeMarkUnreadCompletion = useCallback(
    (threadId: string, hadSuccessfulReply: boolean) => {
      if (
        hadSuccessfulReply &&
        threadId !== activeThreadIdRef.current &&
        !isCancelled(threadId)
      ) {
        markUnreadCompletion(threadId);
      }
    },
    [isCancelled, markUnreadCompletion],
  );

  const [schemas, setSchemas] = useState<CustomObjectSchemaListItem[]>(initialSchemas);
  const [schemasError, setSchemasError] = useState<string | null>(initialSchemasError);
  const [schemasLoading, setSchemasLoading] = useState(initialSchemas.length === 0);
  const [gmailConnected, setGmailConnected] = useState(false);
  if (initialSchemas.length > 0 && schemasLoading) {
    setSchemasLoading(false);
  }
  const [activeRecordPermissions, setActiveRecordPermissions] =
    useState<PilotRecordPermissions>(recordPermissions);
  const [draft, setDraft] = useState("");
  const [slashMenuOpen, setSlashMenuOpen] = useState(false);
  const threadBodyRef = useRef<HTMLDivElement>(null);
  const openOpsViewRecordRef = useRef<OpenOpsViewRecord | null>(null);
  const [viewportRecord, setViewportRecord] = useState<{
    schemaId: string;
    recordId: string;
    nonce: number;
  } | null>(null);
  const [companyCreateFlowPendingMessageId, setCompanyCreateFlowPendingMessageId] = useState<
    string | null
  >(null);

  const participantFirstNames = useMemo(() => {
    if (!activeThread) {
      return new Map<string, string>([[currentUserId, currentUserFirstName]]);
    }
    return buildThreadParticipantFirstNames(
      activeThread,
      currentUserId,
      currentUserFirstName,
    );
  }, [activeThread, currentUserFirstName, currentUserId]);

  const participantAvatarUrls = useMemo(() => {
    if (!activeThread) {
      return new Map<string, string | null>([[currentUserId, currentUserAvatarUrl ?? null]]);
    }
    return buildThreadParticipantAvatarUrls(
      activeThread,
      currentUserId,
      currentUserAvatarUrl,
    );
  }, [activeThread, currentUserAvatarUrl, currentUserId]);

  const isSharedThread = activeThread ? isSharedPilotThread(activeThread) : false;

  const messages = useMemo(() => {
    if (!activeThread) {
      return [];
    }
    return prepareThreadMessagesForDisplay(
      activeThread,
      currentUserId,
      currentUserFirstName,
    );
  }, [activeThread, currentUserFirstName, currentUserId]);

  useEffect(() => {
    if (!activeThreadId || !activeThread) {
      return;
    }

    let processed = processedAiRefreshByThreadRef.current.get(activeThreadId);
    if (!processed) {
      processed = collectAiFieldsRefreshedMessageIds(activeThread.messages);
      processedAiRefreshByThreadRef.current.set(activeThreadId, processed);
      return;
    }

    const updates = findNewSuccessfulAiFieldsRefreshed(activeThread.messages, processed);
    for (const update of updates) {
      processed.add(update.messageId);
      markRecordAiUpdated(activeThreadId, update.recordId);
    }
  }, [activeThread, activeThreadId, markRecordAiUpdated]);

  const hasMessages = messages.length > 0;
  const isThinking = isThinkingOnThread(activeThreadId);
  const threadHydrated = activeThreadId ? isThreadHydrated(activeThreadId) : false;

  useEffect(() => {
    if (!slashMenuOpen) {
      return;
    }

    const body = threadBodyRef.current;
    if (!body) {
      return;
    }

    body.scrollTo({ top: body.scrollHeight, behavior: "smooth" });
  }, [slashMenuOpen]);

  useEffect(() => {
    if (initialSchemas.length > 0) {
      return;
    }

    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) setSchemasLoading(true);
    });

    void getPilotAccessContextAction()
      .then((result) => {
        if (cancelled) return;
        if (result.ok) {
          setSchemas(result.schemas);
          setActiveRecordPermissions(result.recordPermissions);
          setSchemasError(null);
        } else {
          setSchemasError(result.error);
        }
      })
      .catch((error) => {
        logUnlessPilotTransportError("[operations-workspace] load schemas", error);
      })
      .finally(() => {
        if (!cancelled) {
          setSchemasLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [organizationId, initialSchemas.length]);

  useEffect(() => {
    let cancelled = false;
    void catchPilotTransportError(
      getEmailComposeGmailStatusAction().then((status) => {
        if (!cancelled) {
          setGmailConnected(status.gmailConnected);
        }
      }),
      "[operations-workspace] gmail status",
    );
    return () => {
      cancelled = true;
    };
  }, [organizationId]);

  const switchThread = useCallback(
    (threadId: string) => {
      clearUnreadCompletion(threadId);
      selectThread(threadId);
      setDraft("");
    },
    [clearUnreadCompletion, selectThread],
  );

  const startNewThread = useCallback(() => {
    if (listMode !== "personal") {
      return;
    }
    void createThread();
    setDraft("");
  }, [createThread, listMode]);

  const handleDeleteThread = useCallback(
    (threadId: string) => {
      cancelThread(threadId);
      deleteThread(threadId);
    },
    [cancelThread, deleteThread],
  );

  const stopActiveRequest = useCallback(() => {
    if (activeThreadId) {
      cancelThread(activeThreadId);
    }
  }, [activeThreadId, cancelThread]);

  const handleRecordUpdated = useCallback(
    (messageId: string, updated: PilotRecordCard) => {
      if (!activeThreadId) {
        return;
      }

      updateThreadMessages(activeThreadId, (messages) =>
        patchRecordInThreadMessages(messages, messageId, updated),
      );
    },
    [activeThreadId, updateThreadMessages],
  );

  const handleRegenerateAiField = useCallback(
    async (input: {
      schemaId: string;
      recordId: string;
      fieldApiName: string;
    }) => {
      if (!aiConfigured) {
        return { ok: false as const, error: "AI is not configured." };
      }

      const threadId = activeThreadIdRef.current ?? undefined;
      const inFlightKey = `${input.schemaId}:${input.recordId}:${input.fieldApiName}`;
      if (aiRefreshInFlightRef.current.has(inFlightKey)) {
        return { ok: false as const, error: "Regeneration already in progress." };
      }

      aiRefreshInFlightRef.current.add(inFlightKey);
      if (threadId) {
        beginThread(threadId);
      }

      try {
        const result = await refreshAiFieldsViaApi({
          schemaId: input.schemaId,
          recordId: input.recordId,
          threadId,
          fieldApiNames: [input.fieldApiName],
          includeActorGmail: true,
        });

        if (threadId && result.ok && result.record) {
          updateThreadMessages(threadId, (messages) =>
            patchRecordByIdInThreadMessages(messages, input.recordId, (record) => ({
              ...record,
              ...result.record,
            })),
          );

          const threadFetch = await fetchPilotThread(threadId);
          if (threadFetch.ok) {
            cacheThreadFromServer(threadFetch.thread);
          }

          maybeMarkUnreadCompletion(threadId, true);
        }

        return result;
      } catch (error) {
        console.error("[ai-fields] regenerate failed", error);
        return {
          ok: false as const,
          error: error instanceof Error ? error.message : "AI field refresh failed.",
        };
      } finally {
        aiRefreshInFlightRef.current.delete(inFlightKey);
        if (threadId) {
          endThread(threadId);
        }
      }
    },
    [
      aiConfigured,
      beginThread,
      cacheThreadFromServer,
      endThread,
      maybeMarkUnreadCompletion,
      updateThreadMessages,
    ],
  );

  const fulfillPendingLookupFill = useCallback(
    async (created: PilotRecordCard, createdSchemaId: string) => {
      const entry = pendingLookupFillRef.current;
      if (!entry || createdSchemaId !== entry.pending.targetSchemaId) {
        return;
      }

      const { pending, applyToParentValues } = entry;
      pendingLookupFillRef.current = null;

      let patch = buildLookupFieldValuePatch(
        pending.parentFieldApiName,
        created.id,
        created.name,
        pending.targetSchemaId,
      );

      const parentSchema = schemas.find((item) => item.id === pending.parentSchemaId);
      if (
        parentSchema &&
        isLineItemSchemaName(parentSchema.name) &&
        pending.parentFieldApiName === "product"
      ) {
        const priceResult = await resolveLineItemUnitPriceFromProductAction({
          lineItemSchemaId: pending.parentSchemaId,
          productRecordId: created.id,
          values: patch,
          overwrite: true,
        });
        if (priceResult.ok) {
          patch = { ...patch, ...priceResult.values };
        }
      }

      applyToParentValues?.(patch);

      if (!activeThreadId) {
        return;
      }

      const updateResult = await updatePilotRecordAction({
        schemaId: pending.parentSchemaId,
        recordId: pending.parentRecordId,
        values: patch,
      });

      if (!updateResult.ok) {
        return;
      }

      const parentCard = parentSchema
        ? serializeRecordForMeta(
            parentSchema,
            updateResult.record,
            workspaceDefaultCurrency,
          )
        : applyLookupPatchToRecordCard(
            {
              id: pending.parentRecordId,
              name: "",
              customData: {},
              updatedAt: null,
            },
            patch,
          );

      updateThreadMessages(activeThreadId, (messages) =>
        patchRecordByIdInThreadMessages(messages, pending.parentRecordId, (record) => ({
          ...applyLookupPatchToRecordCard(record, patch),
          name: parentCard.name || record.name,
          updatedAt: parentCard.updatedAt ?? record.updatedAt,
          metaLine: parentCard.metaLine ?? record.metaLine,
          badge: parentCard.badge ?? record.badge,
        })),
      );
    },
    [activeThreadId, schemas, updateThreadMessages, workspaceDefaultCurrency],
  );

  const handleCreateReviewDiscarded = useCallback(
    (messageId: string) => {
      if (!activeThreadId) {
        return;
      }

      pendingLookupFillRef.current = null;
      updateThreadMessages(activeThreadId, (messages) =>
        patchRecordCreateReviewDiscarded(messages, messageId),
      );
    },
    [activeThreadId, updateThreadMessages],
  );

  const handleCreateConfirmed = useCallback(
    (messageId: string, updated: PilotRecordCard) => {
      if (!activeThreadId) {
        return;
      }

      updateThreadMessages(activeThreadId, (messages) =>
        patchRecordCreateReviewConfirmed(messages, messageId, updated, locale),
      );

      const thread =
        activeThreadRef.current?.id === activeThreadId
          ? activeThreadRef.current
          : null;
      const message = thread?.messages.find((item) => item.id === messageId);
      if (message?.meta?.type === "record_created") {
        void fulfillPendingLookupFill(updated, message.meta.schemaId);
      }
    },
    [activeThreadId, fulfillPendingLookupFill, locale, updateThreadMessages],
  );

  const handleCompanyCreateFlowContinue = useCallback(
    async (
      messageId: string,
      input: { mode?: "standard" | "enriched"; siren?: string },
    ) => {
      if (!activeThreadId || !activeThread) return;

      const message = activeThread.messages.find((item) => item.id === messageId);
      if (message?.meta?.type !== "company_create_flow") return;

      setCompanyCreateFlowPendingMessageId(messageId);

      try {
        const result = await continueCompanyCreateFlowAction({
          threadId: activeThreadId,
          messageId,
          requestId: message.meta.requestId,
          continue:
            input.mode != null
              ? { action: "select_mode", mode: input.mode }
              : { action: "select_registry", siren: input.siren ?? "" },
        });

        if (!result.ok) {
          return;
        }

        updateThreadMessages(activeThreadId, (messages) =>
          messages.map((item) => (item.id === messageId ? result.message : item)),
        );
        if (result.createDraft !== undefined) {
          setThreadCreateDraft(activeThreadId, result.createDraft);
        }
      } catch (error) {
        if (!isPilotApiTransportError(error)) {
          console.error("[operations-workspace] company create flow", error);
        }
      } finally {
        setCompanyCreateFlowPendingMessageId(null);
      }
    },
    [
      activeThread,
      activeThreadId,
      setThreadCreateDraft,
      updateThreadMessages,
    ],
  );

  const handleCreateLookupRecord = useCallback(
    async (request: PilotLookupCreateRequest) => {
      if (!activeThread || isThinkingOnThread(activeThread.id)) {
        return;
      }

      const threadId = activeThread.id;

      pendingLookupFillRef.current = {
        pending: {
          parentSchemaId: request.parentSchemaId,
          parentRecordId: request.parentRecordId,
          parentFieldApiName: request.parentFieldApiName,
          targetSchemaId: request.targetSchemaId,
        },
        applyToParentValues: request.applyToParentValues,
      };

      beginThread(threadId);

      try {
        const turn = await startPilotLookupCreateAction({
          targetSchemaId: request.targetSchemaId,
        });

        if (isCancelled(threadId)) {
          pendingLookupFillRef.current = null;
          return;
        }

        if (!turn.ok) {
          pendingLookupFillRef.current = null;
          const assistantMessage: PilotMessage = {
            id: nextMessageId(),
            role: "assistant",
            content: turn.error,
            createdAt: Date.now(),
            meta: { type: "error" },
          };
          updateThreadMessages(threadId, (messages) => [...messages, assistantMessage]);
          maybeMarkUnreadCompletion(threadId, true);
          return;
        }

        const assistantMessage: PilotMessage = {
          id: nextMessageId(),
          role: "assistant",
          content: turn.result.content,
          createdAt: Date.now(),
          toolCalls: turn.result.toolCalls,
          meta: turn.result.meta ?? undefined,
        };

        updateThreadMessages(threadId, (messages) => [...messages, assistantMessage]);
        if (turn.result.createDraft !== undefined) {
          setThreadCreateDraft(threadId, turn.result.createDraft);
        }
        maybeMarkUnreadCompletion(threadId, true);
      } catch (err) {
        if (isCancelled(threadId) || isPilotApiTransportError(err)) {
          pendingLookupFillRef.current = null;
          return;
        }

        pendingLookupFillRef.current = null;
        const assistantMessage: PilotMessage = {
          id: nextMessageId(),
          role: "assistant",
          content: t("pilotUnexpectedError"),
          createdAt: Date.now(),
          meta: { type: "error" },
        };
        updateThreadMessages(threadId, (messages) => [...messages, assistantMessage]);
        maybeMarkUnreadCompletion(threadId, true);
      } finally {
        endThread(threadId);
      }
    },
    [
      activeThread,
      beginThread,
      endThread,
      isCancelled,
      isThinkingOnThread,
      maybeMarkUnreadCompletion,
      setThreadCreateDraft,
      t,
      updateThreadMessages,
    ],
  );

  const handleRecordDeleted = useCallback(
    (messageId: string, recordId: string) => {
      if (!activeThreadId) {
        return;
      }

      updateThreadMessages(activeThreadId, (messages) =>
        removeRecordFromThreadMessages(messages, messageId, recordId),
      );
    },
    [activeThreadId, updateThreadMessages],
  );

  const handleEmailComposeMetaChange = useCallback(
    (messageId: string, meta: PilotEmailComposeMeta) => {
      if (!activeThreadId) {
        return;
      }

      updateThreadMessages(activeThreadId, (messages) =>
        messages.map((message) =>
          message.id === messageId ? { ...message, meta } : message,
        ),
      );
    },
    [activeThreadId, updateThreadMessages],
  );

  const handleFollowupBatchMetaChange = useCallback(
    (messageId: string, meta: PilotFollowupBatchMeta) => {
      if (!activeThreadId) {
        return;
      }

      updateThreadMessages(activeThreadId, (messages) =>
        messages.map((message) =>
          message.id === messageId ? { ...message, meta } : message,
        ),
      );
    },
    [activeThreadId, updateThreadMessages],
  );

  const handleWriteEmail = useCallback(
    async (input: {
      contactId: string;
      contactName: string;
      instructions?: string;
      sourceRecord?: PilotEmailComposeMeta["sourceRecord"];
    }) => {
      if (!activeThread || isThinkingOnThread(activeThread.id)) {
        return;
      }

      const threadId = activeThread.id;

      const compose = await startEmailComposeAction({
        contactId: input.contactId,
        sourceRecord: input.sourceRecord,
        generateDraft: false,
      });

      if (!compose.ok) {
        updateThreadMessages(threadId, (messages) => [
          ...messages,
          {
            id: nextMessageId(),
            role: "assistant",
            content: compose.error,
            createdAt: Date.now(),
            meta: { type: "error" },
          },
        ]);
        return;
      }

      updateThreadMessages(threadId, (messages) => [
        ...messages,
        {
          id: nextMessageId(),
          role: "assistant",
          content: compose.intro,
          createdAt: Date.now(),
          meta: compose.meta,
        },
      ]);
    },
    [activeThread, isThinkingOnThread, updateThreadMessages],
  );

  const handleWriteEmailFromCase = useCallback(
    async (input: {
      caseSchemaId: string;
      caseRecordId: string;
      caseName: string;
      sourceRecord: NonNullable<PilotEmailComposeMeta["sourceRecord"]>;
    }) => {
      const resolved = await resolveContactIdFromCase({
        caseSchemaId: input.caseSchemaId,
        caseRecordId: input.caseRecordId,
      });
      if (!resolved.ok) {
        if (!activeThread) return;
        updateThreadMessages(activeThread.id, (messages) => [
          ...messages,
          {
            id: nextMessageId(),
            role: "assistant",
            content: resolved.error,
            createdAt: Date.now(),
            meta: { type: "error" },
          },
        ]);
        return;
      }

      await handleWriteEmail({
        contactId: resolved.contactId,
        contactName: input.caseName,
        instructions: undefined,
        sourceRecord: input.sourceRecord,
      });
    },
    [activeThread, handleWriteEmail, updateThreadMessages],
  );

  const handleOpenLinkedRecord = useCallback(
    async (targetSchemaId: string, recordId: string) => {
      const openedInView = await openOpsViewRecordRef.current?.(
        targetSchemaId,
        recordId,
      );
      if (openedInView) {
        return;
      }

      const existing = threadBodyRef.current
        ? queryPilotRecordElement(threadBodyRef.current, recordId, targetSchemaId)
        : null;
      if (existing) {
        setViewportRecord((prev) => ({
          schemaId: targetSchemaId,
          recordId,
          nonce: (prev?.nonce ?? 0) + 1,
        }));
        return;
      }

      if (!activeThread) {
        return;
      }

      const result = await getPilotRecordListMetaAction({
        schemaId: targetSchemaId,
        recordId,
      });

      if (!result.ok) {
        const assistantMessage: PilotMessage = {
          id: nextMessageId(),
          role: "assistant",
          content: result.error,
          createdAt: Date.now(),
        };

        updateThreadMessages(activeThread.id, (messages) => [
          ...messages,
          assistantMessage,
        ]);
        return;
      }

      const recordName = result.meta.records[0]?.name ?? "Record";
      const assistantMessage: PilotMessage = {
        id: nextMessageId(),
        role: "assistant",
        content: `Opened **${recordName}** — expand related records and fields below.`,
        createdAt: Date.now(),
        meta: { ...result.meta, focusRecordId: recordId },
      };

      updateThreadMessages(activeThread.id, (messages) => [...messages, assistantMessage]);
      setViewportRecord((prev) => ({
        schemaId: targetSchemaId,
        recordId,
        nonce: (prev?.nonce ?? 0) + 1,
      }));
    },
    [activeThread, updateThreadMessages],
  );

  useEffect(() => {
    const schemaId = searchParams.get("schemaId")?.trim();
    const recordId = searchParams.get("recordId")?.trim();
    if (!schemaId || !recordId) {
      consumedRecordDeepLinkRef.current = null;
      return;
    }

    const deepLinkKey = `${schemaId}:${recordId}`;
    if (consumedRecordDeepLinkRef.current === deepLinkKey) {
      return;
    }
    consumedRecordDeepLinkRef.current = deepLinkKey;

    const pending = { schemaId, recordId };
    router.replace(getPilotRecordOperationsBasePath(locale), { scroll: false });

    if (hasHydrated && activeThread) {
      void handleOpenLinkedRecord(pending.schemaId, pending.recordId);
      return;
    }

    pendingRecordDeepLinkRef.current = pending;
  }, [activeThread, handleOpenLinkedRecord, hasHydrated, locale, router, searchParams]);

  useEffect(() => {
    const pending = pendingRecordDeepLinkRef.current;
    if (!pending || !hasHydrated || !activeThread) {
      return;
    }

    pendingRecordDeepLinkRef.current = null;
    void handleOpenLinkedRecord(pending.schemaId, pending.recordId);
  }, [activeThread, handleOpenLinkedRecord, hasHydrated]);

  useEffect(() => {
    if (!viewerIsWorkspaceAdmin) return;
    if (searchParams.get("topup") !== "success") return;
    const sessionId = searchParams.get("session_id")?.trim() ?? "";
    if (!sessionId.startsWith("cs_")) return;
    if (!hasHydrated || !activeThread || !isThreadHydrated(activeThread.id)) return;
    if (handledTopupSessionRef.current === sessionId) return;
    handledTopupSessionRef.current = sessionId;

    const threadId = activeThread.id;
    void (async () => {
      const result = await confirmAiCreditTopupAction(sessionId);
      if (!result.ok) {
        handledTopupSessionRef.current = null;
        return;
      }

      const messageId = `topup-${sessionId}`;
      updateThreadMessages(threadId, (messages) => {
        if (messages.some((message) => message.id === messageId)) return messages;
        return [
          ...messages,
          {
            id: messageId,
            role: "assistant",
            content: pilotCreditsToppedUp(locale),
            createdAt: Date.now(),
            meta: { type: "credits_topped_up" },
          },
        ];
      });

      const next = new URLSearchParams(searchParams.toString());
      next.delete("topup");
      next.delete("session_id");
      const query = next.toString();
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    })();
  }, [
    activeThread,
    hasHydrated,
    isThreadHydrated,
    locale,
    pathname,
    router,
    searchParams,
    updateThreadMessages,
    viewerIsWorkspaceAdmin,
  ]);

  const send = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || !activeThread) return;
      if (!isThreadHydrated(activeThread.id)) return;
      if (isThinkingOnThread(activeThread.id)) return;

      const threadId = activeThread.id;
      const threadSnapshot = getThread(threadId) ?? activeThread;

      const userMessage = createUserPilotMessage(trimmed, {
        userId: currentUserId,
        firstName: currentUserFirstName,
      });

      setDraft("");
      beginThread(threadId);
      setThinkingSteps([]);

      updateThreadMessages(threadId, (messages) => [...messages, userMessage], {
        titleFromText: trimmed,
      });

      try {
        let assistantMessage: PilotMessage;

        if (schemasError) {
          assistantMessage = {
            id: nextMessageId(),
            role: "assistant",
            content: `Couldn't load your workspace schema: ${schemasError}`,
            createdAt: Date.now(),
            meta: { type: "error" },
          };
        } else {
          const activeSchemas = schemas;

          if (activeSchemas.length === 0) {
            assistantMessage = {
              id: nextMessageId(),
              role: "assistant",
              content: schemasLoading
                ? t("schemasLoading")
                : t("noObjects"),
              createdAt: Date.now(),
              meta: { type: "error" },
            };
          } else {
            const threadForPilot: Pick<
              PilotChatThread,
              "messages" | "createDraft"
            > = {
              messages: [...threadSnapshot.messages, userMessage],
              createDraft: threadSnapshot.createDraft ?? null,
            };

            const reply = await runPilotTurnViaApi({
              userText: trimmed,
              thread: threadForPilot,
              threadId,
              onStep: (step) => {
                if (step.type === "text_delta") {
                  setThinkingSteps((prev) => {
                    const last = prev[prev.length - 1];
                    if (last?.type === "text_delta") {
                      return [
                        ...prev.slice(0, -1),
                        { type: "text_delta", text: last.text + step.text },
                      ];
                    }
                    return [...prev, step];
                  });
                  return;
                }
                setThinkingSteps((prev) => [...prev, step]);
              },
            });

            if (isCancelled(threadId)) {
              return;
            }

            assistantMessage = {
              id: nextMessageId(),
              role: "assistant",
              content: reply.content,
              createdAt: Date.now(),
              toolCalls: reply.toolCalls,
              meta: reply.meta ?? undefined,
            };

            updateThreadMessages(threadId, (messages) => [...messages, assistantMessage]);
            if (reply.createDraft !== undefined) {
              setThreadCreateDraft(threadId, reply.createDraft);
            }
            maybeMarkUnreadCompletion(threadId, true);
            return;
          }
        }

        if (isCancelled(threadId)) {
          return;
        }

        updateThreadMessages(threadId, (messages) => [...messages, assistantMessage]);
        maybeMarkUnreadCompletion(threadId, true);
      } catch (err) {
        if (isCancelled(threadId) || isPilotApiTransportError(err)) {
          return;
        }

        console.error("[operations-workspace] pilot send failed", err);
        const errorMessage: PilotMessage = {
          id: nextMessageId(),
          role: "assistant",
          content: t("pilotUnexpectedError"),
          createdAt: Date.now(),
          meta: { type: "error" },
        };
        updateThreadMessages(threadId, (messages) => [...messages, errorMessage]);
        maybeMarkUnreadCompletion(threadId, true);
      } finally {
        endThread(threadId);
        setThinkingSteps([]);
      }
    },
    [
      activeThread,
      beginThread,
      currentUserFirstName,
      currentUserId,
      endThread,
      getThread,
      isCancelled,
      isThreadHydrated,
      isThinkingOnThread,
      maybeMarkUnreadCompletion,
      schemas,
      schemasError,
      schemasLoading,
      setThreadCreateDraft,
      updateThreadMessages,
      t,
    ],
  );

  return (
    <CollapsibleSidebarShell
      storageKey="ostrata-sidebar-operations"
      sidebarLabel={t("chatThreads")}
      layoutClassName="operations-layout"
      sidebarClassName="operations-sidebar"
      mainClassName="operations-main"
      expandInMainHeader
      sidebar={
        <PilotThreadSidebar
          threads={threads}
          summaries={summaries}
          listMode={listMode}
          listLoading={threadsLoading}
          activeThreadId={activeThreadId}
          workspaceName={workspaceName}
          workspaceAvatarUrl={workspaceAvatarUrl}
          getThread={getThread}
          isThinkingOnThread={isThinkingOnThread}
          hasUnreadCompletion={hasUnreadCompletion}
          onListModeChange={(mode) => void setListMode(mode)}
          onSelect={switchThread}
          onPrefetch={prefetchThread}
          onCreate={startNewThread}
          onRename={renameThread}
          onDelete={handleDeleteThread}
          onTogglePin={(threadId) => void togglePin(threadId)}
          unopenedSharedCount={unopenedSharedCount}
        />
      }
    >
      <section className="pilot-workspace" aria-label={t("chatAria", { pilotName })}>
        <header className="pilot-workspace-header">
          <SidebarExpandButton label={t("showThreads")} className="pilot-workspace-sidebar-toggle" />
          <div className="flex min-w-0 items-start gap-[length:var(--space-3)]">
            {!activeThread ? (
              <WorkspaceAvatar
                name={pilotName}
                imageUrl={workspaceAvatarUrl}
                size="md"
                className="mt-0.5"
              />
            ) : null}
            <div className="min-w-0">
            {activeThread ? (
              <PilotThreadHeaderTitle
                title={activeThread.title}
                readOnly={!activeThread.isOwner}
                onRename={(title) => renameThread(activeThread.id, title)}
              />
            ) : (
              <h1 className="pilot-workspace-title">{pilotName}</h1>
            )}
            <p className="pilot-workspace-sub">
              {!activeThread?.isOwner && activeThread?.ownerDisplayName ? (
                <>
                  <span className="text-[var(--fg-2)]">
                    {t("sharedBy", { name: activeThread.ownerDisplayName })}
                  </span>
                  {workspaceName ? (
                    <>
                      <span className="pilot-workspace-sep" aria-hidden="true">
                        ·
                      </span>
                      {workspaceName}
                    </>
                  ) : null}
                </>
              ) : (
                <>
                  {pilotName}
                  {workspaceName ? (
                    <>
                      <span className="pilot-workspace-sep" aria-hidden="true">
                        ·
                      </span>
                      {workspaceName}
                    </>
                  ) : null}
                </>
              )}
              {activeThread?.createDraft ? (
                <>
                  <span className="pilot-workspace-sep" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-[var(--accent)]">
                    {t("creating", {
                      object: formatObjectSingular(activeThread.createDraft.schemaName, locale),
                    })}
                  </span>
                </>
              ) : null}
            </p>
            {!activeThread?.isOwner && activeThread?.sharedWith && activeThread.sharedWith.length > 0 ? (
              <p className="mt-[length:var(--space-2)] text-[length:var(--text-xs)] text-[var(--fg-4)]">
                {t("alsoSharedWith")}{" "}
                {activeThread.sharedWith.map((member) => member.displayName).join(", ")}
              </p>
            ) : null}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-[length:var(--space-2)]">
            <OperationsStandardViewShortcuts openRecordApiRef={openOpsViewRecordRef} />
            {activeThread?.isOwner ? (
              <PilotThreadShareMenu
                threadId={activeThread.id}
                sharedWith={activeThread.sharedWith ?? []}
                onSharedWithChange={(sharedWith) => {
                  if (!activeThread) {
                    return;
                  }
                  setActiveThreadFromServer({
                    ...activeThread,
                    sharedWith,
                    sharedWithCount: sharedWith.length,
                  });
                }}
              />
            ) : null}
          </div>
        </header>

        <div
          ref={threadBodyRef}
          className={cn(
            "pilot-workspace-body",
            slashMenuOpen && "pilot-workspace-body--slash-menu-open",
          )}
        >
          <div className="pilot-workspace-body-inner">
            {!hasHydrated || threadsLoading ? (
              <p className="pilot-workspace-loading">{t("loadingThreads")}</p>
            ) : !hasMessages && !isThinking ? (
              <PilotEmptyState pilotName={pilotName} onPick={(text) => setDraft(text)} />
            ) : (
              <PilotThread
                threadId={activeThreadId}
                scrollContainerRef={threadBodyRef}
                messages={messages}
                isThinking={isThinking}
                thinkingSteps={thinkingSteps}
                pilotName={pilotName}
                pilotAvatarUrl={workspaceAvatarUrl}
                currentUserId={currentUserId}
                participantFirstNames={participantFirstNames}
                participantAvatarUrls={participantAvatarUrls}
                ownerUserId={activeThread?.ownerUserId}
                isSharedThread={isSharedThread}
                recordPermissions={activeRecordPermissions}
                schemas={schemas}
                workspaceDefaultCurrency={workspaceDefaultCurrency}
                onRecordUpdated={handleRecordUpdated}
                onCreateConfirmed={handleCreateConfirmed}
                onRecordDeleted={handleRecordDeleted}
                onOpenLinkedRecord={(schemaId, recordId) =>
                  void handleOpenLinkedRecord(schemaId, recordId)
                }
                viewportRecordId={viewportRecord?.recordId ?? null}
                viewportRecordSchemaId={viewportRecord?.schemaId ?? null}
                viewportRecordNonce={viewportRecord?.nonce ?? 0}
                onCreateLookupRecord={(request) => void handleCreateLookupRecord(request)}
                onCreateReviewDiscarded={handleCreateReviewDiscarded}
                onCompanyCreateFlowContinue={(messageId, input) =>
                  void handleCompanyCreateFlowContinue(messageId, input)
                }
                companyCreateFlowPendingMessageId={companyCreateFlowPendingMessageId}
                onEmailComposeMetaChange={handleEmailComposeMetaChange}
                onFollowupBatchMetaChange={handleFollowupBatchMetaChange}
                onAskQuestionsChoice={(messageId, label, detail) => {
                  if (activeThreadId) {
                    updateThreadMessages(activeThreadId, (msgs) =>
                      msgs.map((m) => {
                        if (m.id !== messageId || m.meta?.type !== "ask_questions") {
                          return m;
                        }
                        const questionCount = m.meta.questions.length;
                        const answeredByQuestion = {
                          ...(m.meta.answeredByQuestion ?? {}),
                          ...(detail
                            ? { [detail.questionIndex]: label }
                            : Object.fromEntries(
                                m.meta.questions.map((_, i) => [i, label]),
                              )),
                        };
                        const allAnswered =
                          questionCount > 0 &&
                          Object.keys(answeredByQuestion).length >= questionCount;
                        return {
                          ...m,
                          meta: {
                            ...m.meta,
                            answeredByQuestion,
                            answered: allAnswered || questionCount <= 1,
                          },
                        };
                      }),
                    );
                  }
                  const reply = label;
                  void send(reply);
                }}
                onWriteEmail={(input) => void handleWriteEmail(input)}
                onWriteEmailFromCase={(input) => void handleWriteEmailFromCase(input)}
                gmailConnected={gmailConnected}
                aiConfigured={aiConfigured}
                viewerIsWorkspaceAdmin={viewerIsWorkspaceAdmin}
                onRegenerateAiField={handleRegenerateAiField}
                hasRecordAiUpdated={
                  activeThreadId
                    ? (recordId) => hasRecordAiUpdated(activeThreadId, recordId)
                    : undefined
                }
                onMarkRecordAiUpdated={
                  activeThreadId
                    ? (recordId) => markRecordAiUpdated(activeThreadId, recordId)
                    : undefined
                }
                onClearRecordAiUpdated={
                  activeThreadId
                    ? (recordId) => clearRecordAiUpdated(activeThreadId, recordId)
                    : undefined
                }
                viewIdBySchemaId={viewIdBySchemaId}
              />
            )}
          </div>
        </div>

        <footer
          className={cn(
            "pilot-workspace-footer",
            slashMenuOpen && "pilot-workspace-footer--slash-menu-open",
          )}
        >
          <div className="pilot-workspace-footer-inner">
            <PilotComposer
              value={draft}
              onChange={setDraft}
              onSend={() => void send(draft)}
              onStop={stopActiveRequest}
              isLoading={isThinking}
              disabled={!activeThread || schemasLoading || !threadHydrated}
              objectSchemas={schemas}
              onSlashMenuOpenChange={setSlashMenuOpen}
            />
          </div>
        </footer>
      </section>
    </CollapsibleSidebarShell>
  );
}
