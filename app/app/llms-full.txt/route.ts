import { buildLlmsFullTxtMarkdown } from "@/lib/site/build-llms-full-txt";

export async function GET() {
  const body = buildLlmsFullTxtMarkdown();

  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
