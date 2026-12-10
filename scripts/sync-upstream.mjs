#!/usr/bin/env node
/**
 * Sync Ostrata CRM OS `app/` from a private upstream tag/SHA.
 *
 * Usage:
 *   node scripts/sync-upstream.mjs --ref <tag-or-sha> [--private-repo <path>] [--skip-validate] [--allow-sha] [--skip-build]
 *
 * Pipeline (never copies the private working tree):
 *   1. Resolve ref (tag on main by default; raw SHA only with --allow-sha)
 *   2. git archive <ref> ostrata | tar extract to temp
 *   3. Clear app/, copy allowlisted paths from overlay/include.json
 *   4. Apply overlay/drop.json deletions
 *   5. Copy overlay/stubs/** over app/ (stubs win)
 *   6. Apply overlay/scrub.json text replacements
 *   7. Apply overlay/patches/*.patch (git apply --3way)
 *   8. Copy overlay/files/** into app/
 *  8.5 Ensure next.config has output: 'standalone' (overlay/post-sync)
 *   9. Rewrite app/package.json for OSS
 *  10. Write upstream.lock
 *  11. Leak-scan app/ with overlay/leak-patterns.json
 *  12. Unless --skip-validate: npm ci && npm test in app/
 *      (build is optional via --skip-build; default skips build for speed)
 *
 * Node built-ins only (fs, path, os, crypto, child_process).
 */

import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const OSS_ROOT = resolve(__dirname, "..");
const DEFAULT_PRIVATE_REPO = "/Users/logicalorange/Documents/Project OSTRATA/OSTRATA CRM";

const STRIPE_DEPS = new Set([
  "stripe",
  "@stripe/stripe-js",
  "@stripe/react-stripe-js",
]);

const SCRIPT_DROP_PATTERNS = [
  /^db:/,
  /^predeploy:/,
  /^telegram:/,
  /^grant:platform-admin$/,
];

const BINARY_EXTENSIONS = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".webp",
  ".ico",
  ".svg",
  ".woff",
  ".woff2",
  ".ttf",
  ".eot",
  ".otf",
  ".pdf",
  ".zip",
  ".gz",
  ".tgz",
  ".bz2",
  ".7z",
  ".mp3",
  ".mp4",
  ".webm",
  ".wav",
  ".ico",
  ".bin",
  ".exe",
  ".dll",
  ".so",
  ".dylib",
  ".node",
]);

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

function parseArgs(argv) {
  const args = {
    ref: null,
    privateRepo: DEFAULT_PRIVATE_REPO,
    skipValidate: false,
    allowSha: false,
    skipBuild: true, // default: test only for speed; pass --build to also build
  };

  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--ref") {
      args.ref = argv[++i];
    } else if (a === "--private-repo") {
      args.privateRepo = argv[++i];
    } else if (a === "--skip-validate") {
      args.skipValidate = true;
    } else if (a === "--allow-sha") {
      args.allowSha = true;
    } else if (a === "--skip-build") {
      args.skipBuild = true;
    } else if (a === "--build") {
      args.skipBuild = false;
    } else if (a === "--help" || a === "-h") {
      printUsage();
      process.exit(0);
    } else {
      fail(`Unknown argument: ${a}`);
    }
  }

  if (!args.ref) {
    printUsage();
    fail("Missing required --ref <tag-or-sha>");
  }

  args.privateRepo = resolve(expandHome(args.privateRepo));
  return args;
}

function printUsage() {
  console.error(`Usage: node scripts/sync-upstream.mjs --ref <tag-or-sha> [options]

Options:
  --private-repo <path>  Private monorepo path (default: ${DEFAULT_PRIVATE_REPO})
  --skip-validate        Skip npm ci / npm test after sync
  --allow-sha            Allow a raw commit SHA (bootstrap only)
  --skip-build           Skip npm run build (default)
  --build                Also run npm run build during validate
`);
}

function expandHome(p) {
  if (p.startsWith("~/")) return join(homedir(), p.slice(2));
  return p;
}

function fail(message, detail) {
  console.error(`error: ${message}`);
  if (detail) console.error(detail);
  process.exit(1);
}

function log(step, message) {
  console.log(`[sync ${step}] ${message}`);
}

// ---------------------------------------------------------------------------
// Git helpers
// ---------------------------------------------------------------------------

function git(cwd, args, opts = {}) {
  const result = spawnSync("git", args, {
    cwd,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    ...opts,
  });
  if (opts.allowFail) return result;
  if (result.error) fail(`git ${args.join(" ")} failed to start`, result.error.message);
  if (result.status !== 0) {
    fail(
      `git ${args.join(" ")} exited ${result.status}`,
      (result.stderr || result.stdout || "").trim()
    );
  }
  return result;
}

function gitOut(cwd, args) {
  return git(cwd, args).stdout.trim();
}

function isFullSha(ref) {
  return /^[0-9a-f]{40}$/i.test(ref) || /^[0-9a-f]{7,64}$/i.test(ref);
}

/**
 * Resolve --ref to a commit SHA. Prefer tags that are reachable from main.
 */
function resolveRef(privateRepo, ref, allowSha) {
  // Does the ref exist?
  const resolveResult = git(privateRepo, ["rev-parse", "--verify", `${ref}^{commit}`], {
    allowFail: true,
  });
  if (resolveResult.status !== 0) {
    fail(
      `Ref "${ref}" not found in private repo`,
      (resolveResult.stderr || "").trim() ||
        `Checked: git -C "${privateRepo}" rev-parse --verify ${ref}^{commit}`
    );
  }
  const commit = resolveResult.stdout.trim();

  // Is it a tag?
  const tagResult = git(privateRepo, ["show-ref", "--tags", "--verify", `refs/tags/${ref}`], {
    allowFail: true,
  });
  const isTag = tagResult.status === 0;

  if (isTag) {
    ensureReachableFromMain(privateRepo, commit, ref);
    log(1, `Resolved tag "${ref}" → ${commit}`);
    return { ref, commit, kind: "tag" };
  }

  if (allowSha && isFullSha(ref)) {
    // Normalize to full SHA
    const full = gitOut(privateRepo, ["rev-parse", "--verify", `${ref}^{commit}`]);
    ensureReachableFromMain(privateRepo, full, ref);
    log(1, `Resolved SHA "${ref}" → ${full} (--allow-sha)`);
    return { ref, commit: full, kind: "sha" };
  }

  // Maybe they passed a short SHA or branch without --allow-sha
  if (isFullSha(ref) || /^[0-9a-f]{7,}$/i.test(ref)) {
    fail(
      `Ref "${ref}" looks like a commit SHA. Pass --allow-sha for bootstrap, or use a tag.`,
      "Release syncs should pin an annotated/lightweight tag reachable from main."
    );
  }

  fail(
    `Ref "${ref}" is not a tag. Sync requires a tag pointing to a commit on main.`,
    "Create/push a tag, or pass --allow-sha with a commit SHA for one-off bootstrap."
  );
}

function ensureReachableFromMain(privateRepo, commit, label) {
  const candidates = ["main", "origin/main"];
  let base = null;
  for (const c of candidates) {
    const r = git(privateRepo, ["rev-parse", "--verify", c], { allowFail: true });
    if (r.status === 0) {
      base = c;
      break;
    }
  }
  if (!base) {
    fail(
      "Could not find main or origin/main in private repo",
      `Cannot verify that "${label}" is reachable from main.`
    );
  }

  const mergeBase = git(privateRepo, ["merge-base", "--is-ancestor", commit, base], {
    allowFail: true,
  });
  if (mergeBase.status !== 0) {
    fail(
      `Commit for "${label}" (${commit}) is not reachable from ${base}`,
      "Only sync commits that are on the main line of history."
    );
  }
}

// ---------------------------------------------------------------------------
// Archive extract
// ---------------------------------------------------------------------------

function archiveOstrata(privateRepo, ref, destDir) {
  log(2, `git archive ${ref} ostrata → temp extract`);
  mkdirSync(destDir, { recursive: true });

  const archive = spawnSync("git", ["-C", privateRepo, "archive", ref, "ostrata"], {
    encoding: "buffer",
    maxBuffer: 512 * 1024 * 1024,
  });
  if (archive.error) fail("git archive failed to start", archive.error.message);
  if (archive.status !== 0) {
    fail(
      `git archive ${ref} ostrata failed`,
      (archive.stderr?.toString?.() || "").trim() ||
        "Ensure the private repo has an ostrata/ directory at that ref."
    );
  }

  const tar = spawnSync("tar", ["-x", "-C", destDir], {
    input: archive.stdout,
    encoding: "buffer",
    maxBuffer: 512 * 1024 * 1024,
  });
  if (tar.error) fail("tar extract failed to start", tar.error.message);
  if (tar.status !== 0) {
    fail("tar extract of git archive failed", (tar.stderr?.toString?.() || "").trim());
  }

  const ostrataRoot = join(destDir, "ostrata");
  if (!existsSync(ostrataRoot)) {
    fail(
      "Archive did not contain ostrata/",
      `Expected ${ostrataRoot} after extracting git archive of "ostrata".`
    );
  }
  return ostrataRoot;
}

// ---------------------------------------------------------------------------
// Filesystem helpers
// ---------------------------------------------------------------------------

function rmrf(path) {
  if (existsSync(path)) rmSync(path, { recursive: true, force: true });
}

function ensureDir(path) {
  mkdirSync(path, { recursive: true });
}

function clearAppDir(appDir) {
  log(3, `Clearing ${appDir}`);
  ensureDir(appDir);
  for (const entry of readdirSync(appDir)) {
    rmrf(join(appDir, entry));
  }
  writeFileSync(
    join(appDir, ".gitkeep"),
    "# Generated by scripts/sync-upstream.mjs — do not edit by hand.\n# Re-run sync to refresh app/ from upstream.\n",
    "utf8"
  );
}

function copyPath(src, dest) {
  const st = statSync(src);
  ensureDir(dirname(dest));
  if (st.isDirectory()) {
    cpSync(src, dest, { recursive: true });
  } else {
    copyFileSync(src, dest);
  }
}

function walkFiles(root, { skipNodeModules = true } = {}) {
  const out = [];
  function walk(dir) {
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const ent of entries) {
      const full = join(dir, ent.name);
      if (ent.isDirectory()) {
        if (skipNodeModules && ent.name === "node_modules") continue;
        if (ent.name === ".git") continue;
        walk(full);
      } else if (ent.isFile()) {
        out.push(full);
      }
    }
  }
  if (existsSync(root)) walk(root);
  return out;
}

function looksBinary(filePath, sample) {
  const ext = filePath.includes(".") ? filePath.slice(filePath.lastIndexOf(".")).toLowerCase() : "";
  if (BINARY_EXTENSIONS.has(ext)) return true;
  // NUL byte → binary
  if (sample.includes("\0")) return true;
  return false;
}

function readJson(path) {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch (err) {
    fail(`Failed to read JSON: ${path}`, err.message);
  }
}

// ---------------------------------------------------------------------------
// Pipeline steps
// ---------------------------------------------------------------------------

function copyAllowlist(ostrataRoot, appDir, includePath) {
  const include = readJson(includePath);
  const dirs = include.directories || [];
  const files = include.files || [];

  log(3, `Copying ${dirs.length} dirs + ${files.length} files from allowlist`);

  for (const d of dirs) {
    const src = join(ostrataRoot, d);
    const dest = join(appDir, d);
    if (!existsSync(src)) {
      console.error(`warning: allowlisted directory missing upstream: ${d}`);
      continue;
    }
    copyPath(src, dest);
  }

  for (const f of files) {
    const src = join(ostrataRoot, f);
    const dest = join(appDir, f);
    if (!existsSync(src)) {
      console.error(`warning: allowlisted file missing upstream: ${f}`);
      continue;
    }
    copyPath(src, dest);
  }
}

function applyDrop(appDir, dropPath) {
  const drop = readJson(dropPath);
  const paths = drop.paths || [];
  log(4, `Dropping ${paths.length} paths`);

  for (const p of paths) {
    const rel = p.replace(/\/$/, "");
    const target = join(appDir, rel);
    if (!existsSync(target)) {
      // Soft: path may already be absent after allowlist trim
      continue;
    }
    // Safety: stay under appDir
    const resolved = resolve(target);
    if (!resolved.startsWith(resolve(appDir) + sep) && resolved !== resolve(appDir)) {
      fail(`drop.json path escapes app/: ${p}`);
    }
    rmrf(resolved);
  }
}

function copyTreeOverlay(srcRoot, destRoot, label) {
  if (!existsSync(srcRoot)) {
    log(label, `No ${srcRoot} — skipping`);
    return;
  }
  const files = walkFiles(srcRoot, { skipNodeModules: false });
  log(label, `Copying ${files.length} file(s) from ${relative(OSS_ROOT, srcRoot)}`);
  for (const src of files) {
    const rel = relative(srcRoot, src);
    const dest = join(destRoot, rel);
    ensureDir(dirname(dest));
    copyFileSync(src, dest);
  }
}

function applyScrub(appDir, scrubPath) {
  const scrub = readJson(scrubPath);
  const replacements = scrub.replacements || [];
  if (replacements.length === 0) {
    log(6, "No scrub replacements");
    return;
  }

  log(6, `Scrubbing with ${replacements.length} replacement(s)`);
  let filesTouched = 0;
  let totalHits = 0;

  for (const file of walkFiles(appDir)) {
    let raw;
    try {
      raw = readFileSync(file);
    } catch {
      continue;
    }
    // Skip likely-binary without decoding whole file as utf8 lossily
    if (raw.includes(0)) continue;
    const sample = raw.subarray(0, Math.min(raw.length, 8000)).toString("utf8");
    if (looksBinary(file, sample)) continue;

    let text = raw.toString("utf8");
    let changed = false;
    for (const { find, replace } of replacements) {
      if (!find) continue;
      if (!text.includes(find)) continue;
      const parts = text.split(find);
      totalHits += parts.length - 1;
      text = parts.join(replace ?? "");
      changed = true;
    }
    if (changed) {
      writeFileSync(file, text, "utf8");
      filesTouched++;
    }
  }
  log(6, `Scrubbed ${totalHits} hit(s) across ${filesTouched} file(s)`);
}

function applyPatches(appDir, patchesDir) {
  if (!existsSync(patchesDir)) {
    log(7, "No patches directory — skipping");
    return;
  }
  const patches = readdirSync(patchesDir)
    .filter((f) => f.endsWith(".patch"))
    .sort();

  if (patches.length === 0) {
    log(7, "No .patch files — skipping");
    return;
  }

  log(7, `Applying ${patches.length} patch(es)`);
  for (const name of patches) {
    const patchFile = join(patchesDir, name);
    // Prefer applying with --directory=app from OSS root so paths in patches
    // can be relative to the app root (a/… or plain paths under app/).
    const result = spawnSync(
      "git",
      ["apply", "--3way", `--directory=${relative(OSS_ROOT, appDir) || "app"}`, patchFile],
      {
        cwd: OSS_ROOT,
        encoding: "utf8",
      }
    );
    if (result.status !== 0) {
      // Fallback: apply from inside app/ (patch paths relative to app)
      const fallback = spawnSync("git", ["apply", "--3way", patchFile], {
        cwd: appDir,
        encoding: "utf8",
      });
      if (fallback.status !== 0) {
        fail(
          `Patch conflict applying ${name}`,
          [
            "First attempt (OSS root, --directory=app):",
            (result.stderr || result.stdout || "").trim(),
            "Fallback (cwd=app/):",
            (fallback.stderr || fallback.stdout || "").trim(),
          ].join("\n")
        );
      }
    }
    log(7, `Applied ${name}`);
  }
}

function rewritePackageJson(appDir) {
  const pkgPath = join(appDir, "package.json");
  if (!existsSync(pkgPath)) {
    fail("app/package.json missing after allowlist copy — cannot rewrite");
  }

  const pkg = readJson(pkgPath);
  pkg.name = "ostrata-crm-os";
  pkg.private = false;
  pkg.license = "AGPL-3.0-only";

  for (const section of ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"]) {
    if (!pkg[section] || typeof pkg[section] !== "object") continue;
    for (const dep of STRIPE_DEPS) {
      if (dep in pkg[section]) {
        delete pkg[section][dep];
        log(9, `Removed dependency ${dep} from ${section}`);
      }
    }
  }

  if (pkg.scripts && typeof pkg.scripts === "object") {
    for (const key of Object.keys(pkg.scripts)) {
      if (SCRIPT_DROP_PATTERNS.some((re) => re.test(key))) {
        delete pkg.scripts[key];
        log(9, `Removed script ${key}`);
      }
    }
  } else {
    pkg.scripts = {};
  }

  // OSS helpers live at repo-root scripts/; app scripts point upward.
  pkg.scripts["oss:bootstrap"] = "node ../scripts/install.mjs";
  pkg.scripts["oss:health"] = "node ../scripts/ostrata-cli.mjs health";

  writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`, "utf8");
  log(9, "Rewrote app/package.json for OSS");
}

function writeUpstreamLock(ossRoot, { ref, commit, version = "0.1.0" }) {
  const lock = {
    ref,
    commit,
    syncedAt: new Date().toISOString(),
    version,
  };
  const path = join(ossRoot, "upstream.lock");
  writeFileSync(path, `${JSON.stringify(lock, null, 2)}\n`, "utf8");
  log(10, `Wrote upstream.lock (${ref} → ${commit})`);
}

function pathMatchesAllowFile(relPosix, allowFiles) {
  if (!allowFiles || allowFiles.length === 0) return false;
  for (const a of allowFiles) {
    const norm = a.replace(/\\/g, "/");
    if (norm.endsWith("/")) {
      if (relPosix === norm.slice(0, -1) || relPosix.startsWith(norm)) return true;
    } else if (relPosix === norm || relPosix.endsWith(`/${norm}`)) {
      return true;
    }
  }
  return false;
}

function leakScan(appDir, ossRoot, leakPath) {
  const config = readJson(leakPath);
  const deny = config.deny || [];
  log(11, `Leak scan: ${deny.length} deny pattern(s)`);

  const findings = [];

  for (const rule of deny) {
    let re;
    try {
      re = new RegExp(rule.pattern, "g");
    } catch (err) {
      fail(`Invalid leak pattern ${rule.id}: ${rule.pattern}`, err.message);
    }

    const allowExact = new Set(rule.allow || []);
    const pathPrefixes = (rule.paths || []).map((p) => p.replace(/\\/g, "/"));
    const allowFiles = rule.allowFiles || [];

    // Special-case ostrata.io: only allow at OSS-root README.md / docs/**,
    // never inside app/ (per sync plan). When scanning app/, always deny.
    const isOstrataIo = rule.id === "ostrata-io-domain";

    for (const file of walkFiles(appDir)) {
      const relFromApp = relative(appDir, file).split(sep).join("/");
      const relFromOss = relative(ossRoot, file).split(sep).join("/");

      if (pathPrefixes.length > 0 && !isOstrataIo) {
        const hitPrefix = pathPrefixes.some(
          (p) =>
            relFromApp === p.replace(/\/$/, "") ||
            relFromApp.startsWith(p) ||
            relFromOss.startsWith(p) ||
            `app/${relFromApp}`.startsWith(p)
        );
        if (!hitPrefix) continue;
      }

      // Allowlist files are OSS-root paths (README.md, docs/) — never under app/
      if (!isOstrataIo && pathMatchesAllowFile(relFromOss, allowFiles)) continue;
      if (isOstrataIo) {
        // App tree must not contain ostrata.io at all
      }

      let text;
      try {
        const raw = readFileSync(file);
        if (raw.includes(0)) continue;
        text = raw.toString("utf8");
      } catch {
        continue;
      }
      if (looksBinary(file, text.slice(0, 8000))) continue;

      const lines = text.split(/\r?\n/);
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        re.lastIndex = 0;
        let m;
        while ((m = re.exec(line)) !== null) {
          const matched = m[0];
          if (allowExact.has(matched)) continue;
          findings.push({
            id: rule.id,
            file: `app/${relFromApp}`,
            line: i + 1,
            match: matched,
            description: rule.description || rule.id,
          });
        }
      }
    }
  }

  // Also scan OSS-root README/docs for patterns that are NOT allowlisted there
  // (ostrata.io is allowed in those paths; other secrets are not).
  // The plan says: allow ostrata.io only in README.md or docs/** at OSS root.
  // We do not fail on ostrata.io outside app/; we only scanned app/ above.

  if (findings.length > 0) {
    const detail = findings
      .map((f) => `  ${f.file}:${f.line}  [${f.id}] ${f.match}`)
      .join("\n");
    fail(`Leak scan failed with ${findings.length} match(es)`, detail);
  }
  log(11, "Leak scan clean");
}

function runValidate(appDir, { skipBuild }) {
  log(12, "npm ci");
  let r = spawnSync("npm", ["ci"], {
    cwd: appDir,
    encoding: "utf8",
    stdio: "inherit",
    shell: process.platform === "win32",
  });
  if (r.status !== 0) fail(`npm ci failed with exit ${r.status}`);

  log(12, "npm test");
  r = spawnSync("npm", ["test"], {
    cwd: appDir,
    encoding: "utf8",
    stdio: "inherit",
    shell: process.platform === "win32",
  });
  if (r.status !== 0) fail(`npm test failed with exit ${r.status}`);

  // Optional: npm run build (enable with --build). Default skips for speed.
  if (!skipBuild) {
    log(12, "npm run build");
    r = spawnSync("npm", ["run", "build"], {
      cwd: appDir,
      encoding: "utf8",
      stdio: "inherit",
      shell: process.platform === "win32",
    });
    if (r.status !== 0) fail(`npm run build failed with exit ${r.status}`);
  } else {
    log(12, "Skipping build (default; pass --build to enable)");
  }
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const overlayDir = join(OSS_ROOT, "overlay");
  const appDir = join(OSS_ROOT, "app");

  if (!existsSync(args.privateRepo)) {
    fail(`Private repo not found: ${args.privateRepo}`);
  }
  if (!existsSync(join(args.privateRepo, ".git"))) {
    fail(`Not a git repo: ${args.privateRepo}`);
  }
  for (const f of ["include.json", "drop.json", "scrub.json", "leak-patterns.json"]) {
    if (!existsSync(join(overlayDir, f))) {
      fail(`Missing overlay/${f}`);
    }
  }

  console.log(`OSS root:      ${OSS_ROOT}`);
  console.log(`Private repo: ${args.privateRepo}`);
  console.log(`Ref:           ${args.ref}`);

  const resolved = resolveRef(args.privateRepo, args.ref, args.allowSha);

  const tmpBase = mkdtempSync(join(tmpdir(), "ostrata-sync-"));
  try {
    const ostrataRoot = archiveOstrata(args.privateRepo, resolved.ref, tmpBase);

    clearAppDir(appDir);
    copyAllowlist(ostrataRoot, appDir, join(overlayDir, "include.json"));
    applyDrop(appDir, join(overlayDir, "drop.json"));
    copyTreeOverlay(join(overlayDir, "stubs"), appDir, 5);
    applyScrub(appDir, join(overlayDir, "scrub.json"));
    applyPatches(appDir, join(overlayDir, "patches"));
    copyTreeOverlay(join(overlayDir, "files"), appDir, 8);
    {
      const ensurePath = join(overlayDir, "post-sync", "ensure-standalone.mjs");
      if (existsSync(ensurePath)) {
        log("8.5", "Ensure next.config output: standalone");
        const mod = await import(pathToFileURL(ensurePath).href);
        if (typeof mod.ensureStandalone === "function") {
          mod.ensureStandalone(appDir);
        }
      }
      const gatesPath = join(overlayDir, "post-sync", "neutralize-remaining-gates.mjs");
      if (existsSync(gatesPath)) {
        log("8.6", "Neutralize remaining seat/billing gates");
        const mod = await import(pathToFileURL(gatesPath).href);
        if (typeof mod.neutralizeRemainingGates === "function") {
          mod.neutralizeRemainingGates(appDir);
        }
      }
    }
    rewritePackageJson(appDir);
    writeUpstreamLock(OSS_ROOT, {
      ref: resolved.ref,
      commit: resolved.commit,
      version: "0.1.0",
    });
    // Re-assert .gitkeep after pipeline (clear already wrote it; ensure still present)
    if (!existsSync(join(appDir, ".gitkeep"))) {
      writeFileSync(
        join(appDir, ".gitkeep"),
        "# Generated by scripts/sync-upstream.mjs — do not edit by hand.\n# Re-run sync to refresh app/ from upstream.\n",
        "utf8"
      );
    }

    leakScan(appDir, OSS_ROOT, join(overlayDir, "leak-patterns.json"));

    if (args.skipValidate) {
      log(12, "Skipping validate (--skip-validate)");
    } else {
      runValidate(appDir, { skipBuild: args.skipBuild });
    }

    console.log("\nSync complete.");
    console.log(`  ref:    ${resolved.ref}`);
    console.log(`  commit: ${resolved.commit}`);
    console.log(`  app/:   ${appDir}`);
  } finally {
    rmrf(tmpBase);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
