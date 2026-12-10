import { NextResponse } from "next/server";

import { parseBearerToken } from "@/lib/api/authenticate-api-key";
import { validateInboundWebhookToken } from "@/lib/workspace/inbound-webhooks";
import { processInboundWebhookRequest } from "@/lib/workspace/process-inbound-webhook";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ webhookId: string }>;
};

export async function POST(request: Request, context: RouteContext) {
  const { webhookId } = await context.params;
  const token = parseBearerToken(request);
  if (!token) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const webhook = await validateInboundWebhookToken(webhookId, token);
  if (!webhook) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const result = await processInboundWebhookRequest({ webhook, payload });
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json(result.body, { status: result.status });
}

export async function GET() {
  return NextResponse.json({ status: "ok", endpoint: "inbound-webhook" });
}
