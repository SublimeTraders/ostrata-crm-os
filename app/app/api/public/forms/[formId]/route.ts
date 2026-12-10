import { NextResponse } from "next/server";

import {
  checkRateLimit,
  getClientIp,
  loadPublishedPublicFormConfig,
} from "@/lib/public-forms/submit-web-form";

type RouteContext = {
  params: Promise<{ formId: string }>;
};

const CONFIG_RATE_LIMIT_MAX = 30;

export async function GET(request: Request, context: RouteContext) {
  const { formId } = await context.params;

  // Throttle form-ID probing / schema harvesting per client IP.
  if (!checkRateLimit(`form-config:${getClientIp(request)}`, CONFIG_RATE_LIMIT_MAX)) {
    return NextResponse.json(
      { error: "Too many requests. Please try again later." },
      { status: 429, headers: { "Access-Control-Allow-Origin": "*" } },
    );
  }

  const result = await loadPublishedPublicFormConfig(formId);

  if (!result.ok) {
    return NextResponse.json({ error: "Form not found." }, { status: 404 });
  }

  return NextResponse.json(result.config, {
    headers: {
      "Cache-Control": "public, max-age=60",
      "Access-Control-Allow-Origin": "*",
    },
  });
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    },
  });
}
