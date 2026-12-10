"use client";

import { Copy, Plus, RefreshCw, Send, Trash2 } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import * as React from "react";

import {
  createInboundWebhookAction,
  createOutboundWebhookAction,
  deleteInboundWebhookAction,
  deleteOutboundWebhookAction,
  listWebhookLogsAction,
  retryWebhookLogAction,
  testOutboundWebhookAction,
  updateInboundWebhookAction,
  updateOutboundWebhookAction,
  type CreateInboundWebhookActionResult,
  type CreateOutboundWebhookActionResult,
  type UpdateOutboundWebhookActionResult,
} from "@/app/[locale]/dashboard/(configure)/webhooks/actions";
import {
  ADMIN_TABLE_FRAME,
  ADMIN_TOOLBAR_ACTION_BUTTON,
} from "@/components/admin/admin-table-styles";
import { useSubscribeProGate } from "@/components/billing/use-subscribe-pro-gate";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  SearchableMultiSelect,
  SearchableSelect,
  type SearchableSelectOption,
} from "@/components/workspace/searchable-select";
import { formatSchemaDate } from "@/lib/workspace/format-schema-date";
import type { InboundWebhookListItem } from "@/lib/workspace/inbound-webhooks";
import type { OutboundWebhookListItem } from "@/lib/workspace/outbound-webhooks";
import type { PermissionProfileListItem } from "@/lib/workspace/permission-profile-service";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import { buildTestWebhookPayload } from "@/lib/workspace/webhook-payload";
import type { WebhookLogListItem } from "@/lib/workspace/webhook-logs";
import {
  listWebhookMappableFields,
  listWebhookMatchFields,
} from "@/lib/workspace/webhook-field-rules";
import { fieldTypeLabel } from "@/lib/workspace/field-types";
import type {
  InboundWebhookAction,
  WebhookAuthMode,
  WebhookFieldMapping,
  WebhookRecordEvent,
} from "@/lib/workspace/webhook-types";
import { cn } from "@/lib/utils";

const FORM_SELECT_CLASS =
  "flex h-9 w-full rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-2)] px-[length:var(--space-3)] text-[length:var(--text-sm)] text-[var(--fg-1)] outline-none focus-visible:border-[var(--border-2)] focus-visible:shadow-[var(--shadow-focus)]";

type WebhooksSectionProps = {
  organizationId: string;
  baseUrl: string;
  outbound: OutboundWebhookListItem[];
  inbound: InboundWebhookListItem[];
  schemas: CustomObjectSchemaListItem[];
  profiles: PermissionProfileListItem[];
  initialLogs: WebhookLogListItem[];
  initialLogsTotal: number;
  isWorkspaceAdmin?: boolean;
  monthlyAmountCents?: number;
  yearlyDiscountPercent?: number;
  currency?: string;
};

const RECORD_EVENTS: WebhookRecordEvent[] = ["created", "updated", "deleted"];
const AUTH_MODES: WebhookAuthMode[] = ["header", "basic", "hmac"];
const INBOUND_ACTIONS: InboundWebhookAction[] = ["create", "update", "upsert"];

function defaultTestPayload(organizationId: string): string {
  return JSON.stringify(buildTestWebhookPayload(organizationId), null, 2);
}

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

export function WebhooksSection({
  organizationId,
  baseUrl,
  outbound,
  inbound,
  schemas,
  profiles,
  initialLogs,
  initialLogsTotal,
  isWorkspaceAdmin = true,
  monthlyAmountCents = 0,
  yearlyDiscountPercent,
  currency = "eur",
}: WebhooksSectionProps) {
  const t = useTranslations("configure.webhooksSection");
  const tSelect = useTranslations("configure.webhooksSection.select");
  const tCommon = useTranslations("common");
  const { openGate, modal: proModal } = useSubscribeProGate({
    isWorkspaceAdmin,
    monthlyAmountCents,
    yearlyDiscountPercent,
    currency,
    returnPath: "/dashboard/webhooks",
  });
  const [tab, setTab] = React.useState<"outbound" | "inbound" | "logs">("outbound");

  const [outboundFormOpen, setOutboundFormOpen] = React.useState(false);
  const [editingOutboundId, setEditingOutboundId] = React.useState<string | null>(null);
  const [outboundName, setOutboundName] = React.useState("");
  const [outboundUrl, setOutboundUrl] = React.useState("");
  const [outboundSchemaIds, setOutboundSchemaIds] = React.useState<string[]>([]);
  const [outboundEvents, setOutboundEvents] = React.useState<WebhookRecordEvent[]>([
    "created",
  ]);
  const [includeImportEvents, setIncludeImportEvents] = React.useState(false);
  const [outboundEnabled, setOutboundEnabled] = React.useState(true);
  const [authMode, setAuthMode] = React.useState<WebhookAuthMode>("header");
  const [initialAuthMode, setInitialAuthMode] = React.useState<WebhookAuthMode | null>(null);
  const [authHeaderName, setAuthHeaderName] = React.useState("X-OSTRATA-Webhook-Key");
  const [outboundError, setOutboundError] = React.useState<string | null>(null);
  const [outboundPending, setOutboundPending] = React.useState(false);
  const [revealedOutboundSecret, setRevealedOutboundSecret] = React.useState<string | null>(
    null,
  );
  const [revealedBasicUser, setRevealedBasicUser] = React.useState<string | null>(null);
  const [revealedBasicPassword, setRevealedBasicPassword] = React.useState<string | null>(
    null,
  );
  const [testWebhookId, setTestWebhookId] = React.useState<string | null>(null);
  const [testPayload, setTestPayload] = React.useState(() => defaultTestPayload(organizationId));
  const [testError, setTestError] = React.useState<string | null>(null);
  const [testPending, setTestPending] = React.useState(false);

  const [inboundFormOpen, setInboundFormOpen] = React.useState(false);
  const [editingInboundId, setEditingInboundId] = React.useState<string | null>(null);
  const [inboundName, setInboundName] = React.useState("");
  const [inboundSchemaId, setInboundSchemaId] = React.useState(schemas[0]?.id ?? "");
  const [inboundAction, setInboundAction] = React.useState<InboundWebhookAction>("create");
  const [matchFieldApiName, setMatchFieldApiName] = React.useState("");
  const [mappingRows, setMappingRows] = React.useState<Array<{ field: string; path: string }>>([
    { field: "name", path: "name" },
  ]);
  const [inboundProfileId, setInboundProfileId] = React.useState(profiles[0]?.id ?? "");
  const [inboundEnabled, setInboundEnabled] = React.useState(true);
  const [inboundError, setInboundError] = React.useState<string | null>(null);
  const [inboundPending, setInboundPending] = React.useState(false);
  const [revealedInboundToken, setRevealedInboundToken] = React.useState<string | null>(null);
  const [revealedInboundUrl, setRevealedInboundUrl] = React.useState<string | null>(null);

  const [logs, setLogs] = React.useState(initialLogs);
  const [logsTotal, setLogsTotal] = React.useState(initialLogsTotal);
  const [logDirection, setLogDirection] = React.useState<"all" | "outbound" | "inbound">("all");
  const [logStatus, setLogStatus] = React.useState<"all" | "success" | "failed" | "pending">(
    "all",
  );
  const [logDateFrom, setLogDateFrom] = React.useState("");
  const [logDateTo, setLogDateTo] = React.useState("");
  const [selectedLog, setSelectedLog] = React.useState<WebhookLogListItem | null>(null);
  const [logsPending, setLogsPending] = React.useState(false);

  function resetOutboundForm() {
    setEditingOutboundId(null);
    setOutboundName("");
    setOutboundUrl("");
    setOutboundSchemaIds([]);
    setOutboundEvents(["created"]);
    setIncludeImportEvents(false);
    setOutboundEnabled(true);
    setAuthMode("header");
    setInitialAuthMode(null);
    setAuthHeaderName("X-OSTRATA-Webhook-Key");
    setOutboundError(null);
    setRevealedOutboundSecret(null);
    setRevealedBasicUser(null);
    setRevealedBasicPassword(null);
  }

  function openEditOutbound(row: OutboundWebhookListItem) {
    setEditingOutboundId(row.id);
    setOutboundName(row.name);
    setOutboundUrl(row.url);
    setOutboundSchemaIds(row.schemaIds);
    setOutboundEvents(row.events);
    setIncludeImportEvents(row.includeImportEvents);
    setOutboundEnabled(row.enabled);
    setAuthMode(row.authMode);
    setInitialAuthMode(row.authMode);
    setAuthHeaderName(row.authHeaderName);
    setOutboundFormOpen(true);
    setOutboundError(null);
  }

  function mappingToObject(rows: Array<{ field: string; path: string }>): WebhookFieldMapping {
    const result: WebhookFieldMapping = {};
    for (const row of rows) {
      if (row.field.trim() && row.path.trim()) {
        result[row.field.trim()] = row.path.trim();
      }
    }
    return result;
  }

  function resetInboundForm() {
    setEditingInboundId(null);
    setInboundName("");
    setInboundSchemaId(schemas[0]?.id ?? "");
    setInboundAction("create");
    setMatchFieldApiName("");
    setMappingRows([{ field: "name", path: "name" }]);
    setInboundProfileId(profiles[0]?.id ?? "");
    setInboundEnabled(true);
    setInboundError(null);
    setRevealedInboundToken(null);
    setRevealedInboundUrl(null);
  }

  function openEditInbound(row: InboundWebhookListItem) {
    setEditingInboundId(row.id);
    setInboundName(row.name);
    setInboundSchemaId(row.targetSchemaId);
    setInboundAction(row.action);
    setMatchFieldApiName(row.matchFieldApiName ?? "");
    setMappingRows(
      Object.entries(row.fieldMapping).map(([field, path]) => ({ field, path })),
    );
    setInboundProfileId(row.permissionProfileId);
    setInboundEnabled(row.enabled);
    setInboundFormOpen(true);
    setInboundError(null);
  }

  async function refreshLogs() {
    setLogsPending(true);
    const result = await listWebhookLogsAction({
      direction: logDirection,
      status: logStatus,
      dateFrom: logDateFrom ? new Date(logDateFrom).toISOString() : null,
      dateTo: logDateTo ? new Date(`${logDateTo}T23:59:59.999Z`).toISOString() : null,
      limit: 50,
    });
    setLogsPending(false);
    if (result.ok) {
      setLogs(result.rows);
      setLogsTotal(result.total);
    }
  }

  async function handleOutboundSubmit(event: React.FormEvent) {
    event.preventDefault();
    setOutboundPending(true);
    setOutboundError(null);

    const payload = {
      name: outboundName,
      url: outboundUrl,
      schemaIds: outboundSchemaIds,
      events: outboundEvents,
      includeImportEvents,
      enabled: outboundEnabled,
      authMode,
      authHeaderName,
    };

    const result = editingOutboundId
      ? await updateOutboundWebhookAction({ webhookId: editingOutboundId, ...payload })
      : await createOutboundWebhookAction(payload);

    setOutboundPending(false);

    if (!result.ok) {
      if ("error" in result && result.error === "needs_pro") {
        openGate("webhooks");
        return;
      }
      setOutboundError("error" in result ? String(result.error) : t("errors.unknown"));
      return;
    }

    if (editingOutboundId) {
      const updated = result as UpdateOutboundWebhookActionResult & { ok: true };
      if (
        updated.credentialsRotated &&
        (updated.revealedSecret || updated.revealedBasicPassword || updated.authBasicUsername)
      ) {
        if (updated.revealedSecret) {
          setRevealedOutboundSecret(updated.revealedSecret);
        }
        if (updated.authBasicUsername) {
          setRevealedBasicUser(updated.authBasicUsername);
        }
        if (updated.revealedBasicPassword) {
          setRevealedBasicPassword(updated.revealedBasicPassword);
        }
        return;
      }
      setOutboundFormOpen(false);
      resetOutboundForm();
      return;
    }

    if (!editingOutboundId) {
      const created = result as CreateOutboundWebhookActionResult & { ok: true };
      if (created.revealedSecret) {
        setRevealedOutboundSecret(created.revealedSecret);
      }
      if (created.authBasicUsername) {
        setRevealedBasicUser(created.authBasicUsername);
      }
      if (created.revealedBasicPassword) {
        setRevealedBasicPassword(created.revealedBasicPassword);
      }
      if (
        created.revealedSecret ||
        created.revealedBasicPassword ||
        created.authBasicUsername
      ) {
        return;
      }
    }

    setOutboundFormOpen(false);
    resetOutboundForm();
  }

  async function handleInboundSubmit(event: React.FormEvent) {
    event.preventDefault();
    setInboundPending(true);
    setInboundError(null);

    const fieldMapping = mappingToObject(mappingRows);
    const payload = {
      name: inboundName,
      targetSchemaId: inboundSchemaId,
      action: inboundAction,
      matchFieldApiName: matchFieldApiName || null,
      fieldMapping,
      permissionProfileId: inboundProfileId,
      enabled: inboundEnabled,
    };

    const result = editingInboundId
      ? await updateInboundWebhookAction({ webhookId: editingInboundId, ...payload })
      : await createInboundWebhookAction(payload);

    setInboundPending(false);

    if (!result.ok) {
      if ("error" in result && result.error === "needs_pro") {
        openGate("webhooks");
        return;
      }
      setInboundError("error" in result ? String(result.error) : t("errors.unknown"));
      return;
    }

    if (!editingInboundId && result.ok) {
      const created = result as CreateInboundWebhookActionResult & { ok: true };
      setRevealedInboundToken(created.token);
      setRevealedInboundUrl(`${baseUrl}/api/webhooks/inbound/${created.id}`);
      return;
    }

    setInboundFormOpen(false);
    resetInboundForm();
  }

  async function handleTestSend(webhookId: string) {
    setTestPending(true);
    setTestError(null);
    const result = await testOutboundWebhookAction({
      webhookId,
      payloadJson: testPayload,
    });
    setTestPending(false);
    if (!result.ok) {
      setTestError(result.error);
      return;
    }
    setTab("logs");
    void refreshLogs();
  }

  const selectedSchema = schemas.find((s) => s.id === inboundSchemaId);

  const objectOptions = React.useMemo<SearchableSelectOption[]>(
    () =>
      schemas.map((schema) => ({
        value: schema.id,
        label: schema.name,
      })),
    [schemas],
  );

  const mappableFields = React.useMemo(
    () => (selectedSchema ? listWebhookMappableFields(selectedSchema) : []),
    [selectedSchema],
  );

  const matchFields = React.useMemo(
    () => (selectedSchema ? listWebhookMatchFields(selectedSchema) : []),
    [selectedSchema],
  );

  const mappableFieldOptions = React.useMemo<SearchableSelectOption[]>(
    () =>
      mappableFields.map((field) => ({
        value: field.apiName,
        label: field.name,
        description: fieldTypeLabel(field.type),
      })),
    [mappableFields],
  );

  const matchFieldOptions = React.useMemo<SearchableSelectOption[]>(
    () =>
      matchFields.map((field) => ({
        value: field.apiName,
        label: field.name,
        description: fieldTypeLabel(field.type),
      })),
    [matchFields],
  );

  const profileOptions = React.useMemo<SearchableSelectOption[]>(
    () =>
      profiles.map((profile) => ({
        value: profile.id,
        label: profile.name,
      })),
    [profiles],
  );

  const mappableFieldsKey = mappableFields.map((field) => field.apiName).join("\0");
  const [prevMappableFieldsKey, setPrevMappableFieldsKey] = React.useState(mappableFieldsKey);
  if (selectedSchema && mappableFields.length > 0 && mappableFieldsKey !== prevMappableFieldsKey) {
    setPrevMappableFieldsKey(mappableFieldsKey);
    const mappableApiNames = new Set(mappableFields.map((field) => field.apiName));
    setMappingRows((prev) =>
      prev.map((row) =>
        mappableApiNames.has(row.field)
          ? row
          : { ...row, field: mappableFields[0]?.apiName ?? row.field },
      ),
    );
    const matchApiNames = new Set(matchFields.map((field) => field.apiName));
    if (matchFieldApiName && !matchApiNames.has(matchFieldApiName)) {
      setMatchFieldApiName("");
    }
  }

  const eventOptions = React.useMemo<SearchableSelectOption[]>(
    () =>
      RECORD_EVENTS.map((event) => ({
        value: event,
        label: t(`events.${event}`),
      })),
    [t],
  );

  const authModeChangedOnEdit =
    Boolean(editingOutboundId) && initialAuthMode !== null && authMode !== initialAuthMode;

  return (
    <div className="space-y-6">
      {proModal}
      <div className="flex flex-wrap gap-2">
        {(["outbound", "inbound", "logs"] as const).map((key) => (
          <Button
            key={key}
            type="button"
            variant={tab === key ? "default" : "outline"}
            size="sm"
            onClick={() => setTab(key)}
          >
            {t(`tabs.${key}`)}
          </Button>
        ))}
      </div>

      {tab === "outbound" && (
        <section className="space-y-4">
          <div className="flex justify-end">
            <Button
              type="button"
              className={ADMIN_TOOLBAR_ACTION_BUTTON}
              onClick={() => {
                resetOutboundForm();
                setOutboundFormOpen(true);
              }}
            >
              <Plus className="size-4" aria-hidden />
              {t("outbound.create")}
            </Button>
          </div>

          {outboundFormOpen && (
            <form
              onSubmit={handleOutboundSubmit}
              className="rounded-lg border border-border bg-card p-4 space-y-4"
            >
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="outbound-name">{t("outbound.name")}</Label>
                  <Input
                    id="outbound-name"
                    value={outboundName}
                    onChange={(e) => setOutboundName(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="outbound-url">{t("outbound.url")}</Label>
                  <Input
                    id="outbound-url"
                    value={outboundUrl}
                    onChange={(e) => setOutboundUrl(e.target.value)}
                    placeholder="https://your-n8n.example/webhook/..."
                    required
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="outbound-objects">{t("outbound.objects")}</Label>
                <SearchableMultiSelect
                  id="outbound-objects"
                  options={objectOptions}
                  values={outboundSchemaIds}
                  onValuesChange={setOutboundSchemaIds}
                  placeholder={tSelect("objectsPlaceholder")}
                  searchPlaceholder={tSelect("searchObjects")}
                  emptyLabel={tSelect("noObjects")}
                  aria-label={t("outbound.objects")}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="outbound-events">{t("outbound.events")}</Label>
                <SearchableMultiSelect
                  id="outbound-events"
                  options={eventOptions}
                  values={outboundEvents}
                  onValuesChange={(values) =>
                    setOutboundEvents(values as WebhookRecordEvent[])
                  }
                  placeholder={tSelect("eventsPlaceholder")}
                  searchPlaceholder={tSelect("searchEvents")}
                  emptyLabel={tSelect("noEvents")}
                  aria-label={t("outbound.events")}
                />
              </div>

              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={includeImportEvents}
                  onChange={(e) => setIncludeImportEvents(e.target.checked)}
                />
                {t("outbound.includeImport")}
              </label>

              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="auth-mode">{t("outbound.authMode")}</Label>
                  <select
                    id="auth-mode"
                    className={FORM_SELECT_CLASS}
                    value={authMode}
                    onChange={(e) => setAuthMode(e.target.value as WebhookAuthMode)}
                  >
                    {AUTH_MODES.map((mode) => (
                      <option key={mode} value={mode}>
                        {t(`authModes.${mode}`)}
                      </option>
                    ))}
                  </select>
                </div>
                {authMode === "header" && (
                  <div className="space-y-2">
                    <Label htmlFor="auth-header-name">{t("outbound.headerName")}</Label>
                    <Input
                      id="auth-header-name"
                      value={authHeaderName}
                      onChange={(e) => setAuthHeaderName(e.target.value)}
                    />
                  </div>
                )}
              </div>

              {authModeChangedOnEdit && (
                <p className="text-[length:var(--text-xs)] text-[var(--fg-3)]">
                  {t("outbound.authModeRotateHint")}
                </p>
              )}

              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={outboundEnabled}
                  onChange={(e) => setOutboundEnabled(e.target.checked)}
                />
                {t("outbound.enabled")}
              </label>

              {outboundError && <p className="text-sm text-destructive">{outboundError}</p>}

              {revealedOutboundSecret && (
                <div className="rounded-md border border-amber-500/40 bg-amber-500/10 p-3 space-y-2">
                  <p className="text-sm font-medium">{t("outbound.secretReveal")}</p>
                  {authMode === "header" && (
                    <CopyButton value={revealedOutboundSecret} label={t("outbound.copySecret")} />
                  )}
                  {authMode === "hmac" && (
                    <CopyButton value={revealedOutboundSecret} label={t("outbound.copySigning")} />
                  )}
                  {authMode === "basic" && revealedBasicUser && revealedBasicPassword && (
                    <div className="flex flex-wrap gap-2">
                      <CopyButton
                        value={revealedBasicUser}
                        label={t("outbound.copyUsername")}
                      />
                      <CopyButton
                        value={revealedBasicPassword}
                        label={t("outbound.copyPassword")}
                      />
                    </div>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setOutboundFormOpen(false);
                      resetOutboundForm();
                    }}
                  >
                    {tCommon("close")}
                  </Button>
                </div>
              )}

              {!revealedOutboundSecret && (
                <div className="flex gap-2">
                  <Button type="submit" disabled={outboundPending}>
                    {outboundPending ? tCommon("saving") : tCommon("save")}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setOutboundFormOpen(false);
                      resetOutboundForm();
                    }}
                  >
                    {tCommon("cancel")}
                  </Button>
                </div>
              )}
            </form>
          )}

          <div className={ADMIN_TABLE_FRAME}>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("outbound.columns.name")}</TableHead>
                  <TableHead>{t("outbound.columns.url")}</TableHead>
                  <TableHead>{t("outbound.columns.auth")}</TableHead>
                  <TableHead>{t("outbound.columns.status")}</TableHead>
                  <TableHead className="text-right">{t("outbound.columns.actions")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {outbound.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-muted-foreground">
                      {t("outbound.empty")}
                    </TableCell>
                  </TableRow>
                ) : (
                  outbound.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell className="font-medium">{row.name}</TableCell>
                      <TableCell className="max-w-[240px] truncate text-muted-foreground">
                        {row.url}
                      </TableCell>
                      <TableCell>{t(`authModes.${row.authMode}`)}</TableCell>
                      <TableCell>
                        {row.enabled ? t("outbound.active") : t("outbound.disabled")}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setTestWebhookId(row.id);
                              setTestPayload(defaultTestPayload(organizationId));
                              setTestError(null);
                            }}
                          >
                            {t("outbound.test")}
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => openEditOutbound(row)}
                          >
                            {tCommon("edit")}
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={async () => {
                              await deleteOutboundWebhookAction(row.id);
                            }}
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          {testWebhookId && (
            <div className="rounded-lg border border-border bg-card p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-medium">{t("outbound.testPanel")}</h3>
                <Button type="button" variant="ghost" size="sm" onClick={() => setTestWebhookId(null)}>
                  {tCommon("close")}
                </Button>
              </div>
              <textarea
                className="min-h-[220px] w-full rounded-md border border-input bg-transparent p-3 font-mono text-xs"
                value={testPayload}
                onChange={(e) => setTestPayload(e.target.value)}
              />
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  disabled={testPending}
                  onClick={() => void handleTestSend(testWebhookId)}
                >
                  <Send className="size-3.5 mr-1" />
                  {testPending ? t("outbound.sending") : t("outbound.sendTest")}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setTestPayload(defaultTestPayload(organizationId))}
                >
                  {t("outbound.resetExample")}
                </Button>
              </div>
              {testError && <p className="text-sm text-destructive">{testError}</p>}
            </div>
          )}
        </section>
      )}

      {tab === "inbound" && (
        <section className="space-y-4">
          <div className="flex justify-end">
            <Button
              type="button"
              className={ADMIN_TOOLBAR_ACTION_BUTTON}
              onClick={() => {
                resetInboundForm();
                setInboundFormOpen(true);
              }}
            >
              <Plus className="size-4" aria-hidden />
              {t("inbound.create")}
            </Button>
          </div>

          {inboundFormOpen && (
            <form
              onSubmit={handleInboundSubmit}
              className="rounded-lg border border-border bg-card p-4 space-y-4"
            >
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="inbound-name">{t("inbound.name")}</Label>
                  <Input
                    id="inbound-name"
                    value={inboundName}
                    onChange={(e) => setInboundName(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="inbound-object">{t("inbound.object")}</Label>
                  <SearchableSelect
                    id="inbound-object"
                    options={objectOptions}
                    value={inboundSchemaId}
                    onValueChange={setInboundSchemaId}
                    placeholder={tSelect("objectPlaceholder")}
                    searchPlaceholder={tSelect("searchObjects")}
                    emptyLabel={tSelect("noObjects")}
                    aria-label={t("inbound.object")}
                  />
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="inbound-action">{t("inbound.action")}</Label>
                  <select
                    id="inbound-action"
                    className={FORM_SELECT_CLASS}
                    value={inboundAction}
                    onChange={(e) => setInboundAction(e.target.value as InboundWebhookAction)}
                  >
                    {INBOUND_ACTIONS.map((action) => (
                      <option key={action} value={action}>
                        {t(`inboundActions.${action}`)}
                      </option>
                    ))}
                  </select>
                </div>
                {(inboundAction === "update" || inboundAction === "upsert") && (
                  <div className="space-y-2">
                    <Label htmlFor="match-field">{t("inbound.matchField")}</Label>
                    <SearchableSelect
                      id="match-field"
                      options={matchFieldOptions}
                      value={matchFieldApiName}
                      onValueChange={setMatchFieldApiName}
                      placeholder={t("inbound.selectField")}
                      searchPlaceholder={tSelect("searchFields")}
                      emptyLabel={tSelect("noFields")}
                      aria-label={t("inbound.matchField")}
                    />
                  </div>
                )}
              </div>

              <div className="space-y-3">
                <Label>{t("inbound.mapping")}</Label>
                <div className="hidden gap-2 text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)] md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
                  <span>{t("inbound.mappingCrmField")}</span>
                  <span>{t("inbound.mappingJsonPath")}</span>
                  <span className="sr-only">Actions</span>
                </div>
                {mappingRows.map((row, index) => (
                  <div key={index} className="grid gap-2 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
                    <SearchableSelect
                      options={mappableFieldOptions}
                      value={row.field}
                      onValueChange={(value) => {
                        const next = [...mappingRows];
                        next[index] = { ...row, field: value };
                        setMappingRows(next);
                      }}
                      placeholder={t("inbound.selectField")}
                      searchPlaceholder={tSelect("searchFields")}
                      emptyLabel={tSelect("noFields")}
                      aria-label={t("inbound.mappingCrmField")}
                    />
                    <Input
                      value={row.path}
                      onChange={(e) => {
                        const next = [...mappingRows];
                        next[index] = { ...row, path: e.target.value };
                        setMappingRows(next);
                      }}
                      placeholder={t("inbound.mappingPathPlaceholder")}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-9"
                      onClick={() =>
                        setMappingRows((prev) => prev.filter((_, i) => i !== index))
                      }
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                ))}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={mappableFieldOptions.length === 0}
                  onClick={() => {
                    const used = new Set(mappingRows.map((row) => row.field));
                    const nextField =
                      mappableFields.find((field) => !used.has(field.apiName)) ??
                      mappableFields[0];
                    if (!nextField) {
                      return;
                    }
                    setMappingRows((prev) => [
                      ...prev,
                      { field: nextField.apiName, path: "" },
                    ]);
                  }}
                >
                  {t("inbound.addMapping")}
                </Button>
              </div>

              <div className="space-y-2">
                <Label htmlFor="inbound-profile">{t("inbound.profile")}</Label>
                <SearchableSelect
                  id="inbound-profile"
                  options={profileOptions}
                  value={inboundProfileId}
                  onValueChange={setInboundProfileId}
                  placeholder={tSelect("profilePlaceholder")}
                  searchPlaceholder={tSelect("searchProfiles")}
                  emptyLabel={tSelect("noProfiles")}
                  aria-label={t("inbound.profile")}
                />
              </div>

              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={inboundEnabled}
                  onChange={(e) => setInboundEnabled(e.target.checked)}
                />
                {t("inbound.enabled")}
              </label>

              {inboundError && <p className="text-sm text-destructive">{inboundError}</p>}

              {revealedInboundToken && revealedInboundUrl && (
                <div className="rounded-md border border-amber-500/40 bg-amber-500/10 p-3 space-y-2">
                  <p className="text-sm font-medium">{t("inbound.tokenReveal")}</p>
                  <CopyButton value={revealedInboundToken} label={t("inbound.copyToken")} />
                  <CopyButton value={revealedInboundUrl} label={t("inbound.copyUrl")} />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setInboundFormOpen(false);
                      resetInboundForm();
                    }}
                  >
                    {tCommon("close")}
                  </Button>
                </div>
              )}

              {!revealedInboundToken && (
                <div className="flex gap-2">
                  <Button type="submit" disabled={inboundPending}>
                    {inboundPending ? tCommon("saving") : tCommon("save")}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setInboundFormOpen(false);
                      resetInboundForm();
                    }}
                  >
                    {tCommon("cancel")}
                  </Button>
                </div>
              )}
            </form>
          )}

          <div className={ADMIN_TABLE_FRAME}>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("inbound.columns.name")}</TableHead>
                  <TableHead>{t("inbound.columns.object")}</TableHead>
                  <TableHead>{t("inbound.columns.action")}</TableHead>
                  <TableHead>{t("inbound.columns.url")}</TableHead>
                  <TableHead className="text-right">{t("inbound.columns.actions")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {inbound.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-muted-foreground">
                      {t("inbound.empty")}
                    </TableCell>
                  </TableRow>
                ) : (
                  inbound.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell className="font-medium">{row.name}</TableCell>
                      <TableCell>{row.targetSchemaLabel}</TableCell>
                      <TableCell>{t(`inboundActions.${row.action}`)}</TableCell>
                      <TableCell>
                        <CopyButton
                          value={`${baseUrl}/api/webhooks/inbound/${row.id}`}
                          label={t("inbound.copyUrl")}
                        />
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => openEditInbound(row)}
                          >
                            {tCommon("edit")}
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={async () => {
                              await deleteInboundWebhookAction(row.id);
                            }}
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </section>
      )}

      {tab === "logs" && (
        <section className="space-y-4">
          <div className="grid gap-3 md:grid-cols-4">
            <select
              className="flex h-9 rounded-md border border-input bg-transparent px-3 text-sm"
              value={logDirection}
              onChange={(e) => setLogDirection(e.target.value as typeof logDirection)}
            >
              <option value="all">{t("logs.directionAll")}</option>
              <option value="outbound">{t("logs.directionOutbound")}</option>
              <option value="inbound">{t("logs.directionInbound")}</option>
            </select>
            <select
              className="flex h-9 rounded-md border border-input bg-transparent px-3 text-sm"
              value={logStatus}
              onChange={(e) => setLogStatus(e.target.value as typeof logStatus)}
            >
              <option value="all">{t("logs.statusAll")}</option>
              <option value="success">{t("logs.statusSuccess")}</option>
              <option value="failed">{t("logs.statusFailed")}</option>
              <option value="pending">{t("logs.statusPending")}</option>
            </select>
            <Input type="date" value={logDateFrom} onChange={(e) => setLogDateFrom(e.target.value)} />
            <Input type="date" value={logDateTo} onChange={(e) => setLogDateTo(e.target.value)} />
          </div>
          <div className="flex items-center gap-2">
            <Button type="button" size="sm" disabled={logsPending} onClick={() => void refreshLogs()}>
              <RefreshCw className="size-3.5 mr-1" />
              {t("logs.refresh")}
            </Button>
            <span className="text-xs text-muted-foreground">
              {t("logs.total", { count: logsTotal })}
            </span>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className={ADMIN_TABLE_FRAME}>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("logs.columns.time")}</TableHead>
                    <TableHead>{t("logs.columns.direction")}</TableHead>
                    <TableHead>{t("logs.columns.webhook")}</TableHead>
                    <TableHead>{t("logs.columns.event")}</TableHead>
                    <TableHead>{t("logs.columns.status")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {logs.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-muted-foreground">
                        {t("logs.empty")}
                      </TableCell>
                    </TableRow>
                  ) : (
                    logs.map((row) => (
                      <TableRow
                        key={row.id}
                        className={cn(
                          "cursor-pointer",
                          selectedLog?.id === row.id && "bg-muted/50",
                        )}
                        onClick={() => setSelectedLog(row)}
                      >
                        <TableCell>{formatSchemaDate(row.createdAt)}</TableCell>
                        <TableCell className="capitalize">{row.direction}</TableCell>
                        <TableCell className="max-w-[140px] truncate">
                          {row.webhookName ?? t("logs.deletedWebhook")}
                        </TableCell>
                        <TableCell className="max-w-[160px] truncate">{row.eventType}</TableCell>
                        <TableCell>{row.status}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>

            <div className="rounded-lg border border-border bg-card p-4 space-y-3 min-h-[280px]">
              {!selectedLog ? (
                <p className="text-sm text-muted-foreground">{t("logs.selectRow")}</p>
              ) : (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-medium">{t("logs.detail")}</h3>
                      {selectedLog.webhookName && (
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {selectedLog.webhookName}
                        </p>
                      )}
                    </div>
                    {selectedLog.direction === "outbound" && selectedLog.status === "failed" && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => void retryWebhookLogAction(selectedLog.id).then(refreshLogs)}
                      >
                        {t("logs.retry")}
                      </Button>
                    )}
                  </div>
                  {selectedLog.inboundAction && (
                    <p className="text-sm">
                      {t(`logs.outcome.${selectedLog.inboundAction}`)}
                      {selectedLog.recordId && selectedLog.schemaId && (
                        <>
                          {" — "}
                          <Link
                            href={`/dashboard/operations?schemaId=${selectedLog.schemaId}&recordId=${selectedLog.recordId}`}
                            className="text-primary underline"
                          >
                            {t("logs.openRecord")}
                          </Link>
                        </>
                      )}
                    </p>
                  )}
                  {selectedLog.error && (
                    <p className="text-sm text-destructive">{selectedLog.error}</p>
                  )}
                  <div>
                    <p className="text-xs font-medium mb-1">{t("logs.payload")}</p>
                    <pre className="max-h-40 overflow-auto rounded bg-muted p-2 text-xs">
                      {JSON.stringify(selectedLog.requestPayload, null, 2)}
                    </pre>
                  </div>
                  {selectedLog.mappedFields && (
                    <div>
                      <p className="text-xs font-medium mb-1">{t("logs.mappedFields")}</p>
                      <pre className="max-h-32 overflow-auto rounded bg-muted p-2 text-xs">
                        {JSON.stringify(selectedLog.mappedFields, null, 2)}
                      </pre>
                    </div>
                  )}
                  {(selectedLog.responseBody || selectedLog.responseStatus) && (
                    <div>
                      <p className="text-xs font-medium mb-1">
                        {t("logs.response")} ({selectedLog.responseStatus ?? "—"})
                      </p>
                      <pre className="max-h-32 overflow-auto rounded bg-muted p-2 text-xs">
                        {selectedLog.responseBody}
                      </pre>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
