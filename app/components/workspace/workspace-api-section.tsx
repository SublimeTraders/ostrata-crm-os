"use client";

import { BookOpen, Copy, Plus } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import * as React from "react";

import {
  ADMIN_TABLE_FRAME,
  ADMIN_TOOLBAR_ACTION_BUTTON,
} from "@/components/admin/admin-table-styles";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { API_V1_BASE_PATH } from "@/lib/api/v1/catalog";
import { API_DOCS_PUBLIC_PATH } from "@/lib/api/v1/docs-content";
import { formatSchemaDate } from "@/lib/workspace/format-schema-date";
import type { PermissionProfileListItem } from "@/lib/workspace/permission-profile-service";
import type { WorkspaceApiKeyListItem } from "@/lib/workspace/workspace-api-keys";
import { cn } from "@/lib/utils";

import {
  createApiKeyAction,
  revokeApiKeyAction,
} from "@/app/[locale]/dashboard/(configure)/api/actions";
import { useSubscribeProGate } from "@/components/billing/use-subscribe-pro-gate";

type WorkspaceApiSectionProps = {
  keys: WorkspaceApiKeyListItem[];
  profiles: PermissionProfileListItem[];
  baseUrl: string;
  isWorkspaceAdmin?: boolean;
  monthlyAmountCents?: number;
  yearlyDiscountPercent?: number;
  currency?: string;
};

function CopyButton({ value, label }: { value: string; label: string }) {
  const tCommon = useTranslations("common");
  const [copied, setCopied] = React.useState(false);

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className="h-8 gap-1.5"
      onClick={async () => {
        await navigator.clipboard.writeText(value);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1500);
      }}
    >
      <Copy className="size-3.5" aria-hidden />
      {copied ? tCommon("copied") : label}
    </Button>
  );
}

export function WorkspaceApiSection({
  keys,
  profiles,
  baseUrl,
  isWorkspaceAdmin = true,
  monthlyAmountCents = 0,
  yearlyDiscountPercent,
  currency = "eur",
}: WorkspaceApiSectionProps) {
  const tBase = useTranslations("configure.apiSection.baseUrl");
  const tNewKey = useTranslations("configure.apiSection.newKey");
  const tKeys = useTranslations("configure.apiSection.keys");
  const tDocs = useTranslations("configure.apiSection.docs");
  const tCommon = useTranslations("common");
  const { openGate, modal: proModal } = useSubscribeProGate({
    isWorkspaceAdmin,
    monthlyAmountCents,
    yearlyDiscountPercent,
    currency,
    returnPath: "/dashboard/api",
  });
  const [createOpen, setCreateOpen] = React.useState(false);
  const [name, setName] = React.useState("");
  const [profileId, setProfileId] = React.useState(profiles[0]?.id ?? "");
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [revealedSecret, setRevealedSecret] = React.useState<string | null>(null);
  const [revokingId, setRevokingId] = React.useState<string | null>(null);

  const apiBase = `${baseUrl.replace(/\/$/, "")}${API_V1_BASE_PATH}`;

  function keyErrorMessage(code: string, message?: string): string {
    if (message) {
      return message;
    }
    const key = `errors.${code}` as Parameters<typeof tKeys>[0];
    return tKeys.has(key) ? tKeys(key) : tKeys("errors.unknown");
  }

  async function handleCreate(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);

    const result = await createApiKeyAction(name, profileId);
    setPending(false);

    if (!result.ok) {
      if (result.error === "needs_pro") {
        openGate("api_key");
        return;
      }
      setError(keyErrorMessage(result.error, result.message));
      return;
    }

    setRevealedSecret(result.secret);
    setCreateOpen(false);
    setName("");
  }

  async function handleRevoke(keyId: string) {
    setRevokingId(keyId);
    const result = await revokeApiKeyAction(keyId);
    setRevokingId(null);
    if (!result.ok && result.error !== "already_revoked") {
      setError(
        result.error === "not_found"
          ? tKeys("errors.not_found")
          : tKeys("errors.revoke_failed"),
      );
    }
  }

  const activeKeys = keys.filter((key) => !key.revokedAt);

  return (
    <div className="flex flex-col gap-[length:var(--space-10)]">
      {proModal}
      <section className="platform-admin-section" aria-labelledby="api-base-url-heading">
        <h2
          id="api-base-url-heading"
          className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]"
        >
          {tBase("heading")}
        </h2>
        <div className="mt-[length:var(--space-4)] flex flex-wrap items-center gap-[length:var(--space-3)]">
          <code className="rounded-[length:var(--radius-xs)] bg-[var(--bg-2)] px-[length:var(--space-3)] py-[length:var(--space-2)] font-mono text-[length:var(--text-sm)] text-[var(--fg-1)]">
            {apiBase}
          </code>
          <CopyButton value={apiBase} label={tBase("copyUrl")} />
        </div>
        <div className="mt-[length:var(--space-3)] max-w-prose space-y-[length:var(--space-3)] text-[length:var(--text-sm)] leading-relaxed text-[var(--fg-3)]">
          <p>{tBase("intro")}</p>
          <p>
            {tBase("permissionsHintBefore")}{" "}
            <Link
              href="/dashboard/permissions"
              className="font-medium text-[var(--fg-2)] underline-offset-2 hover:text-[var(--accent)] hover:underline"
            >
              {tBase("permissionsLink")}
            </Link>
            {tBase("permissionsHintAfter")}
          </p>
        </div>
      </section>

      {revealedSecret ? (
        <section
          className="rounded-[length:var(--radius-md)] border border-[var(--accent)]/30 bg-[color-mix(in_oklch,var(--accent)_8%,transparent)] p-[length:var(--space-6)]"
          aria-labelledby="api-secret-heading"
        >
          <div className="flex flex-col gap-[length:var(--space-2)]">
            <h2
              id="api-secret-heading"
              className="text-[length:var(--text-md)] font-semibold leading-snug text-[var(--fg-1)]"
            >
              {tNewKey("heading")}
            </h2>
            <p className="text-[length:var(--text-sm)] leading-relaxed text-[var(--fg-3)]">
              {tNewKey("description")}
            </p>
          </div>

          <div className="mt-[length:var(--space-5)] flex flex-col gap-[length:var(--space-3)]">
            <code className="block w-full break-all rounded-[length:var(--radius-xs)] bg-[var(--bg-2)] px-[length:var(--space-3)] py-[length:var(--space-3)] font-mono text-[length:var(--text-sm)] leading-relaxed text-[var(--fg-1)]">
              {revealedSecret}
            </code>
            <div className="flex flex-wrap items-center gap-[length:var(--space-3)]">
              <CopyButton value={revealedSecret} label={tNewKey("copyKey")} />
              <Button type="button" variant="ghost" size="sm" onClick={() => setRevealedSecret(null)}>
                {tNewKey("dismiss")}
              </Button>
            </div>
          </div>
        </section>
      ) : null}

      <section className="platform-admin-section" aria-labelledby="api-keys-heading">
        <div className="flex flex-wrap items-center justify-between gap-[length:var(--space-4)]">
          <h2
            id="api-keys-heading"
            className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]"
          >
            {tKeys("heading")}
          </h2>
          <Button
            type="button"
            className={cn(ADMIN_TOOLBAR_ACTION_BUTTON)}
            onClick={() => {
              setCreateOpen((value) => !value);
              setError(null);
            }}
          >
            <Plus className="size-4" strokeWidth={1.5} aria-hidden />
            {tKeys("createKey")}
          </Button>
        </div>

        {createOpen ? (
          <form
            onSubmit={handleCreate}
            className="mt-[length:var(--space-6)] grid max-w-xl gap-[length:var(--space-4)] rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--bg-2)] p-[length:var(--space-6)]"
          >
            <div>
              <label htmlFor="api-key-name" className="text-[length:var(--text-sm)] font-medium text-[var(--fg-2)]">
                {tKeys("nameLabel")}
              </label>
              <Input
                id="api-key-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder={tKeys("namePlaceholder")}
                className="mt-[length:var(--space-2)]"
                required
                maxLength={120}
              />
            </div>
            <div>
              <label htmlFor="api-key-profile" className="text-[length:var(--text-sm)] font-medium text-[var(--fg-2)]">
                {tKeys("profileLabel")}
              </label>
              <select
                id="api-key-profile"
                value={profileId}
                onChange={(event) => setProfileId(event.target.value)}
                className="mt-[length:var(--space-2)] w-full rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[var(--bg-1)] px-[length:var(--space-3)] py-[length:var(--space-2)] text-[length:var(--text-sm)] text-[var(--fg-1)]"
                required
              >
                {profiles.map((profile) => (
                  <option key={profile.id} value={profile.id}>
                    {profile.name}
                  </option>
                ))}
              </select>
            </div>
            {error ? (
              <p className="text-[length:var(--text-sm)] text-[var(--danger)]" role="alert">
                {error}
              </p>
            ) : null}
            <div className="flex gap-[length:var(--space-3)]">
              <Button type="submit" disabled={pending || !name.trim() || !profileId}>
                {pending ? tKeys("creating") : tKeys("createKey")}
              </Button>
              <Button type="button" variant="ghost" onClick={() => setCreateOpen(false)}>
                {tCommon("cancel")}
              </Button>
            </div>
          </form>
        ) : null}

        <div className={cn(ADMIN_TABLE_FRAME, "mt-[length:var(--space-6)]")}>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{tKeys("columns.name")}</TableHead>
                <TableHead>{tKeys("columns.prefix")}</TableHead>
                <TableHead>{tKeys("columns.profile")}</TableHead>
                <TableHead>{tKeys("columns.created")}</TableHead>
                <TableHead>{tKeys("columns.lastUsed")}</TableHead>
                <TableHead className="text-right">{tKeys("columns.actions")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {activeKeys.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-[var(--fg-3)]">
                    {tKeys("empty")}
                  </TableCell>
                </TableRow>
              ) : (
                activeKeys.map((key) => (
                  <TableRow key={key.id}>
                    <TableCell className="font-medium">{key.name}</TableCell>
                    <TableCell>
                      <code className="font-mono text-[length:var(--text-xs)]">{key.keyPrefix}</code>
                    </TableCell>
                    <TableCell>{key.permissionProfileName}</TableCell>
                    <TableCell>{formatSchemaDate(key.createdAt)}</TableCell>
                    <TableCell>
                      {key.lastUsedAt ? formatSchemaDate(key.lastUsedAt) : "—"}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={revokingId === key.id}
                        onClick={() => handleRevoke(key.id)}
                      >
                        {tKeys("revoke")}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </section>

      <section className="platform-admin-section" aria-labelledby="api-docs-link-heading">
        <div className="flex flex-wrap items-center justify-between gap-[length:var(--space-4)]">
          <h2
            id="api-docs-link-heading"
            className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]"
          >
            {tDocs("heading")}
          </h2>
          <Button variant="outline" size="sm" className="gap-1.5" asChild>
            <Link href={API_DOCS_PUBLIC_PATH} target="_blank" rel="noopener noreferrer">
              <BookOpen className="size-3.5" strokeWidth={1.5} aria-hidden />
              {tDocs("openDocs")}
            </Link>
          </Button>
        </div>
      </section>
    </div>
  );
}
