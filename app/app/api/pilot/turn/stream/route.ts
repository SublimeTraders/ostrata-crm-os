import { requirePilotActor } from "@/lib/operations/pilot-thread-auth";
import { runPilotTurnForActor } from "@/lib/operations/pilot-turn-service";
import {
  encodePilotStreamEvent,
  type PilotStreamEvent,
} from "@/lib/operations/pilot-stream-events";
import type { PilotChatThread } from "@/lib/operations/types";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(request: Request) {
  const actor = await requirePilotActor();
  if (!actor) {
    return Response.json({ ok: false, error: "not_authenticated" }, { status: 401 });
  }

  let body: {
    userText?: string;
    thread?: Pick<PilotChatThread, "messages" | "createDraft">;
    threadId?: string;
  };

  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ ok: false, error: "invalid_body" }, { status: 400 });
  }

  if (!body.userText?.trim() || !body.thread) {
    return Response.json({ ok: false, error: "invalid_body" }, { status: 400 });
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: PilotStreamEvent) => {
        controller.enqueue(encoder.encode(encodePilotStreamEvent(event)));
      };

      try {
        const result = await runPilotTurnForActor(actor, {
          userText: body.userText!,
          thread: body.thread!,
          threadId: body.threadId,
          onStep: (step) => {
            send({ type: "step", step });
          },
        });
        send({ type: "result", result });
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Pilot turn failed";
        send({ type: "error", error: message });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}
