"use client";

import * as React from "react";
import { RefreshCw, Download } from "lucide-react";
import { useTranslations } from "next-intl";

import {
  exportMcpInteractionLogsAction,
  exportWorkspaceActivityLogsAction,
  getMcpInteractionLogAction,
  getWorkspaceActivityLogAction,
  listMcpInteractionLogsAction,
  listWorkspaceActivityLogsAction,
} from "@/app/[locale]/dashboard/(configure)/logs/actions";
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
import { ADMIN_TABLE_FRAME } from "@/components/admin/admin-table-styles";
import { formatSchemaDate } from "@/lib/workspace/format-schema-date";
import type {
  McpInteractionLogListItem,
  WorkspaceActivityLogListItem,
  WorkspaceActivitySummaryKey,
} from "@/lib/workspace/workspace-logs";
import {
  formatMcpInteractionSummary,
  formatWorkspaceActivitySummary,
  workspaceLogDateFromIso,
  workspaceLogDateToIso,
} from "@/lib/workspace/workspace-logs";
import { WORKSPACE_LOG_EXPORT_MAX_ROWS } from "@/lib/workspace/workspace-logs-export";
import { cn } from "@/lib/utils";

type MemberOption = {
  userId: string;
  displayName: string;
};

type WorkspaceLogsSectionProps = {
  initialActivityLogs: WorkspaceActivityLogListItem[];
  initialActivityTotal: number;
  initialMcpLogs: McpInteractionLogListItem[];
  initialMcpTotal: number;
  members: MemberOption[];
};

function formatActivitySummary(
  action: string,
  metadata: Record<string, unknown>,
  t: ReturnType<typeof useTranslations<"configure.pages.logs">>,
): string {
  return formatWorkspaceActivitySummary(action, metadata, (key, values) =>
    t(`summary.${key}` as `summary.${WorkspaceActivitySummaryKey}`, values),
  );
}

function formatMcpSummary(inputSummary: Record<string, unknown>): string {
  return formatMcpInteractionSummary(inputSummary);
}

function downloadCsvFile(csv: string, filename: string) {
  const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function WorkspaceLogsSection({
  initialActivityLogs,
  initialActivityTotal,
  initialMcpLogs,
  initialMcpTotal,
  members,
}: WorkspaceLogsSectionProps) {
  const t = useTranslations("configure.pages.logs");

  const [tab, setTab] = React.useState<"activity" | "mcp">("activity");

  const [activityLogs, setActivityLogs] = React.useState(initialActivityLogs);
  const [activityTotal, setActivityTotal] = React.useState(initialActivityTotal);
  const [mcpLogs, setMcpLogs] = React.useState(initialMcpLogs);
  const [mcpTotal, setMcpTotal] = React.useState(initialMcpTotal);

  const [activityCategory, setActivityCategory] = React.useState<string>("all");
  const [activitySource, setActivitySource] = React.useState<string>("all");
  const [activityUserId, setActivityUserId] = React.useState<string>("all");
  const [mcpStatus, setMcpStatus] = React.useState<string>("all");
  const [mcpUserId, setMcpUserId] = React.useState<string>("all");
  const [dateFrom, setDateFrom] = React.useState("");
  const [dateTo, setDateTo] = React.useState("");

  const [selectedActivity, setSelectedActivity] =
    React.useState<WorkspaceActivityLogListItem | null>(null);
  const [selectedMcp, setSelectedMcp] = React.useState<McpInteractionLogListItem | null>(null);
  const [pending, setPending] = React.useState(false);
  const [exporting, setExporting] = React.useState(false);
  const [exportNotice, setExportNotice] = React.useState<string | null>(null);

  async function refreshActivity() {
    setPending(true);
    const result = await listWorkspaceActivityLogsAction({
      category: activityCategory === "all" ? "all" : (activityCategory as "crud" | "chat"),
      source: activitySource === "all" ? "all" : (activitySource as never),
      userId: activityUserId === "all" ? null : activityUserId,
      dateFrom: dateFrom ? workspaceLogDateFromIso(dateFrom) : null,
      dateTo: dateTo ? workspaceLogDateToIso(dateTo) : null,
      limit: 50,
    });
    setPending(false);
    if (result.ok) {
      setActivityLogs(result.rows);
      setActivityTotal(result.total);
      setSelectedActivity(null);
    }
  }

  async function refreshMcp() {
    setPending(true);
    const result = await listMcpInteractionLogsAction({
      status: mcpStatus === "all" ? "all" : (mcpStatus as "success" | "error"),
      userId: mcpUserId === "all" ? null : mcpUserId,
      dateFrom: dateFrom ? workspaceLogDateFromIso(dateFrom) : null,
      dateTo: dateTo ? workspaceLogDateToIso(dateTo) : null,
      limit: 50,
    });
    setPending(false);
    if (result.ok) {
      setMcpLogs(result.rows);
      setMcpTotal(result.total);
      setSelectedMcp(null);
    }
  }

  async function exportCsv() {
    setExporting(true);
    setExportNotice(null);

    const dateFromIso = dateFrom ? workspaceLogDateFromIso(dateFrom) : null;
    const dateToIso = dateTo ? workspaceLogDateToIso(dateTo) : null;

    const result =
      tab === "activity"
        ? await exportWorkspaceActivityLogsAction({
            category: activityCategory === "all" ? "all" : (activityCategory as "crud" | "chat"),
            source: activitySource === "all" ? "all" : (activitySource as never),
            userId: activityUserId === "all" ? null : activityUserId,
            dateFrom: dateFromIso,
            dateTo: dateToIso,
          })
        : await exportMcpInteractionLogsAction({
            status: mcpStatus === "all" ? "all" : (mcpStatus as "success" | "error"),
            userId: mcpUserId === "all" ? null : mcpUserId,
            dateFrom: dateFromIso,
            dateTo: dateToIso,
          });

    setExporting(false);

    if (!result.ok) {
      setExportNotice(t("exportCsvError"));
      return;
    }

    downloadCsvFile(result.csv, result.filename);
    if (result.truncated) {
      setExportNotice(t("exportTruncated", { max: WORKSPACE_LOG_EXPORT_MAX_ROWS }));
    }
  }

  async function refresh() {
    if (tab === "activity") {
      await refreshActivity();
    } else {
      await refreshMcp();
    }
  }

  async function selectActivity(row: WorkspaceActivityLogListItem) {
    setSelectedActivity(row);
    const detail = await getWorkspaceActivityLogAction(row.id);
    if (detail.ok) {
      setSelectedActivity(detail.row);
    }
  }

  async function selectMcp(row: McpInteractionLogListItem) {
    setSelectedMcp(row);
    const detail = await getMcpInteractionLogAction(row.id);
    if (detail.ok) {
      setSelectedMcp(detail.row);
    }
  }

  return (
    <div className="space-y-4" data-testid="workspace-logs">
      <div className="flex gap-2 border-b border-border" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "activity"}
          data-testid="workspace-logs-tab-activity"
          className={cn(
            "px-3 py-2 text-sm font-medium border-b-2 -mb-px",
            tab === "activity"
              ? "border-[var(--accent)] text-[var(--fg-1)]"
              : "border-transparent text-[var(--fg-3)]",
          )}
          onClick={() => setTab("activity")}
        >
          {t("tabs.activity")}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "mcp"}
          data-testid="workspace-logs-tab-mcp"
          className={cn(
            "px-3 py-2 text-sm font-medium border-b-2 -mb-px",
            tab === "mcp"
              ? "border-[var(--accent)] text-[var(--fg-1)]"
              : "border-transparent text-[var(--fg-3)]",
          )}
          onClick={() => setTab("mcp")}
        >
          {t("tabs.mcp")}
        </button>
      </div>

      <p className="text-xs text-muted-foreground">{t("retentionNote")}</p>

      <div
        className={cn(
          "grid gap-2",
          tab === "activity" ? "grid-cols-2 md:grid-cols-5" : "grid-cols-2 md:grid-cols-4",
        )}
        data-testid="workspace-logs-filters"
      >
        {tab === "activity" ? (
          <>
            <select
              className="flex h-9 w-full min-w-0 rounded-md border border-input bg-transparent px-3 text-sm"
              value={activityCategory}
              onChange={(e) => setActivityCategory(e.target.value)}
            >
              <option value="all">{t("filters.categoryAll")}</option>
              <option value="crud">{t("filters.categoryCrud")}</option>
              <option value="chat">{t("filters.categoryChat")}</option>
            </select>
            <select
              className="flex h-9 w-full min-w-0 rounded-md border border-input bg-transparent px-3 text-sm"
              value={activitySource}
              onChange={(e) => setActivitySource(e.target.value)}
            >
              <option value="all">{t("filters.sourceAll")}</option>
              <option value="operations">{t("filters.sourceOperations")}</option>
              <option value="pilot">{t("filters.sourcePilot")}</option>
              <option value="mcp">{t("filters.sourceMcp")}</option>
              <option value="api">{t("filters.sourceApi")}</option>
              <option value="live_view">{t("filters.sourceLiveView")}</option>
              <option value="import">{t("filters.sourceImport")}</option>
            </select>
          </>
        ) : (
          <select
            className="flex h-9 w-full min-w-0 rounded-md border border-input bg-transparent px-3 text-sm"
            value={mcpStatus}
            onChange={(e) => setMcpStatus(e.target.value)}
          >
            <option value="all">{t("filters.statusAll")}</option>
            <option value="success">{t("filters.statusSuccess")}</option>
            <option value="error">{t("filters.statusError")}</option>
          </select>
        )}
        <select
          className="flex h-9 w-full min-w-0 rounded-md border border-input bg-transparent px-3 text-sm"
          value={tab === "activity" ? activityUserId : mcpUserId}
          onChange={(e) =>
            tab === "activity" ? setActivityUserId(e.target.value) : setMcpUserId(e.target.value)
          }
        >
          <option value="all">{t("filters.memberAll")}</option>
          {members.map((member) => (
            <option key={member.userId} value={member.userId}>
              {member.displayName}
            </option>
          ))}
        </select>
        <Input
          type="date"
          className="w-full min-w-0"
          value={dateFrom}
          onChange={(e) => setDateFrom(e.target.value)}
        />
        <Input
          type="date"
          className="w-full min-w-0"
          value={dateTo}
          onChange={(e) => setDateTo(e.target.value)}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="sm"
          disabled={pending}
          data-testid="workspace-logs-refresh"
          onClick={() => void refresh()}
        >
          <RefreshCw className="size-3.5 mr-1" />
          {t("refresh")}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={exporting || pending}
          data-testid="workspace-logs-export-csv"
          onClick={() => void exportCsv()}
        >
          <Download className="size-3.5 mr-1" />
          {exporting ? t("exportCsvPending") : t("exportCsv")}
        </Button>
        <span className="text-xs text-muted-foreground">
          {t("total", { count: tab === "activity" ? activityTotal : mcpTotal })}
        </span>
        {exportNotice ? (
          <span className="text-xs text-amber-600 dark:text-amber-500">{exportNotice}</span>
        ) : null}
      </div>

      {tab === "activity" ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className={ADMIN_TABLE_FRAME}>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("columns.time")}</TableHead>
                  <TableHead>{t("columns.member")}</TableHead>
                  <TableHead>{t("columns.action")}</TableHead>
                  <TableHead>{t("columns.source")}</TableHead>
                  <TableHead>{t("columns.summary")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {activityLogs.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-muted-foreground">
                      {t("empty")}
                    </TableCell>
                  </TableRow>
                ) : (
                  activityLogs.map((row) => {
                    const summary = formatActivitySummary(row.action, row.metadata, t);
                    return (
                    <TableRow
                      key={row.id}
                      className={cn(
                        "cursor-pointer",
                        selectedActivity?.id === row.id && "bg-muted/50",
                      )}
                      onClick={() => void selectActivity(row)}
                    >
                      <TableCell>{formatSchemaDate(row.createdAt)}</TableCell>
                      <TableCell className="max-w-[120px] truncate">
                        {row.userDisplayName ?? t("unknownMember")}
                      </TableCell>
                      <TableCell className="max-w-[120px] truncate">{row.action}</TableCell>
                      <TableCell>{row.source}</TableCell>
                      <TableCell className="max-w-[280px] truncate" title={summary}>
                        {summary}
                      </TableCell>
                    </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>

          <div className="rounded-lg border border-border bg-card p-4 space-y-3 min-h-[280px]" data-testid="workspace-logs-activity-detail">
            {!selectedActivity ? (
              <p className="text-sm text-muted-foreground">{t("detailPlaceholder")}</p>
            ) : (
              <>
                <div className="space-y-1 text-sm">
                  <p>
                    <span className="text-muted-foreground">{t("columns.time")}: </span>
                    {formatSchemaDate(selectedActivity.createdAt)}
                  </p>
                  <p>
                    <span className="text-muted-foreground">{t("columns.member")}: </span>
                    {selectedActivity.userDisplayName ?? t("unknownMember")}
                  </p>
                  <p>
                    <span className="text-muted-foreground">{t("columns.action")}: </span>
                    {selectedActivity.action}
                  </p>
                  <p>
                    <span className="text-muted-foreground">{t("columns.source")}: </span>
                    {selectedActivity.source}
                  </p>
                  <p>
                    <span className="text-muted-foreground">{t("columns.category")}: </span>
                    {selectedActivity.category}
                  </p>
                  <p>
                    <span className="text-muted-foreground">{t("columns.summary")}: </span>
                    {formatActivitySummary(selectedActivity.action, selectedActivity.metadata, t)}
                  </p>
                </div>
                <pre className="text-xs overflow-auto rounded-md bg-muted p-3 max-h-[320px]">
                  {JSON.stringify(selectedActivity.metadata, null, 2)}
                </pre>
              </>
            )}
          </div>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className={ADMIN_TABLE_FRAME}>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("columns.time")}</TableHead>
                  <TableHead>{t("columns.member")}</TableHead>
                  <TableHead>{t("columns.connection")}</TableHead>
                  <TableHead>{t("columns.tool")}</TableHead>
                  <TableHead>{t("columns.status")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {mcpLogs.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-muted-foreground">
                      {t("emptyMcp")}
                    </TableCell>
                  </TableRow>
                ) : (
                  mcpLogs.map((row) => (
                    <TableRow
                      key={row.id}
                      className={cn("cursor-pointer", selectedMcp?.id === row.id && "bg-muted/50")}
                      onClick={() => void selectMcp(row)}
                    >
                      <TableCell>{formatSchemaDate(row.createdAt)}</TableCell>
                      <TableCell className="max-w-[100px] truncate">
                        {row.userDisplayName ?? t("unknownMember")}
                      </TableCell>
                      <TableCell className="max-w-[100px] truncate">{row.connectionName}</TableCell>
                      <TableCell className="max-w-[120px] truncate">{row.toolName}</TableCell>
                      <TableCell>{row.status}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          <div className="rounded-lg border border-border bg-card p-4 space-y-3 min-h-[280px]">
            {!selectedMcp ? (
              <p className="text-sm text-muted-foreground">{t("detailPlaceholderMcp")}</p>
            ) : (
              <>
                <div className="space-y-1 text-sm">
                  <p>
                    <span className="text-muted-foreground">{t("columns.tool")}: </span>
                    {selectedMcp.toolName}
                  </p>
                  <p>
                    <span className="text-muted-foreground">{t("columns.connection")}: </span>
                    {selectedMcp.connectionName}
                  </p>
                  <p>
                    <span className="text-muted-foreground">{t("columns.member")}: </span>
                    {selectedMcp.userDisplayName ?? t("unknownMember")}
                  </p>
                  <p>
                    <span className="text-muted-foreground">{t("columns.status")}: </span>
                    {selectedMcp.status}
                  </p>
                  {selectedMcp.durationMs != null ? (
                    <p>
                      <span className="text-muted-foreground">{t("columns.duration")}: </span>
                      {selectedMcp.durationMs} ms
                    </p>
                  ) : null}
                  {selectedMcp.error ? (
                    <p className="text-destructive text-xs">{selectedMcp.error}</p>
                  ) : null}
                  <p>
                    <span className="text-muted-foreground">{t("columns.summary")}: </span>
                    {formatMcpSummary(selectedMcp.inputSummary)}
                  </p>
                </div>
                <pre className="text-xs overflow-auto rounded-md bg-muted p-3 max-h-[320px]">
                  {JSON.stringify(selectedMcp.inputSummary, null, 2)}
                </pre>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
