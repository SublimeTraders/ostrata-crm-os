#!/usr/bin/env node
/**
 * Scan app/ (and optionally the whole repo) using overlay/leak-patterns.json.
 * Used by sync-upstream and CI.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const OSS_ROOT = resolve(__dirname, "..");
const appDir = join(OSS_ROOT, "app");
const leakPath = join(OSS_ROOT, "overlay", "leak-patterns.json");

function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === ".git" || name === ".next") continue;
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

const config = JSON.parse(readFileSync(leakPath, "utf8"));
const deny = config.deny || [];
const findings = [];

for (const rule of deny) {
  const re = new RegExp(rule.pattern, "g");
  const allowExact = new Set(rule.allow || []);
  for (const file of walk(appDir)) {
    const rel = relative(appDir, file).split(sep).join("/");
    let text;
    try {
      const raw = readFileSync(file);
      if (raw.includes(0)) continue;
      text = raw.toString("utf8");
    } catch {
      continue;
    }
    const lines = text.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(lines[i])) !== null) {
        if (allowExact.has(m[0])) continue;
        // Ignore scrub map / leak pattern definitions if they ever land under app/
        if (rel.includes("leak-patterns") || rel.includes("scrub.json")) continue;
        findings.push(`app/${rel}:${i + 1}  [${rule.id}] ${m[0]}`);
      }
    }
  }
}

if (findings.length) {
  console.error(`Leak scan failed with ${findings.length} match(es)`);
  console.error(findings.join("\n"));
  process.exit(1);
}
console.log("Leak scan clean");
