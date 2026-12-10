"use client";

import * as React from "react";
import { Check, ChevronDown, ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";

type Props = {
  formId: string;
  siteOrigin: string;
};

function buildEmbedSnippet(siteOrigin: string, formId: string): string {
  const origin = siteOrigin.replace(/\/$/, "") || window.location.origin;
  return `<script src="${origin}/forms/embed.js" defer></script>
<div class="ostrata-form-frame" data-form-id="${formId}"></div>

<!-- Optional: override design tokens
<style>
  .ostrata-form-frame {
    --of-font:       inherit;
    --of-color:      #111827;
    --of-bg:         #ffffff;
    --of-border:     #d1d5db;
    --of-radius:     0.5rem;
    --of-btn-bg:     #111827;
    --of-btn-color:  #ffffff;
    --of-btn-radius: 0.5rem;
  }
</style>
-->`;
}

export function WebFormShareSection({ formId, siteOrigin }: Props) {
  const t = useTranslations("configure.formsShare");
  const [expanded, setExpanded] = React.useState(false);
  const [copied, setCopied] = React.useState(false);
  const embedSnippet = buildEmbedSnippet(siteOrigin, formId);
  const panelId = `embed-code-${formId}`;

  async function copyEmbed() {
    try {
      await navigator.clipboard.writeText(embedSnippet);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section className="rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)]">
      <div className="flex items-center gap-[length:var(--space-2)] px-[length:var(--space-4)] py-[length:var(--space-3)]">
        <button
          type="button"
          className="flex min-w-0 flex-1 items-center gap-[length:var(--space-2)] text-left"
          aria-expanded={expanded}
          aria-controls={panelId}
          onClick={() => setExpanded((open) => !open)}
        >
          {expanded ? (
            <ChevronDown className="size-4 shrink-0 text-[var(--fg-3)]" aria-hidden />
          ) : (
            <ChevronRight className="size-4 shrink-0 text-[var(--fg-3)]" aria-hidden />
          )}
          <span className="text-[length:var(--text-sm)] font-medium text-[var(--fg-2)]">
            {t("embedCode")}
          </span>
        </button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="shrink-0"
          onClick={() => void copyEmbed()}
        >
          {copied ? (
            <>
              <Check className="mr-1 size-3.5" aria-hidden />
              {t("copied")}
            </>
          ) : (
            t("copy")
          )}
        </Button>
      </div>

      <div
        id={panelId}
        hidden={!expanded}
        className="border-t border-[var(--border-1)] px-[length:var(--space-4)] pb-[length:var(--space-4)] pt-[length:var(--space-3)]"
      >
        <p className="text-[length:var(--text-xs)] text-[var(--fg-3)]">{t("hint")}</p>
        <pre className="mt-[length:var(--space-3)] max-h-48 overflow-auto rounded-[length:var(--radius-sm)] bg-[var(--surface-0)] p-[length:var(--space-3)] text-[length:var(--text-xs)] text-[var(--fg-2)]">
          {embedSnippet}
        </pre>
      </div>
    </section>
  );
}
