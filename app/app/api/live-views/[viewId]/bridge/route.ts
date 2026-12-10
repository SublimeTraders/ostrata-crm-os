import { handleLiveViewBridgeAction } from "@/app/[locale]/dashboard/views/bridge-actions";
import { LIVE_VIEW_BRIDGE_CHANNEL } from "@/lib/live-views/bridge-protocol";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ viewId: string }>;
};

export async function POST(request: Request, context: RouteContext) {
  const { viewId } = await context.params;
  let payload: unknown;

  try {
    payload = await request.json();
  } catch {
    return Response.json(
      {
        channel: LIVE_VIEW_BRIDGE_CHANNEL,
        requestId: "invalid",
        ok: false,
        error: "Invalid JSON body",
      },
      { status: 400 },
    );
  }

  const result = await handleLiveViewBridgeAction(viewId, payload);
  return Response.json(result);
}
