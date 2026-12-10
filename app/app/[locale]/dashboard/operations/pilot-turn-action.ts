"use server";

import { unstable_noStore } from "next/cache";

import { requirePilotActor } from "@/lib/operations/pilot-thread-auth";
import { runPilotTurnForActor } from "@/lib/operations/pilot-turn-service";
import type { PilotHandlerResult } from "@/lib/operations/pilot-message-handler";
import type { PilotChatThread } from "@/lib/operations/types";

export async function runPilotTurnAction(input: {
  userText: string;
  thread: Pick<PilotChatThread, "messages" | "createDraft">;
  threadId?: string;
}): Promise<PilotHandlerResult> {
  unstable_noStore();

  const actor = await requirePilotActor();
  if (!actor) {
    return {
      content: "Not authenticated.",
      createDraft: null,
      meta: { type: "error" },
    };
  }

  return runPilotTurnForActor(actor, input);
}
