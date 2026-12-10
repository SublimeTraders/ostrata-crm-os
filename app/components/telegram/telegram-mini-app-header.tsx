import Link from "next/link";
import { ChevronLeft } from "lucide-react";

import { WorkspaceAvatar } from "@/components/workspace/workspace-branding";

type TelegramMiniAppHeaderProps = {
  eyebrow: string;
  title?: string | null;
  workspaceName?: string | null;
  workspaceAvatarUrl?: string | null;
  hint?: string;
  backHref?: string;
  children?: React.ReactNode;
};

export function TelegramMiniAppHeader({
  eyebrow,
  title,
  workspaceName,
  workspaceAvatarUrl,
  hint,
  backHref,
  children,
}: TelegramMiniAppHeaderProps) {
  return (
    <header className="operations-sidebar-header telegram-mini-app-header">
      <div className="app-shell-sidebar-title-row">
        {backHref ? (
          <Link href={backHref} className="telegram-mini-app-back" aria-label="Back">
            <ChevronLeft className="size-4" strokeWidth={1.75} aria-hidden />
          </Link>
        ) : null}
        <p className="operations-sidebar-eyebrow">{eyebrow}</p>
      </div>
      {title ? (
        <p className="operations-sidebar-workspace" title={title}>
          {title}
        </p>
      ) : workspaceName ? (
        <div
          className="operations-sidebar-workspace flex min-w-0 items-center gap-[length:var(--space-2)]"
          title={workspaceName}
        >
          <WorkspaceAvatar name={workspaceName} imageUrl={workspaceAvatarUrl} size="sm" />
          <p className="truncate">{workspaceName}</p>
        </div>
      ) : null}
      {hint ? <p className="telegram-mini-app-hint">{hint}</p> : null}
      {children}
    </header>
  );
}
