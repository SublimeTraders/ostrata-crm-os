"use client";

import * as React from "react";

import { getTelegramRecordViewAction } from "@/app/[locale]/telegram/actions";
import { PilotRecordCardItem } from "@/components/operations/pilot-record-card";
import { TelegramMiniAppHeader } from "@/components/telegram/telegram-mini-app-header";
import { TelegramMiniAppShell } from "@/components/telegram/telegram-mini-app-shell";
import { TelegramTabBar } from "@/components/telegram/telegram-tab-bar";
import type {
  PilotRecordCard as PilotRecordCardType,
  PilotRecordListField,
  PilotRecordPermissions,
} from "@/lib/operations/types";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";

type TelegramRecordViewProps = {
  recordId: string;
};

export function TelegramRecordView({ recordId }: TelegramRecordViewProps) {
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [schemaId, setSchemaId] = React.useState<string | null>(null);
  const [schemaName, setSchemaName] = React.useState("");
  const [permissions, setPermissions] = React.useState<PilotRecordPermissions | null>(null);
  const [schemas, setSchemas] = React.useState<CustomObjectSchemaListItem[]>([]);
  const [record, setRecord] = React.useState<PilotRecordCardType | null>(null);
  const [fields, setFields] = React.useState<PilotRecordListField[]>([]);

  React.useEffect(() => {
    async function load() {
      setLoading(true);
      setError(null);

      const recordResult = await getTelegramRecordViewAction(recordId);

      if (!recordResult.ok) {
        setError(recordResult.error);
        setLoading(false);
        return;
      }

      setSchemaId(recordResult.schemaId);
      setSchemaName(recordResult.schemaName);
      setFields(recordResult.fields);
      setRecord(recordResult.record);
      setPermissions(recordResult.permissions);
      setSchemas(recordResult.schemas);
      setLoading(false);
    }
    void load();
  }, [recordId]);

  const headerTitle = record?.name ?? (loading ? "Loading…" : schemaName || "Record");

  return (
    <TelegramMiniAppShell>
      <div className="operations-sidebar-inner telegram-mini-app-pane">
        <TelegramMiniAppHeader
          eyebrow={schemaName || "Record"}
          title={headerTitle}
          hint="Edit fields inline"
          backHref="/telegram"
        />
        <main className="telegram-mini-app-main telegram-mini-app-record-body">
          {loading ? (
            <p className="pilot-related-panel-status">Loading record…</p>
          ) : error ? (
            <p className="pilot-related-panel-status pilot-related-panel-status--error">{error}</p>
          ) : record && schemaId && permissions ? (
            <div className="pilot-record-detail-host pilot-record-detail-host--open">
              <div className="pilot-record-detail-host-main">
                <div className="pilot-record-list">
                  <PilotRecordCardItem
                    record={record}
                    schemaId={schemaId}
                    schemaName={schemaName}
                    fields={fields}
                    permissions={permissions}
                    schemas={schemas}
                    expanded
                    onToggle={() => undefined}
                    onUpdated={setRecord}
                    embeddedInPanel
                  />
                </div>
              </div>
            </div>
          ) : null}
        </main>
      </div>
      <TelegramTabBar />
    </TelegramMiniAppShell>
  );
}
