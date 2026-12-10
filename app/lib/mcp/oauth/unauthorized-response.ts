import { buildMcpProtectedResourceMetadataUrl } from "@/lib/mcp/oauth/urls";

export function buildMcpUnauthorizedResponse(request: Request): Response {
  const forwardedHost = request.headers.get("x-forwarded-host");
  const host = forwardedHost ?? request.headers.get("host");
  const protocol = request.headers.get("x-forwarded-proto") ?? "https";
  const origin = host ? `${protocol}://${host}` : new URL(request.url).origin;
  const resourceMetadataUrl = buildMcpProtectedResourceMetadataUrl(origin);

  return new Response(JSON.stringify({ error: "Unauthorized" }), {
    status: 401,
    headers: {
      "Content-Type": "application/json",
      "WWW-Authenticate": `Bearer resource_metadata="${resourceMetadataUrl}"`,
    },
  });
}
