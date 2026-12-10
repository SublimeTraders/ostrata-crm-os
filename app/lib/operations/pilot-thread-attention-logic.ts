import { isPilotRecordCreateReviewComplete } from "@/lib/operations/pilot-record-create-review";
import type { PilotChatThread } from "@/lib/operations/types";

/** Client-safe mirror of findPendingCompanyCreateFlow (avoids server-only imports). */
function hasPendingCompanyCreateFlow(thread: Pick<PilotChatThread, "messages">): boolean {
  for (let i = thread.messages.length - 1; i >= 0; i -= 1) {
    const message = thread.messages[i];
    if (message?.role !== "assistant") {
      continue;
    }
    if (message.meta?.type === "company_create_flow") {
      return true;
    }
    break;
  }
  return false;
}

export function threadRequiresPilotInput(thread: PilotChatThread): boolean {
  if (thread.createDraft) {
    return true;
  }

  if (hasPendingCompanyCreateFlow(thread)) {
    return true;
  }

  for (let i = thread.messages.length - 1; i >= 0; i -= 1) {
    const message = thread.messages[i];
    if (message?.role !== "assistant") {
      continue;
    }

    if (message.meta?.type === "email_compose" && message.meta.status === "draft") {
      return true;
    }

    if (
      message.meta?.type === "followup_batch" &&
      (message.meta.status === "review" || message.meta.status === "sending")
    ) {
      return true;
    }

    if (
      message.meta?.type === "record_created" &&
      !isPilotRecordCreateReviewComplete(message.meta)
    ) {
      return true;
    }

    break;
  }

  return false;
}

export function shouldShowThreadAttentionDot(input: {
  threadId: string;
  activeThreadId: string | null;
  thread: PilotChatThread;
  hasUnreadCompletion: boolean;
}): boolean {
  if (input.threadId === input.activeThreadId) {
    return false;
  }

  return input.hasUnreadCompletion || threadRequiresPilotInput(input.thread);
}

export function threadAttentionAriaKey(input: {
  hasUnreadCompletion: boolean;
  thread: PilotChatThread;
}): "threadUnreadCompletion" | "threadNeedsAttention" | null {
  if (input.hasUnreadCompletion) {
    return "threadUnreadCompletion";
  }
  if (threadRequiresPilotInput(input.thread)) {
    return "threadNeedsAttention";
  }
  return null;
}
