import type { NextRequest } from "next/server";

import { apiJson } from "@/lib/api/responses";
import { buildApiV1Index } from "@/lib/api/v1/catalog";
import { handleApiRoute } from "@/lib/api/with-api-auth";

export async function GET(request: NextRequest) {
  return handleApiRoute(request, async () => apiJson(buildApiV1Index()));
}

export async function OPTIONS(request: NextRequest) {
  return handleApiRoute(request, async () => apiJson(buildApiV1Index()));
}
