"use client";

import { useMemo, useState, useTransition } from "react";

import { broadcastPlatformNotificationsAction } from "@/app/[locale]/admin/notifications/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export type AdminNotificationOrgOption = {
  id: string;
  name: string;
};

type Props = {
  organizations: AdminNotificationOrgOption[];
};

export function PlatformNotificationCenterPanel({ organizations }: Props) {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [linkText, setLinkText] = useState("");
  const [target, setTarget] = useState<"all" | "selected">("all");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const selectedList = useMemo(() => [...selected], [selected]);

  return (
    <div className="space-y-6">
      <div className="space-y-3 rounded-md border border-[var(--border-2)] bg-[var(--bg-1)] p-4">
        <div className="space-y-1.5">
          <Label htmlFor="notif-title">Title</Label>
          <Input
            id="notif-title"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Platform announcement"
            maxLength={160}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="notif-body">Message</Label>
          <textarea
            id="notif-body"
            value={body}
            onChange={(event) => setBody(event.target.value)}
            placeholder="Shown in the workspace notification bell"
            rows={4}
            maxLength={2000}
            className="flex min-h-[80px] w-full rounded-md border border-[var(--border-2)] bg-[var(--bg-1)] px-3 py-2 text-sm text-[var(--fg-1)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="notif-link">Link</Label>
          <Input
            id="notif-link"
            type="text"
            value={linkUrl}
            onChange={(event) => setLinkUrl(event.target.value)}
            placeholder="https://… or /dashboard/…"
            maxLength={2000}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="notif-link-text">Link text</Label>
          <Input
            id="notif-link-text"
            value={linkText}
            onChange={(event) => setLinkText(event.target.value)}
            placeholder="Optional label shown on the link"
            maxLength={120}
            disabled={!linkUrl.trim()}
          />
        </div>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-[var(--fg-2)]">Audience</legend>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="radio"
              name="target"
              checked={target === "all"}
              onChange={() => setTarget("all")}
            />
            All active workspaces
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="radio"
              name="target"
              checked={target === "selected"}
              onChange={() => setTarget("selected")}
            />
            Selected workspaces
          </label>
        </fieldset>

        {target === "selected" ? (
          <div className="max-h-56 space-y-1 overflow-y-auto rounded border border-[var(--border-2)] p-2">
            {organizations.map((org) => {
              const checked = selected.has(org.id);
              return (
                <label key={org.id} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => {
                      setSelected((prev) => {
                        const next = new Set(prev);
                        if (next.has(org.id)) next.delete(org.id);
                        else next.add(org.id);
                        return next;
                      });
                    }}
                  />
                  {org.name}
                </label>
              );
            })}
          </div>
        ) : null}

        <Button
          type="button"
          disabled={pending || !title.trim()}
          onClick={() => {
            setMessage(null);
            setError(null);
            startTransition(async () => {
              const result = await broadcastPlatformNotificationsAction({
                title,
                body,
                linkUrl,
                linkText,
                target,
                organizationIds: selectedList,
              });
              if (!result.ok) {
                setError(result.error);
                return;
              }
              setMessage(
                `Sent to ${result.recipients} member(s) across ${result.organizations} workspace(s).`,
              );
              setTitle("");
              setBody("");
              setLinkUrl("");
              setLinkText("");
            });
          }}
        >
          {pending ? "Sending…" : "Send notification"}
        </Button>

        {error ? <p className="text-sm text-[var(--danger)]">{error}</p> : null}
        {message ? <p className="text-sm text-[var(--fg-3)]">{message}</p> : null}
      </div>
    </div>
  );
}
