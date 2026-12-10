"use server";

import { unstable_noStore } from "next/cache";

import {
  continueCompanyCreateFlow,
  findFlowMessageByRequestIdShort,
  flowMetaToParsedIntent,
  patchMessageWithCompanyCreateFlowResult,
  resolveCompaniesSchema,
  type CompanyCreateFlowContinueInput,
} from "@/lib/integrations/registry/pilot/company-create-flow";
import { getAppLocale } from "@/lib/i18n/locale";
import type { PilotHandlerResult } from "@/lib/operations/pilot-message-handler";
import { fetchPilotThreadById } from "@/lib/operations/pilot-threads-db";
import type { PilotMessage } from "@/lib/operations/types";
import { createClient } from "@/lib/supabase/server";
import { loadPilotAccessContext } from "@/lib/operations/pilot-access-context";
import { requireWorkspaceMembership } from "@/lib/workspace/membership";
import { userCanAccessPilotThread } from "@/lib/operations/pilot-thread-access";

export async function continueCompanyCreateFlowAction(input: {
  threadId: string;
  messageId: string;
  requestId: string;
  continue: CompanyCreateFlowContinueInput;
}): Promise<
  | { ok: true; message: PilotMessage; createDraft: PilotHandlerResult["createDraft"] }
  | { ok: false; error: string }
> {
  unstable_noStore();

  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();
  const locale = await getAppLocale();

  const allowed = await userCanAccessPilotThread(
    supabase,
    membership.organizationId,
    input.threadId,
    membership.userId,
  );
  if (!allowed) {
    return { ok: false, error: "Thread not found." };
  }

  const thread = await fetchPilotThreadById(
    supabase,
    membership.organizationId,
    input.threadId,
    membership.userId,
  );
  if (!thread) {
    return { ok: false, error: "Thread not found." };
  }

  const message = thread.messages.find((item) => item.id === input.messageId);
  if (!message || message.meta?.type !== "company_create_flow") {
    return { ok: false, error: "Company create flow not found." };
  }
  if (message.meta.requestId !== input.requestId) {
    return { ok: false, error: "Stale request." };
  }

  const access = await loadPilotAccessContext();
  if (!access.ok) {
    return { ok: false, error: access.error };
  }

  const companySchema = resolveCompaniesSchema(access.context.visibleSchemas, locale);

  const result = await continueCompanyCreateFlow({
    meta: message.meta,
    continue: input.continue,
    parsed: flowMetaToParsedIntent(message.meta),
    locale,
    organizationId: membership.organizationId,
    userId: membership.userId,
    companySchema,
  });

  const messages = patchMessageWithCompanyCreateFlowResult(
    thread.messages,
    input.messageId,
    result,
  );
  const updatedMessage = messages.find((item) => item.id === input.messageId);
  if (!updatedMessage) {
    return { ok: false, error: "Could not update message." };
  }

  const { error } = await supabase
    .from("pilot_threads")
    .update({
      messages,
      create_draft: result.createDraft ?? null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", input.threadId)
    .eq("organization_id", membership.organizationId);

  if (error) {
    return { ok: false, error: error.message };
  }

  return {
    ok: true,
    message: updatedMessage,
    createDraft: result.createDraft ?? null,
  };
}

export async function continueCompanyCreateFlowByRequestIdAction(input: {
  threadId: string;
  requestIdShort: string;
  continue: CompanyCreateFlowContinueInput;
}): Promise<
  | { ok: true; message: PilotMessage; createDraft: PilotHandlerResult["createDraft"] }
  | { ok: false; error: string }
> {
  unstable_noStore();

  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();

  const thread = await fetchPilotThreadById(
    supabase,
    membership.organizationId,
    input.threadId,
    membership.userId,
  );
  if (!thread) {
    return { ok: false, error: "Thread not found." };
  }

  const hit = findFlowMessageByRequestIdShort(thread, input.requestIdShort);
  if (!hit) {
    return { ok: false, error: "Company create flow not found." };
  }

  return continueCompanyCreateFlowAction({
    threadId: input.threadId,
    messageId: hit.messageId,
    requestId: hit.meta.requestId,
    continue: input.continue,
  });
}
