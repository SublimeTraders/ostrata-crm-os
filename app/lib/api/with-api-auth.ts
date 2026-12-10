import type { NextRequest } from "next/server";

import { authenticateApiKeyRequest, type ApiAuthContext } from "@/lib/api/authenticate-api-key";
import {
  apiInternal,
  apiUnauthorized,
  corsPreflightResponse,
  withCors,
  type ApiErrorCode,
} from "@/lib/api/responses";

export type ApiHandlerContext = {
  auth: ApiAuthContext;
  request: NextRequest;
};

export type ApiAuthResult =
  | { ok: true; auth: ApiAuthContext }
  | { ok: false; response: Response };

export async function requireApiAuth(request: Request): Promise<ApiAuthResult> {
  const auth = await authenticateApiKeyRequest(request);
  if (!auth) {
    return { ok: false, response: apiUnauthorized() };
  }
  return { ok: true, auth };
}

export async function handleApiRoute(
  request: NextRequest,
  handler: (ctx: ApiHandlerContext) => Response | Promise<Response>,
): Promise<Response> {
  if (request.method === "OPTIONS") {
    return corsPreflightResponse();
  }

  try {
    const authResult = await requireApiAuth(request);
    if (!authResult.ok) {
      return withCors(authResult.response);
    }

    const response = await handler({
      auth: authResult.auth,
      request,
    });

    return withCors(response);
  } catch (err) {
    console.error("[api] unhandled error", err);
    return withCors(apiInternal());
  }
}

export function mutationErrorToApiStatus(code: string): {
  status: number;
  apiCode: ApiErrorCode;
  message: string;
} {
  if (code === "not_found") {
    return { status: 404, apiCode: "not_found", message: "Resource not found." };
  }
  if (
    code === "duplicate_name" ||
    code === "duplicate_api_name" ||
    code === "duplicate_field"
  ) {
    return {
      status: 409,
      apiCode: "conflict",
      message: `Conflict: ${code.replace(/_/g, " ")}.`,
    };
  }
  if (code === "invalid_name") {
    return { status: 400, apiCode: "bad_request", message: "Invalid name." };
  }
  if (code === "invalid_api_name") {
    return { status: 400, apiCode: "bad_request", message: "Invalid API name." };
  }
  if (code === "invalid_lookup") {
    return { status: 400, apiCode: "bad_request", message: "Invalid lookup configuration." };
  }
  if (code === "invalid_options") {
    return { status: 400, apiCode: "bad_request", message: "Invalid select options." };
  }
  if (code === "invalid_currency") {
    return { status: 400, apiCode: "bad_request", message: "Invalid currency code." };
  }
  if (code === "conflict") {
    return {
      status: 409,
      apiCode: "conflict",
      message: "Schema was updated concurrently. Retry the request.",
    };
  }
  if (code === "not_modifiable") {
    return {
      status: 403,
      apiCode: "forbidden",
      message: "This property cannot be changed.",
    };
  }
  return { status: 500, apiCode: "internal_error", message: "An unexpected error occurred." };
}

export function readJsonBody<T>(request: NextRequest): Promise<T | null> {
  return request
    .json()
    .then((value) => value as T)
    .catch(() => null);
}
