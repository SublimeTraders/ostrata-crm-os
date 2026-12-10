"use client";

import { useTranslations } from "next-intl";
import * as React from "react";

import {
  approveRegistryChangesAction,
  dismissRegistryChangesAction,
  getRegistryPendingEventsAction,
} from "@/app/[locale]/dashboard/(configure)/integrations/actions";
import { Button } from "@/components/ui/button";
import { BODACC_ATTRIBUTION_LINE } from "@/lib/integrations/registry/attribution";

type PendingEvent = {
  id: string;
  summary: string | null;
  published_at: string | null;
};

type Props = {
  recordId: string;
  schemaName: string;
  bodaccAlert: boolean;
};

export function RegistryPendingChangesBanner({ recordId, schemaName, bodaccAlert }: Props) {
  const t = useTranslations("configure.records.registryPendingChanges");
  const [events, setEvents] = React.useState<PendingEvent[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [pending, setPending] = React.useState(false);
  const [message, setMessage] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (schemaName !== "Companies" || !bodaccAlert) {
      setEvents([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    void getRegistryPendingEventsAction(recordId).then((result) => {
      if (cancelled) return;
      setLoading(false);
      if (result.ok) {
        setEvents(result.events as PendingEvent[]);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [recordId, schemaName, bodaccAlert]);

  if (schemaName !== "Companies" || (!bodaccAlert && events.length === 0)) {
    return null;
  }

  async function handleApprove() {
    setPending(true);
    setMessage(null);
    const result = await approveRegistryChangesAction({
      recordId,
      eventIds: events.map((e) => e.id),
    });
    setPending(false);
    if ("error" in result && result.error) {
      setMessage(String(result.error));
      return;
    }
    setEvents([]);
    setMessage(t("approve"));
  }

  async function handleDismiss() {
    setPending(true);
    setMessage(null);
    const result = await dismissRegistryChangesAction({
      recordId,
      eventIds: events.map((e) => e.id),
    });
    setPending(false);
    if ("error" in result && result.error) {
      setMessage(String(result.error));
      return;
    }
    setEvents([]);
    setMessage(t("dismiss"));
  }

  return (
    <div className="mb-3 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-3 text-sm">
      <p className="font-medium">{t("title")}</p>
      <p className="mt-1 text-[color:var(--muted-foreground)]">{t("description")}</p>
      {loading ? <p className="mt-2">{t("approving")}</p> : null}
      {events.length > 0 ? (
        <ul className="mt-2 space-y-1">
          {events.map((event) => (
            <li key={event.id}>
              <span className="font-medium">{t("eventSummary")}:</span>{" "}
              {event.summary ?? event.id}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2">{t("empty")}</p>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button size="sm" disabled={pending || events.length === 0} onClick={() => void handleApprove()}>
          {pending ? t("approving") : t("approve")}
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={pending || events.length === 0}
          onClick={() => void handleDismiss()}
        >
          {pending ? t("dismissing") : t("dismiss")}
        </Button>
      </div>
      <p className="mt-2 text-xs text-[color:var(--muted-foreground)]">{t("attribution")}</p>
      <p className="text-xs text-[color:var(--muted-foreground)]">{BODACC_ATTRIBUTION_LINE}</p>
      {message ? <p className="mt-2">{message}</p> : null}
    </div>
  );
}
