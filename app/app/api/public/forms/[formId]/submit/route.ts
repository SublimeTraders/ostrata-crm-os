import { NextResponse } from "next/server";

import {
  getClientIp,
  HONEYPOT_FIELD,
  submitWebForm,
} from "@/lib/public-forms/submit-web-form";

type RouteContext = {
  params: Promise<{ formId: string }>;
};

function corsJson(body: unknown, status: number) {
  return NextResponse.json(body, {
    status,
    headers: {
      "Access-Control-Allow-Origin": "*",
    },
  });
}

export async function POST(request: Request, context: RouteContext) {
  const { formId } = await context.params;

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return corsJson({ ok: false, error: "Invalid JSON body." }, 400);
  }

  if (!payload || typeof payload !== "object") {
    return corsJson({ ok: false, error: "Invalid request body." }, 400);
  }

  const body = payload as Record<string, unknown>;
  const values =
    body.values && typeof body.values === "object"
      ? (body.values as Record<string, string>)
      : {};

  const honeypot =
    typeof body[HONEYPOT_FIELD] === "string"
      ? body[HONEYPOT_FIELD]
      : typeof body.honeypot === "string"
        ? body.honeypot
        : "";

  const result = await submitWebForm({
    formId,
    values,
    honeypot,
    clientIp: getClientIp(request),
  });

  if (!result.ok) {
    return corsJson({ ok: false, error: result.error }, result.status);
  }

  return corsJson(
    {
      ok: true,
      recordId: result.recordId,
      message: result.message,
    },
    200,
  );
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    },
  });
}
