"use client";

import { Check, Copy } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type CopyableValueProps = {
  value: string;
  label: string;
  className?: string;
};

export function CopyableValue({ value, label, className }: CopyableValueProps) {
  const t = useTranslations("common");
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch (error) {
      console.error("[copyable-value] clipboard", error);
    }
  }

  return (
    <div className={cn("flex flex-col gap-[length:var(--space-2)]", className)}>
      <span className="text-[length:var(--text-xs)] font-medium text-[var(--fg-3)]">{label}</span>
      <div className="flex items-center gap-[length:var(--space-2)]">
        <code className="min-w-0 flex-1 truncate rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-2)] px-[length:var(--space-3)] py-[length:var(--space-2)] font-mono text-[length:var(--text-sm)] text-[var(--fg-1)]">
          {value}
        </code>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="h-9 shrink-0 gap-[length:var(--space-2)]"
          onClick={handleCopy}
          aria-label={copied ? t("copied") : t("copyLabel", { label })}
        >
          {copied ? (
            <Check className="size-4 text-[var(--accent)]" aria-hidden />
          ) : (
            <Copy className="size-4" aria-hidden />
          )}
          {copied ? t("copied") : t("copy")}
        </Button>
      </div>
    </div>
  );
}
