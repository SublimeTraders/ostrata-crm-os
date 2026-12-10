"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import {
  revertPlatformAiPromptSectionAction,
  savePlatformAiPromptSectionAction,
} from "@/app/[locale]/admin/ai-prompts/actions";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import type { PlatformAiPromptSection } from "@/lib/ai/platform-ai-prompts";
import { cn } from "@/lib/utils";

type Props = {
  sections: PlatformAiPromptSection[];
};

export function PlatformAiPromptsEditor({ sections: initial }: Props) {
  const router = useRouter();
  const [activeKey, setActiveKey] = useState(initial[0]?.key ?? "base");
  const [drafts, setDrafts] = useState<Record<string, string>>(() =>
    Object.fromEntries(initial.map((s) => [s.key, s.content])),
  );
  const [customFlags, setCustomFlags] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(initial.map((s) => [s.key, s.isCustom])),
  );
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const active = initial.find((s) => s.key === activeKey) ?? initial[0];
  if (!active) return null;

  const draft = drafts[active.key] ?? active.content;

  return (
    <div className="space-y-[length:var(--space-5)]">
      <div className="flex flex-wrap gap-2 border-b border-[var(--border-1)]" role="tablist">
        {initial.map((section) => (
          <button
            key={section.key}
            type="button"
            role="tab"
            aria-selected={section.key === activeKey}
            className={cn(
              "-mb-px border-b-2 px-3 py-2 text-[length:var(--text-sm)] font-medium",
              section.key === activeKey
                ? "border-[var(--accent)] text-[var(--fg-1)]"
                : "border-transparent text-[var(--fg-3)] hover:text-[var(--fg-2)]",
            )}
            onClick={() => {
              setActiveKey(section.key);
              setMessage(null);
            }}
          >
            {section.key === "base"
              ? "Base"
              : section.key === "response_format"
                ? "Response"
                : section.key === "search_rules"
                  ? "Search"
                  : "Behavior"}
            {customFlags[section.key] ? (
              <span className="ml-1 text-[length:var(--text-2xs)] text-[var(--accent)]">●</span>
            ) : null}
          </button>
        ))}
      </div>

      <section className="space-y-[length:var(--space-4)] rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] p-[length:var(--space-5)]">
        <div>
          <h2 className="text-[length:var(--text-lg)] font-semibold text-[var(--fg-1)]">
            {active.key === "base"
              ? "Base instructions"
              : active.key === "response_format"
                ? "Response format"
                : active.key === "search_rules"
                  ? "Search rules"
                  : "Behavior rules"}
          </h2>
          <p className="mt-1 text-[length:var(--text-sm)] text-[var(--fg-3)]">
            {active.key === "base"
              ? "Plan → Skill → Learn → Execute, tool strategy, and data-efficiency rules for the agent runner."
              : active.key === "response_format"
                ? "How Pilot formats replies (markdown, length, reply language)."
                : active.key === "search_rules"
                  ? "CRM search / count / dossier rules for Operations Pilot turns. English tool rules (platform default)."
                  : "Thread memory, Gmail/Drive exceptions, dates, and general Pilot behavior."}
          </p>
          <p className="mt-2 text-[length:var(--text-xs)] text-[var(--fg-3)]">
            {customFlags[active.key]
              ? "Custom override active — saved text replaces the code default."
              : "Using code default — save to create a platform override."}
          </p>
        </div>

        <div className="space-y-2">
          <Label htmlFor={`prompt-${active.key}`}>Prompt text</Label>
          <textarea
            id={`prompt-${active.key}`}
            value={draft}
            rows={22}
            maxLength={50000}
            disabled={pending}
            className="w-full rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-2)] px-3 py-2 font-mono text-[length:var(--text-xs)] leading-relaxed text-[var(--fg-1)]"
            onChange={(e) =>
              setDrafts((prev) => ({ ...prev, [active.key]: e.target.value }))
            }
          />
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            disabled={pending}
            onClick={() => {
              startTransition(async () => {
                const result = await savePlatformAiPromptSectionAction({
                  key: active.key,
                  content: draft,
                });
                if (result.ok) {
                  setCustomFlags((prev) => ({
                    ...prev,
                    [active.key]: draft.trim().length > 0 && draft.trim() !== active.codeDefault.trim(),
                  }));
                  setMessage("Saved.");
                  router.refresh();
                } else {
                  setMessage(result.error);
                }
              });
            }}
          >
            Save section
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={pending || !customFlags[active.key]}
            onClick={() => {
              startTransition(async () => {
                const result = await revertPlatformAiPromptSectionAction(active.key);
                if (result.ok) {
                  setDrafts((prev) => ({
                    ...prev,
                    [active.key]: active.codeDefault,
                  }));
                  setCustomFlags((prev) => ({ ...prev, [active.key]: false }));
                  setMessage("Reverted to code default.");
                  router.refresh();
                } else {
                  setMessage(result.error);
                }
              });
            }}
          >
            Revert to code default
          </Button>
        </div>

        {message ? (
          <p className="text-[length:var(--text-sm)] text-[var(--fg-3)]" role="status">
            {message}
          </p>
        ) : null}
      </section>
    </div>
  );
}
