import type { SitemapUrlEntry } from "@/lib/site/build-sitemap-entries";

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function serializeUrlEntry(entry: SitemapUrlEntry, indent: string): string {
  const lines = [
    `${indent}<url>`,
    `${indent}  <loc>${escapeXml(entry.url)}</loc>`,
  ];

  for (const [hreflang, href] of Object.entries(entry.alternates)) {
    lines.push(
      `${indent}  <xhtml:link rel="alternate" hreflang="${escapeXml(hreflang)}" href="${escapeXml(href)}" />`,
    );
  }

  lines.push(
    `${indent}  <lastmod>${entry.lastModified.toISOString()}</lastmod>`,
    `${indent}  <changefreq>${entry.changeFrequency}</changefreq>`,
    `${indent}  <priority>${entry.priority}</priority>`,
    `${indent}</url>`,
  );

  return lines.join("\n");
}

export function serializeSitemapXml(entries: SitemapUrlEntry[]): string {
  const body = entries.map((entry) => serializeUrlEntry(entry, "  ")).join("\n");

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
    body,
    "</urlset>",
    "",
  ].join("\n");
}
