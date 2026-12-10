import { isRedirectError } from "next/dist/client/components/redirect-error";

import { pilotHitError } from "@/lib/ai/pilot-ui-messages";
import { getAppLocale } from "@/lib/i18n/locale";
import { runPilotTurn } from "@/lib/operations/run-pilot-turn";
import type { PilotHandlerResult } from "@/lib/operations/pilot-message-handler";
import type { PilotActor } from "@/lib/operations/pilot-thread-auth";
import type { PilotChatThread } from "@/lib/operations/types";

export async function runPilotTurnForActor(
  actor: PilotActor,
  input: {
    userText: string;
    thread: Pick<PilotChatThread, "messages" | "createDraft">;
    threadId?: string;
    onStep?: (event: import("@/lib/ai/tool-registry/types").AgentStepEvent) => void;
  },
): Promise<PilotHandlerResult> {
  try {
    const result = await runPilotTurn({
      membership: actor.membership,
      userText: input.userText,
      thread: input.thread,
      onStep: input.onStep,
    });

    const { emitPilotChatTurnLog } = await import("@/lib/workspace/emit-workspace-activity");
    emitPilotChatTurnLog({
      organizationId: actor.membership.organizationId,
      userId: actor.membership.userId,
      channel: "operations",
      threadId: input.threadId,
      userText: input.userText,
      result,
      usedSlash: input.userText.trim().startsWith("/"),
    });

    return result;
  } catch (err) {
    if (isRedirectError(err)) {
      throw err;
    }

    console.error("[pilot-turn]", err);
    const locale = await getAppLocale();
    const message =
      err instanceof Error && err.message.trim()
        ? err.message.trim()
        : locale === "fr"
          ? "Erreur inattendue"
          : "Unexpected error";

    return {
      content: pilotHitError(locale, message),
      createDraft: null,
      meta: { type: "error" },
    };
  }
}
