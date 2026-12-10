import { readFileSync } from "node:fs";
import { join } from "node:path";

import { OSTRATA_EDITION } from "@/lib/edition";

const DEFAULT_SOURCE_CODE_URL =
  "https://github.com/SublimeTraders/ostrata-crm-os";

function readPackageVersion(): string {
  try {
    const raw = readFileSync(join(process.cwd(), "package.json"), "utf8");
    const pkg = JSON.parse(raw) as { version?: string };
    return pkg.version?.trim() || "0.0.0";
  } catch {
    return process.env.npm_package_version?.trim() || "0.0.0";
  }
}

/**
 * AGPL source offer / attribution page for self-hosted Ostrata CRM OS.
 */
export default function AboutPage() {
  const version = readPackageVersion();
  const sourceUrl =
    process.env.SOURCE_CODE_URL?.trim() || DEFAULT_SOURCE_CODE_URL;
  const hostedUrl = process.env.HOSTED_CRM_URL?.trim() || "";

  return (
    <section
      className="flex flex-1 flex-col items-center justify-center px-[length:var(--space-6)] py-[length:var(--space-14)] sm:px-[length:var(--space-10)]"
      aria-labelledby="about-title"
    >
      <div className="w-full max-w-[min(36rem,100%)]">
        <header className="mb-[length:var(--space-10)] text-center">
          <p className="mb-[length:var(--space-3)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[length:var(--text-2xs)] text-[var(--fg-3)]">
            Ostrata CRM OS
          </p>
          <h1
            id="about-title"
            className="text-[length:var(--text-3xl)] font-semibold leading-[var(--lh-snug)] tracking-[var(--tracking-snug)] text-foreground"
          >
            About this instance
          </h1>
          <p className="mt-[length:var(--space-3)] text-[length:var(--text-sm)] text-[var(--fg-2)]">
            Open-source self-hosted CRM. Edition: {OSTRATA_EDITION}.
          </p>
        </header>

        <dl className="flex flex-col gap-[length:var(--space-5)] text-[length:var(--text-sm)] text-[var(--fg-1)]">
          <div>
            <dt className="font-medium text-[var(--fg-3)]">Version</dt>
            <dd className="mt-[length:var(--space-1)] font-mono">{version}</dd>
          </div>
          <div>
            <dt className="font-medium text-[var(--fg-3)]">License</dt>
            <dd className="mt-[length:var(--space-1)]">
              GNU Affero General Public License v3.0 (AGPL-3.0)
            </dd>
          </div>
          <div>
            <dt className="font-medium text-[var(--fg-3)]">Corresponding source</dt>
            <dd className="mt-[length:var(--space-1)] break-all">
              <a
                href={sourceUrl}
                className="text-foreground underline underline-offset-4 hover:opacity-80"
                rel="noopener noreferrer"
                target="_blank"
              >
                {sourceUrl}
              </a>
            </dd>
          </div>
          {hostedUrl ? (
            <div>
              <dt className="font-medium text-[var(--fg-3)]">Hosted Ostrata</dt>
              <dd className="mt-[length:var(--space-1)]">
                Prefer managed hosting?{" "}
                <a
                  href={hostedUrl}
                  className="text-foreground underline underline-offset-4 hover:opacity-80"
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  {hostedUrl.replace(/^https?:\/\//, "")}
                </a>
              </dd>
            </div>
          ) : null}
        </dl>

        <p className="mt-[length:var(--space-10)] text-center text-[length:var(--text-xs)] text-[var(--fg-3)]">
          Copyright Ostrata / ASC Digital. Ostrata name and logo are trademarks —
          see TRADEMARKS.md in the source repository.
        </p>
      </div>
    </section>
  );
}
