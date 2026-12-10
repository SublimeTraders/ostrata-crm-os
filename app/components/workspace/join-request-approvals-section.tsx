"use client";

import { useFormStatus } from "react-dom";
import { useTranslations } from "next-intl";

import {
  approveJoinRequestAction,
  rejectJoinRequestAction,
} from "@/app/[locale]/dashboard/(configure)/approvals/actions";
import { ADMIN_TABLE_FRAME } from "@/components/admin/admin-table-styles";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { PermissionProfileRow } from "@/lib/workspace/permission-profiles";
import type { PendingJoinRequestRow } from "@/lib/workspace/join-requests";
import { cn } from "@/lib/utils";

function ApproveButton() {
  const { pending } = useFormStatus();
  const t = useTranslations("configure.joinRequestApprovalsSection");
  return (
    <Button type="submit" size="sm" className="h-8 shrink-0 px-3" disabled={pending}>
      {pending ? "…" : t("approve")}
    </Button>
  );
}

function RejectButton() {
  const { pending } = useFormStatus();
  const t = useTranslations("configure.joinRequestApprovalsSection");
  return (
    <Button
      type="submit"
      variant="ghost"
      size="sm"
      className="h-8 shrink-0 px-3 text-[var(--fg-3)]"
      disabled={pending}
    >
      {pending ? "…" : t("reject")}
    </Button>
  );
}

const SELECT_CLASS =
  "h-8 min-w-[10rem] max-w-[14rem] rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-2)] px-[length:var(--space-2)] text-[length:var(--text-xs)] text-[var(--fg-1)]";

function JoinRequestApprovalRow({
  request,
  profiles,
}: {
  request: PendingJoinRequestRow;
  profiles: PermissionProfileRow[];
}) {
  const t = useTranslations("configure.joinRequestApprovalsSection");
  const tSeats = useTranslations("configure.seats");
  const requestedAt = new Date(request.createdAt).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });

  return (
    <TableRow>
      <TableCell>
        <div className="flex min-w-[10rem] flex-col gap-0.5">
          <span className="font-medium text-[var(--fg-1)]">{request.displayName}</span>
          {request.email ? (
            <span className="truncate font-mono text-[length:var(--text-xs)] text-[var(--fg-3)]">
              {request.email}
            </span>
          ) : null}
          <span className="text-[length:var(--text-2xs)] text-[var(--fg-4)]">{requestedAt}</span>
        </div>
      </TableCell>
      <TableCell className="max-w-[16rem]">
        {request.message ? (
          <p className="line-clamp-2 text-[length:var(--text-xs)] leading-snug text-[var(--fg-2)]">
            {request.message}
          </p>
        ) : (
          <span className="text-[length:var(--text-xs)] text-[var(--fg-4)]">—</span>
        )}
      </TableCell>
      <TableCell className="text-right">
        <div className="flex flex-wrap items-center justify-end gap-[length:var(--space-2)]">
          <form
            action={approveJoinRequestAction}
            className="flex flex-wrap items-center justify-end gap-[length:var(--space-2)]"
          >
            <input type="hidden" name="requestId" value={request.id} />
            <select
              name="permissionProfileId"
              required
              defaultValue=""
              aria-label={t("profileAriaLabel", { name: request.displayName })}
              className={SELECT_CLASS}
            >
              <option value="" disabled>
                {t("profilePlaceholder")}
              </option>
              {profiles.map((profile) => (
                <option key={profile.id} value={profile.id}>
                  {profile.name}
                </option>
              ))}
            </select>
            <label className="flex items-center gap-1.5 text-[length:var(--text-xs)] text-[var(--fg-3)]">
              <input
                type="checkbox"
                name="assignSeat"
                value="true"
                defaultChecked
                className="size-3.5 accent-[var(--accent)]"
              />
              {tSeats("assignSeat")}
            </label>
            <ApproveButton />
          </form>
          <form action={rejectJoinRequestAction}>
            <input type="hidden" name="requestId" value={request.id} />
            <RejectButton />
          </form>
        </div>
      </TableCell>
    </TableRow>
  );
}

type JoinRequestApprovalsSectionProps = {
  requests: PendingJoinRequestRow[];
  profiles: PermissionProfileRow[];
};

export function JoinRequestApprovalsSection({
  requests,
  profiles,
}: JoinRequestApprovalsSectionProps) {
  const t = useTranslations("configure.joinRequestApprovalsSection");
  const heading =
    requests.length === 0
      ? t("noPendingRequests")
      : t("pendingCount", { count: requests.length });

  return (
    <section className="platform-admin-section" aria-labelledby="approvals-list-heading">
      <h2
        id="approvals-list-heading"
        className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]"
      >
        {heading}
      </h2>

      {requests.length === 0 ? (
        <p className="mt-[length:var(--space-4)] text-[length:var(--text-sm)] text-[var(--fg-3)]">
          {t("emptyHint")}
        </p>
      ) : (
        <div className={cn(ADMIN_TABLE_FRAME, "mt-[length:var(--space-4)]")}>
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>{t("columns.requester")}</TableHead>
                <TableHead>{t("columns.message")}</TableHead>
                <TableHead className="text-right">{t("columns.review")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {requests.map((request) => (
                <JoinRequestApprovalRow
                  key={request.id}
                  request={request}
                  profiles={profiles}
                />
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </section>
  );
}
