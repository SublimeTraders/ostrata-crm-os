/**
 * Surgical text transforms applied after stubs/files.
 * Fails loudly if expected markers are missing (upstream drift).
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";

/**
 * @param {string} appDir
 */
export function neutralizeRemainingGates(appDir) {
  patch(
    join(appDir, "lib/workspace/seats.ts"),
    "GUEST_RECORD_LIST_LIMIT = 25",
    "GUEST_RECORD_LIST_LIMIT = Number.MAX_SAFE_INTEGER",
  );

  patch(
    join(appDir, "lib/workspace/member-permissions.ts"),
    `async function organizationBillingLocksAccess(
  supabase: SupabaseClient,
  organizationId: string,
): Promise<boolean> {
  const { data, error } = await supabase
    .from("organizations")
    .select("billing_status")
    .eq("id", organizationId)
    .maybeSingle();
  if (error) {
    console.error("[member-permissions] billing_status", error);
    return false;
  }
  return isBillingAccessLocked((data?.billing_status as OrgBillingStatus) ?? null);
}`,
    `async function organizationBillingLocksAccess(
  _supabase: SupabaseClient,
  _organizationId: string,
): Promise<boolean> {
  // Ostrata CRM OS: never lock product access for billing status.
  return false;
}`,
  );

  // Onboarding: skip /onboarding/plans after workspace create.
  const redirectPath = join(appDir, "lib/auth/post-create-redirect.ts");
  if (existsSync(redirectPath)) {
    const src = readFileSync(redirectPath, "utf8");
    if (!src.includes("onboarding/plans")) {
      throw new Error(
        `post-sync: expected "onboarding/plans" in lib/auth/post-create-redirect.ts (upstream drift)`,
      );
    }
    const next = src.replace(
      /["'`]\/?\$\{?locale\}?\/onboarding\/plans["'`]|\/onboarding\/plans/g,
      (match) => {
        if (match.includes("onboarding/plans")) {
          return match.replace("onboarding/plans", "dashboard");
        }
        return match;
      },
    );
    // More reliable: if file exports resolvePostCreateRedirect, force dashboard
    if (src.includes("resolvePostCreateRedirect")) {
      writeFileSync(
        redirectPath,
        `/** Ostrata CRM OS — skip commercial plan picker after workspace create. */
export function resolvePostCreateRedirect(input: {
  locale: string;
  organizationId?: string;
  hasPricingCart?: boolean;
}): string {
  const locale = input.locale || "en";
  return \`/\${locale}/dashboard\`;
}
`,
        "utf8",
      );
    } else {
      writeFileSync(redirectPath, next, "utf8");
    }
  }

  // Security headers: ensure next.config exports headers helpers if missing —
  // handled by ensure-standalone + optional headers file.
}

function patch(filePath, find, replace) {
  if (!existsSync(filePath)) {
    throw new Error(`post-sync: missing file ${filePath}`);
  }
  const src = readFileSync(filePath, "utf8");
  if (!src.includes(find)) {
    throw new Error(
      `post-sync: marker not found in ${filePath}\nExpected snippet:\n${find.slice(0, 200)}…`,
    );
  }
  if (src.includes(replace) && find !== replace) {
    return; // already applied
  }
  writeFileSync(filePath, src.replace(find, replace), "utf8");
}

// Allow running directly for debugging
if (import.meta.url === `file://${process.argv[1]}`) {
  const appDir = process.argv[2];
  if (!appDir) {
    console.error("Usage: node neutralize-remaining-gates.mjs <appDir>");
    process.exit(1);
  }
  neutralizeRemainingGates(appDir);
  console.log("ok");
}
