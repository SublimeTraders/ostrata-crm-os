import { buildLlmsTxtMarkdown } from "@/lib/site/build-llms-txt";

export async function GET() {
  const body = await buildLlmsTxtMarkdown();

  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
