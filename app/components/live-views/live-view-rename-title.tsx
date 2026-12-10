"use client";

import { Pencil } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { renameLiveViewAction } from "@/app/[locale]/dashboard/views/actions";
import { ThreadRenameField } from "@/components/operations/thread-rename-field";
import { cn } from "@/lib/utils";

type Props = {
  viewId: string;
  title: string;
  canRename: boolean;
  variant: "list" | "header";
  href?: string;
  onRenamed?: (title: string) => void;
};

export function LiveViewRenameTitle({
  viewId,
  title,
  canRename,
  variant,
  href,
  onRenamed,
}: Props) {
  const router = useRouter();
  const [currentTitle, setCurrentTitle] = useState(title);
  const [isRenaming, setIsRenaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [prevTitle, setPrevTitle] = useState(title);
  if (!isRenaming && title !== prevTitle) {
    setPrevTitle(title);
    if (currentTitle !== title) setCurrentTitle(title);
  }

  async function handleCommit(nextTitle: string) {
    const trimmed = nextTitle.trim();
    if (!trimmed || trimmed === currentTitle) {
      setIsRenaming(false);
      setError(null);
      return;
    }

    const result = await renameLiveViewAction(viewId, trimmed);
    if (!result.ok) {
      setError(result.error);
      return;
    }

    setCurrentTitle(result.title);
    setIsRenaming(false);
    setError(null);
    onRenamed?.(result.title);
    router.refresh();
  }

  if (isRenaming) {
    return (
      <div className={variant === "header" ? "min-w-0 flex-1" : "min-w-0 flex-1"}>
        <ThreadRenameField
          value={currentTitle}
          placeholder="View name"
          aria-label="Live view name"
          onCommit={(next) => void handleCommit(next)}
          onCancel={() => {
            setIsRenaming(false);
            setError(null);
          }}
        />
        {error ? (
          <p className="mt-[length:var(--space-1)] text-[length:var(--text-2xs)] text-[var(--danger)]">
            {error}
          </p>
        ) : null}
      </div>
    );
  }

  if (variant === "list") {
    return (
      <div className="flex min-w-0 items-center gap-[length:var(--space-1)]">
        {href ? (
          <Link
            href={href}
            className="block min-w-0 flex-1 truncate font-medium text-[var(--fg-1)] hover:text-[var(--accent)]"
            title={currentTitle}
          >
            {currentTitle}
          </Link>
        ) : (
          <span className="block min-w-0 flex-1 truncate font-medium text-[var(--fg-1)]" title={currentTitle}>
            {currentTitle}
          </span>
        )}
        {canRename ? (
          <button
            type="button"
            className="shrink-0 rounded-[var(--radius-sm)] p-1 text-[var(--fg-3)] hover:bg-[var(--surface-3)] hover:text-[var(--fg-1)]"
            aria-label="Rename view"
            title="Rename view"
            onClick={() => setIsRenaming(true)}
          >
            <Pencil className="size-3.5" strokeWidth={1.75} />
          </button>
        ) : null}
      </div>
    );
  }

  return (
    <div className="flex min-w-0 items-center gap-[length:var(--space-2)]">
      <h1
        className={cn(
          "min-w-0 flex-1 truncate text-[length:var(--text-md)] font-semibold text-[var(--fg-1)]",
          canRename && "cursor-default",
        )}
        title={currentTitle}
      >
        {currentTitle}
      </h1>
      {canRename ? (
        <button
          type="button"
          className="shrink-0 rounded-[var(--radius-sm)] p-1 text-[var(--fg-3)] hover:bg-[var(--surface-3)] hover:text-[var(--fg-1)]"
          aria-label="Rename view"
          title="Rename view"
          onClick={() => setIsRenaming(true)}
        >
          <Pencil className="size-3.5" strokeWidth={1.75} />
        </button>
      ) : null}
    </div>
  );
}
