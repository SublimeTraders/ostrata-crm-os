import { buildSitemapEntries } from "@/lib/site/build-sitemap-entries";
import { serializeSitemapXml } from "@/lib/site/serialize-sitemap-xml";
import { absoluteUrl } from "@/lib/site/site-origin";

export const dynamic = "force-dynamic";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export async function GET() {
  const entries = await buildSitemapEntries();
  const xml = serializeSitemapXml(entries);
  const xmlUrl = absoluteUrl("/sitemap.xml");

  const rows = entries
    .map(
      (entry) => `
        <tr>
          <td><a href="${escapeHtml(entry.url)}">${escapeHtml(entry.url)}</a></td>
          <td>${escapeHtml(entry.lastModified.toISOString())}</td>
          <td>${escapeHtml(entry.changeFrequency)}</td>
          <td>${entry.priority}</td>
          <td>${escapeHtml(
            Object.entries(entry.alternates)
              .map(([lang, href]) => `${lang}: ${href}`)
              .join(" · "),
          )}</td>
        </tr>`,
    )
    .join("");

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="robots" content="noindex" />
  <title>OSTRATA sitemap preview</title>
  <style>
    :root { color-scheme: light dark; }
    body { font-family: ui-sans-serif, system-ui, sans-serif; margin: 2rem; line-height: 1.5; }
    h1 { font-size: 1.25rem; margin-bottom: 0.5rem; }
    p { color: #666; max-width: 72ch; }
    a { color: #2563eb; }
    table { width: 100%; border-collapse: collapse; margin-top: 1.5rem; font-size: 0.875rem; }
    th, td { border: 1px solid #ccc; padding: 0.5rem 0.75rem; text-align: left; vertical-align: top; }
    th { background: #f4f4f5; }
    pre { margin-top: 2rem; padding: 1rem; overflow: auto; background: #0b1020; color: #e2e8f0; border-radius: 8px; font-size: 0.75rem; }
  </style>
</head>
<body>
  <h1>Sitemap preview (${entries.length} URLs)</h1>
  <p>
    Human-readable view for debugging. Crawlers use
    <a href="${escapeHtml(xmlUrl)}">${escapeHtml(xmlUrl)}</a>.
    Chrome hides XML tags in the raw <code>.xml</code> tab — use this page or View Source instead.
  </p>
  <table>
    <thead>
      <tr>
        <th>URL</th>
        <th>Last modified</th>
        <th>Change freq</th>
        <th>Priority</th>
        <th>Hreflang alternates</th>
      </tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>
  <h2>Raw XML</h2>
  <pre>${escapeHtml(xml)}</pre>
</body>
</html>`;

  return new Response(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}
