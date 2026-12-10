"use client";

import * as React from "react";
import { CheckCircle2, Sparkles, User } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

import { AiCreditTopupModal } from "@/components/billing/ai-credit-topup-modal";
import { Button } from "@/components/ui/button";
import { WorkspaceAvatar } from "@/components/workspace/workspace-branding";
import {
  pilotCreditsExhaustedAdmin,
  pilotCreditsExhaustedMember,
  pilotCreditsToppedUp,
} from "@/lib/ai/pilot-ui-messages";

import { PilotAskQuestions } from "@/components/operations/pilot-ask-questions";
import { PilotLiveViewLink } from "@/components/live-views/pilot-live-view-link";
import { PilotCompanyCreateFlow } from "@/components/operations/pilot-company-create-flow";
import { PilotEmailComposePanel } from "@/components/operations/pilot-email-compose-panel";
import { PilotFollowupBatchCard } from "@/components/operations/pilot-followup-batch-card";
import { PilotMessageContent } from "@/components/operations/pilot-message-content";
import { PilotRecordList } from "@/components/operations/pilot-record-list";
import {
  resolveUserMessageAuthorId,
  resolveUserMessageLabel,
} from "@/lib/operations/pilot-message-author";
import { isPilotRecordCreateReviewComplete, isPilotRecordCreateReviewDiscarded } from "@/lib/operations/pilot-record-create-review";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import type { PilotLookupCreateRequest } from "@/lib/operations/pilot-lookup-create";
import { CONTACTS_OBJECT_NAME } from "@/lib/workspace/contacts-schema";
import type {
  PilotEmailComposeMeta,
  PilotFollowupBatchMeta,
  PilotMessage,
  PilotRecordCard,
  PilotRecordPermissions,
} from "@/lib/operations/types";
import { cn } from "@/lib/utils";

type Props = {
  message: PilotMessage;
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
  /**
   * Viewer-side role for credits_exhausted messages: copy + Top up CTA follow
   * the VIEWER, not the author (threads are shared, roles change). The top-up
   * server action independently enforces workspace admin.
   */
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
  viewIdBySchemaId?: ReadonlyMap<string, string>;
};

export function PilotMessageRow({
  message,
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
  viewIdBySchemaId,
}: Props) {
  const t = useTranslations("operations.pilotMessage");
  const rawLocale = useLocale();
  const appLocale = rawLocale === "fr" ? ("fr" as const) : ("en" as const);
  const [topupOpen, setTopupOpen] = React.useState(false);
  const isUser = message.role === "user";
  const authorId = isUser
    ? resolveUserMessageAuthorId(message, {
        currentUserId,
        ownerUserId,
        isSharedThread,
      })
    : null;
  const userAvatarUrl =
    authorId && participantAvatarUrls ? (participantAvatarUrls.get(authorId) ?? null) : null;
  const userLabel = isUser
    ? resolveUserMessageLabel(
        message,
        { currentUserId, ownerUserId, isSharedThread },
        participantFirstNames,
      )
    : pilotName;
  const recordCreatedMeta =
    message.meta?.type === "record_created" && "records" in message.meta ? message.meta : null;
  const createDiscarded =
    recordCreatedMeta != null && isPilotRecordCreateReviewDiscarded(recordCreatedMeta);
  const createReviewComplete =
    recordCreatedMeta != null && isPilotRecordCreateReviewComplete(recordCreatedMeta);
  const isCreateReview =
    recordCreatedMeta != null && !createDiscarded && !createReviewComplete;
  const isRecordCommitted =
    recordCreatedMeta != null && createReviewComplete && !createDiscarded;
  const recordListMeta =
    message.meta?.type === "record_list"
      ? message.meta
      : recordCreatedMeta
        ? {
            type: "record_list" as const,
            schemaId: recordCreatedMeta.schemaId,
            schemaName: recordCreatedMeta.schemaName,
            multiSchema: false,
            totalCount: 1,
            hasMore: false,
            fields: recordCreatedMeta.fields,
            records: recordCreatedMeta.records.map((record) => ({
              ...record,
              schemaId: recordCreatedMeta.schemaId,
              schemaName: recordCreatedMeta.schemaName,
            })),
          }
        : null;
  const recordListSchema = recordListMeta
    ? (schemas.find((schema) => schema.id === recordListMeta.schemaId) ?? null)
    : null;
  const liveViewMeta = message.meta?.type === "live_view_link" ? message.meta : null;
  const companyCreateFlowMeta =
    message.meta?.type === "company_create_flow" ? message.meta : null;
  const emailComposeMeta =
    message.meta?.type === "email_compose" ? message.meta : null;
  const followupBatchMeta =
    message.meta?.type === "followup_batch" ? message.meta : null;
  const askQuestionsMeta =
    message.meta?.type === "ask_questions" ? message.meta : null;
  const creditsExhausted = message.meta?.type === "credits_exhausted";
  const creditsToppedUp = message.meta?.type === "credits_topped_up";
  const isEmailSent = emailComposeMeta?.status === "sent";
  const contactsSchemaId =
    schemas.find((schema) => schema.name === CONTACTS_OBJECT_NAME)?.id ?? "";
  const companyCreateFlowPending =
    companyCreateFlowPendingMessageId === message.id;

  return (
    <article
      className={cn(
        "pilot-message",
        isUser ? "pilot-message--user" : "pilot-message--assistant",
        (isCreateReview || isRecordCommitted || isEmailSent || creditsToppedUp) &&
          "pilot-message--success",
      )}
    >
      {!isUser ? (
        <div className="pilot-message-avatar" aria-hidden="true">
          {isRecordCommitted || isEmailSent || creditsToppedUp ? (
            <CheckCircle2 className="size-3.5 text-[var(--success)]" strokeWidth={1.75} />
          ) : pilotAvatarUrl ? (
            <WorkspaceAvatar
              name={pilotName}
              imageUrl={pilotAvatarUrl}
              size="sm"
              className="size-full rounded-[inherit] border-0 bg-transparent"
            />
          ) : (
            <Sparkles className="size-3.5 text-[var(--accent)]" strokeWidth={1.75} />
          )}
        </div>
      ) : null}

      <div className={cn("pilot-message-bubble", isUser && "pilot-message-bubble--user")}>
        <header className="mb-[length:var(--space-1)] flex flex-wrap items-center gap-x-[length:var(--space-2)] gap-y-0.5">
          <span
            className={cn(
              "t-label",
              isUser ? "text-[var(--fg-2)]" : "text-[var(--fg-3)]",
            )}
          >
            {userLabel}
          </span>
          {createDiscarded ? (
            <span className="pilot-tool-chip">{t("cancelled")}</span>
          ) : isCreateReview ? (
            <span className="pilot-tool-chip">{t("completeRecord")}</span>
          ) : isRecordCommitted ? (
            <span className="pilot-success-badge">{t("recordCreated")}</span>
          ) : isEmailSent ? (
            <span className="pilot-success-badge">{t("emailSent")}</span>
          ) : null}
          {!isUser && message.toolCalls?.length ? (
            <span className="flex flex-wrap gap-[length:var(--space-1)]">
              {message.toolCalls.map((tool, index) => (
                <span key={`${tool.name}-${index}`} className="pilot-tool-chip">
                  {tool.name === "ask_questions"
                    ? t("askQuestionsChip")
                    : tool.name === "query_records"
                      ? "search_records"
                      : tool.name}
                </span>
              ))}
            </span>
          ) : null}
        </header>

        {creditsToppedUp ? (
          <p className="text-[length:var(--text-sm)] text-[var(--fg-2)]">
            {pilotCreditsToppedUp(appLocale)}
          </p>
        ) : creditsExhausted ? (
          <div className="space-y-[length:var(--space-3)]">
            <p className="text-[length:var(--text-sm)] text-[var(--fg-2)]">
              {viewerIsWorkspaceAdmin
                ? pilotCreditsExhaustedAdmin(appLocale)
                : pilotCreditsExhaustedMember(appLocale)}
            </p>
            {viewerIsWorkspaceAdmin ? (
              <>
                <Button type="button" size="sm" onClick={() => setTopupOpen(true)}>
                  {t("topupCta")}
                </Button>
                <AiCreditTopupModal
                  open={topupOpen}
                  onClose={() => setTopupOpen(false)}
                />
              </>
            ) : null}
          </div>
        ) : message.content.trim() && !askQuestionsMeta ? (
          <PilotMessageContent
            content={message.content}
            onOpenLinkedRecord={onOpenLinkedRecord}
          />
        ) : null}

        {createDiscarded ? (
          <p className="mt-[length:var(--space-3)] text-[length:var(--text-sm)] text-[var(--fg-3)]">
            {t("creationCancelled")}
          </p>
        ) : liveViewMeta ? (
          <PilotLiveViewLink meta={liveViewMeta} />
        ) : companyCreateFlowMeta ? (
          <PilotCompanyCreateFlow
            meta={companyCreateFlowMeta}
            pending={companyCreateFlowPending}
            onContinue={(input) => onCompanyCreateFlowContinue?.(message.id, input)}
          />
        ) : askQuestionsMeta ? (
          <PilotAskQuestions
            meta={askQuestionsMeta}
            onChoose={(label, questionIndex, header) =>
              onAskQuestionsChoice?.(message.id, label, { questionIndex, header })
            }
          />
        ) : emailComposeMeta ? (
          <PilotEmailComposePanel
            meta={emailComposeMeta}
            contactsSchemaId={contactsSchemaId}
            readOnly={emailComposeMeta.status !== "draft"}
            onMetaChange={(meta) => onEmailComposeMetaChange?.(message.id, meta)}
          />
        ) : followupBatchMeta ? (
          <PilotFollowupBatchCard
            meta={followupBatchMeta}
            readOnly={false}
            onMetaChange={(next) => onFollowupBatchMetaChange?.(message.id, next)}
          />
        ) : recordListMeta ? (
          <PilotRecordList
            meta={recordListMeta}
            permissions={recordPermissions}
            workspaceDefaultCurrency={workspaceDefaultCurrency}
            liveSchema={recordListSchema}
            initialExpandedId={
              recordCreatedMeta?.recordId ?? recordListMeta.focusRecordId ?? null
            }
            createReviewRecordId={isCreateReview ? recordCreatedMeta?.recordId : null}
            onCreateDiscarded={() => onCreateReviewDiscarded?.(message.id)}
            onCreateConfirmed={(updated) => onCreateConfirmed?.(message.id, updated)}
            onRecordUpdated={(updated) => onRecordUpdated?.(message.id, updated)}
            onRecordDeleted={(recordId) => onRecordDeleted?.(message.id, recordId)}
            schemas={schemas}
            onOpenLinkedRecord={onOpenLinkedRecord}
            onCreateLookupRecord={onCreateLookupRecord}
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
        ) : null}
      </div>

      {isUser ? (
        <div className="pilot-message-avatar pilot-message-avatar--user" aria-hidden="true">
          {userAvatarUrl ? (
            <WorkspaceAvatar
              name={userLabel}
              imageUrl={userAvatarUrl}
              size="sm"
              className="size-full rounded-[inherit] border-0 bg-transparent"
            />
          ) : (
            <User className="size-3.5 text-[var(--fg-2)]" strokeWidth={1.75} />
          )}
        </div>
      ) : null}
    </article>
  );
}
