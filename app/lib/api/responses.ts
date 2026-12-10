import { NextResponse } from "next/server";

export type ApiErrorCode =
  | "unauthorized"
  | "forbidden"
  | "not_found"
  | "bad_request"
  | "conflict"
  | "internal_error";

export function apiJson<T>(data: T, init?: ResponseInit): NextResponse {
  return NextResponse.json({ data }, init);
}

export function apiAccepted<T>(data: T): NextResponse {
  return apiJson(data, { status: 202 });
}

export function apiError(
  code: ApiErrorCode,
  message: string,
  status: number,
  init?: ResponseInit,
): NextResponse {
  return NextResponse.json({ error: { code, message } }, { status, ...init });
}

export function apiUnauthorized(message = "Invalid or missing API key."): NextResponse {
  return apiError("unauthorized", message, 401);
}

export function apiForbidden(message = "This API key does not have permission for this action."): NextResponse {
  return apiError("forbidden", message, 403);
}

export function apiNotFound(message = "Resource not found."): NextResponse {
  return apiError("not_found", message, 404);
}

export function apiBadRequest(message: string): NextResponse {
  return apiError("bad_request", message, 400);
}

export function apiConflict(message: string): NextResponse {
  return apiError("conflict", message, 409);
}

export function apiInternal(message = "An unexpected error occurred."): NextResponse {
  return apiError("internal_error", message, 500);
}

const CORS_ORIGIN = process.env.OSTRATA_API_CORS_ORIGIN?.trim() || "*";

export function withCors(response: Response): Response {
  response.headers.set("Access-Control-Allow-Origin", CORS_ORIGIN);
  response.headers.set("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE, OPTIONS");
  response.headers.set("Access-Control-Allow-Headers", "Authorization, Content-Type");
  return response;
}

export function corsPreflightResponse(): Response {
  return withCors(new NextResponse(null, { status: 204 }));
}
