#!/usr/bin/env node
/**
 * Ensure app/next.config.* has `output: "standalone"` for Docker builds.
 * Invoked by scripts/sync-upstream.mjs after overlay/files is copied.
 */

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));

export function ensureStandalone(appDir) {
  const candidates = [
    "next.config.ts",
    "next.config.mjs",
    "next.config.js",
    "next.config.cjs",
  ];

  let configPath = null;
  for (const name of candidates) {
    const p = join(appDir, name);
    if (existsSync(p)) {
      configPath = p;
      break;
    }
  }

  if (!configPath) {
    console.warn(
      "[ensure-standalone] No next.config.* found in app/; Docker builds will fail until one exists with output: 'standalone'."
    );
    return { changed: false, path: null };
  }

  const original = readFileSync(configPath, "utf8");
  let next = original;
  let changed = false;

  if (!/output\s*:\s*['"]standalone['"]/.test(next)) {
    const constMatch = next.match(
      /(const\s+nextConfig\s*(?::\s*[^=]+)?\s*=\s*\{)/
    );
    if (constMatch) {
      next = next.replace(
        constMatch[1],
        `${constMatch[1]}\n  output: "standalone",\n  productionBrowserSourceMaps: false,`
      );
      changed = true;
      console.log(`[ensure-standalone] Set output: "standalone" in ${configPath}`);
    }
  }

  if (!/X-Frame-Options/.test(next) && !/frame-ancestors/.test(next)) {
    const headersSnippet = `
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          { key: "X-DNS-Prefetch-Control", value: "off" },
        ],
      },
    ];
  },`;
    const constMatch = next.match(
      /(const\s+nextConfig\s*(?::\s*[^=]+)?\s*=\s*\{)/
    );
    if (constMatch) {
      next = next.replace(constMatch[1], `${constMatch[1]}${headersSnippet}`);
      changed = true;
      console.log(`[ensure-standalone] Added security headers in ${configPath}`);
    }
  }

  if (changed) {
    writeFileSync(configPath, next, "utf8");
    return { changed: true, path: configPath, mode: "insert" };
  }

  if (/output\s*:\s*['"]standalone['"]/.test(original)) {
    return { changed: false, path: configPath };
  }

  const fallback =
    original.trimEnd() +
    `\n\n// Ostrata CRM OS: Docker requires standalone output.\n` +
    `// Add to your NextConfig object: output: "standalone"\n`;
  console.warn(
    `[ensure-standalone] Could not auto-insert into ${configPath}; added reminder comment.`
  );
  writeFileSync(configPath, fallback, "utf8");
  return { changed: true, path: configPath, mode: "comment" };
}

const invokedAsCli =
  Boolean(process.argv[1]) &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href;

if (invokedAsCli) {
  const appDir = process.argv[2]
    ? resolve(process.argv[2])
    : join(__dirname, "..", "..", "app");
  ensureStandalone(appDir);
}
