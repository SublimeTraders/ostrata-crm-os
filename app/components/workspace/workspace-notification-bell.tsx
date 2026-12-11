"use client";

import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  useTransition,
  type CSSProperties,
} from "react";
import { createPortal } from "react-dom";
import { Bell, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

import {
  clearAllWorkspaceNotificationsAction,
  deleteWorkspaceNotificationAction,
  listWorkspaceNotificationsAction,
} from "@/app/[locale]/dashboard/notification-actions";
import { useRouter } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

type NotificationItem = {
  id: string;
  title: string;
  body: string;
  type: string;
  readAt: string | null;
  createdAt: string;
  metadata: Record<string, unknown>;
};

const POLL_MS = 15_000;
const TOAST_MS = 6_000;

function hrefFromMetadata(metadata: Record<string, unknown>): string | null {
  const href = metadata.href;
  return typeof href === "string" && href.trim() ? href.trim() : null;
}

function linkTextFromMetadata(metadata: Record<string, unknown>): string | null {
  const linkText = metadata.linkText;
  return typeof linkText === "string" && linkText.trim() ? linkText.trim() : null;
}

function taskReminderRecordName(item: NotificationItem): string {
  const fromMeta = item.metadata.recordName;
  if (typeof fromMeta === "string" && fromMeta.trim()) {
    return fromMeta.trim();
  }
  const quoted = item.body.match(/[“"«]\s*(.+?)\s*[”"»]/);
  if (quoted?.[1]?.trim()) {
    return quoted[1].trim();
  }
  return item.body.trim() || item.title.trim();
}

function displayNotificationCopy(
  item: NotificationItem,
  t: (key: string, values?: Record<string, string>) => string,
): { title: string; body: string } {
  if (item.type === "task_reminder") {
    return {
      title: t("taskReminderTitle"),
      body: t("taskReminderBody", { name: taskReminderRecordName(item) }),
    };
  }
  return { title: item.title, body: item.body };
}

function mapRealtimeNotification(row: Record<string, unknown>): NotificationItem | null {
  const id = typeof row.id === "string" ? row.id : null;
  if (!id) return null;
  return {
    id,
    title: typeof row.title === "string" ? row.title : "",
    body: typeof row.body === "string" ? row.body : "",
    type: typeof row.type === "string" ? row.type : "",
    readAt: typeof row.read_at === "string" ? row.read_at : null,
    createdAt: typeof row.created_at === "string" ? row.created_at : new Date().toISOString(),
    metadata:
      row.metadata && typeof row.metadata === "object" && !Array.isArray(row.metadata)
        ? (row.metadata as Record<string, unknown>)
        : {},
  };
}

/** Normalize stored href for next-intl router (logical EN pathname + query). */
function toAppRouterHref(href: string, locale: string): string {
  const trimmed = href.trim();
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }

  try {
    const url = new URL(trimmed, "http://local");
    let pathname = url.pathname;

    if (pathname.startsWith(`/${locale}/`)) {
      pathname = pathname.slice(locale.length + 1);
    } else if (pathname.startsWith("/fr/")) {
      pathname = pathname.slice(3);
    }

    if (pathname.startsWith("/tableau-de-bord/")) {
      pathname = pathname.replace(/^\/tableau-de-bord/, "/dashboard");
      pathname = pathname.replace(/\/vues\//, "/views/");
      pathname = pathname.replace(/\/operations$/, "/operations");
    }

    return `${pathname}${url.search}${url.hash}`;
  } catch {
    return trimmed;
  }
}

function openNotificationHref(
  href: string,
  locale: string,
  router: ReturnType<typeof useRouter>,
) {
  if (/^https?:\/\//i.test(href)) {
    window.open(href, "_blank", "noopener,noreferrer");
    return;
  }
  router.push(toAppRouterHref(href, locale) as never);
}

export function WorkspaceNotificationBell() {
  const t = useTranslations("notifications");
  const locale = useLocale();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [toast, setToast] = useState<NotificationItem | null>(null);
  const [pending, startTransition] = useTransition();
  const [panelStyle, setPanelStyle] = useState<CSSProperties | undefined>();
  const knownIdsRef = useRef<Set<string>>(new Set());
  const panelRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useEffectEvent((item: NotificationItem) => {
    setToast(item);
    if (toastTimerRef.current != null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast((current) => (current?.id === item.id ? null : current));
      toastTimerRef.current = null;
    }, TOAST_MS);
  });

  const refresh = useEffectEvent(() => {
    startTransition(async () => {
      const result = await listWorkspaceNotificationsAction(40);
      if (!result.ok) return;
      const prev = knownIdsRef.current;
      const nextIds = new Set(result.items.map((item) => item.id));
      if (prev.size > 0) {
        const newest = result.items.find((item) => !prev.has(item.id));
        if (newest) {
          showToast(newest);
        }
      }
      knownIdsRef.current = nextIds;
      setItems(result.items);
      setUnreadCount(result.unreadCount);
    });
  });

  const positionPanel = () => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const width = Math.min(22 * 16, window.innerWidth - 16);
    const right = Math.max(8, window.innerWidth - rect.right);
    setPanelStyle({
      top: rect.bottom + 8,
      right,
      width,
    });
  };

  useEffect(() => {
    refresh();
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        refresh();
      }
    }, POLL_MS);

    function onVisibility() {
      if (document.visibilityState === "visible") {
        refresh();
      }
    }
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisibility);
      if (toastTimerRef.current != null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const supabase = createClient();
    let cancelled = false;
    let channel: ReturnType<typeof supabase.channel> | null = null;

    void (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user || cancelled) return;

      channel = supabase
        .channel(`workspace-notifications:${user.id}`)
        .on(
          "postgres_changes",
          {
            event: "INSERT",
            schema: "public",
            table: "workspace_notifications",
            filter: `user_id=eq.${user.id}`,
          },
          (payload) => {
            const mapped = mapRealtimeNotification(payload.new as Record<string, unknown>);
            if (!mapped) return;
            if (knownIdsRef.current.has(mapped.id)) return;
            knownIdsRef.current = new Set(knownIdsRef.current).add(mapped.id);
            setItems((prev) => [mapped, ...prev.filter((row) => row.id !== mapped.id)]);
            if (!mapped.readAt) {
              setUnreadCount((count) => count + 1);
            }
            showToast(mapped);
          },
        )
        .on(
          "postgres_changes",
          {
            event: "DELETE",
            schema: "public",
            table: "workspace_notifications",
          },
          (payload) => {
            const oldRow = payload.old as Record<string, unknown>;
            const id = typeof oldRow.id === "string" ? oldRow.id : null;
            if (!id || !knownIdsRef.current.has(id)) return;
            const nextKnown = new Set(knownIdsRef.current);
            nextKnown.delete(id);
            knownIdsRef.current = nextKnown;
            setItems((prev) => {
              const removed = prev.find((row) => row.id === id);
              const next = prev.filter((row) => row.id !== id);
              if (removed && !removed.readAt) {
                setUnreadCount((count) => Math.max(0, count - 1));
              }
              return next;
            });
            setToast((current) => (current?.id === id ? null : current));
          },
        )
        .subscribe();
    })();

    return () => {
      cancelled = true;
      if (channel) {
        void supabase.removeChannel(channel);
      }
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    positionPanel();
    function onPointerDown(event: MouseEvent) {
      const target = event.target as Node;
      if (triggerRef.current?.contains(target)) return;
      if (panelRef.current?.contains(target)) return;
      setOpen(false);
    }
    function onReposition() {
      positionPanel();
    }
    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("resize", onReposition);
    window.addEventListener("scroll", onReposition, true);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("resize", onReposition);
      window.removeEventListener("scroll", onReposition, true);
    };
  }, [open]);

  const visible = items.slice(0, 5);
  const rest = items.slice(5);
  const toastCopy = toast ? displayNotificationCopy(toast, t) : null;
  const canPortal = typeof document !== "undefined";

  const toastNode =
    toast && toastCopy ? (
      <div className="nav-notification-toast" role="status">
        <p className="nav-notification-toast-title">{toastCopy.title}</p>
        {toastCopy.body ? (
          <p className="nav-notification-toast-body">{toastCopy.body}</p>
        ) : null}
      </div>
    ) : null;

  const panelNode = open ? (
    <div
      ref={panelRef}
      className="nav-notification-panel"
      role="dialog"
      aria-label={t("title")}
      style={panelStyle}
    >
      <div className="nav-notification-panel-header">
        <p className="nav-notification-panel-title">{t("title")}</p>
        <button
          type="button"
          className="nav-notification-clear-all"
          disabled={pending || items.length === 0}
          onClick={() => {
            startTransition(async () => {
              const result = await clearAllWorkspaceNotificationsAction();
              if (!result.ok) {
                // eslint-disable-next-line react-hooks/rules-of-hooks -- refresh from useEffectEvent, called in transition callback
                refresh();
                return;
              }
              setItems([]);
              setUnreadCount(0);
              knownIdsRef.current = new Set();
              setToast(null);
            });
          }}
        >
          {t("clearAll")}
        </button>
      </div>

      <div className="nav-notification-panel-body">
        {items.length === 0 ? (
          <p className="nav-notification-empty">{t("empty")}</p>
        ) : (
          <ul className="nav-notification-list">
            {[...visible, ...rest].map((item) => {
              const href = hrefFromMetadata(item.metadata);
              const linkLabel =
                linkTextFromMetadata(item.metadata) ?? (href ? t("openLink") : null);
              const unread = !item.readAt;
              const copy = displayNotificationCopy(item, t);
              return (
                <li key={item.id} className="nav-notification-item">
                  <button
                    type="button"
                    className="nav-notification-item-main"
                    onClick={() => {
                      if (href) {
                        openNotificationHref(href, locale, router);
                      }
                      setOpen(false);
                    }}
                  >
                    <p
                      className={cn(
                        "nav-notification-item-title",
                        unread && "nav-notification-item-title--unread",
                      )}
                    >
                      {copy.title}
                    </p>
                    {copy.body ? (
                      <p className="nav-notification-item-body">{copy.body}</p>
                    ) : null}
                    {href && linkLabel ? (
                      <span className="nav-notification-item-link">{linkLabel}</span>
                    ) : null}
                  </button>
                  <button
                    type="button"
                    className="nav-notification-item-clear"
                    aria-label={t("clearOne")}
                    onClick={() => {
                      startTransition(async () => {
                        const result = await deleteWorkspaceNotificationAction(item.id);
                        if (!result.ok) {
                          // eslint-disable-next-line react-hooks/rules-of-hooks -- refresh from useEffectEvent, called in transition callback
                          refresh();
                          return;
                        }
                        setItems((prev) => prev.filter((row) => row.id !== item.id));
                        setUnreadCount((count) => Math.max(0, count - (unread ? 1 : 0)));
                        knownIdsRef.current.delete(item.id);
                      });
                    }}
                  >
                    <X width={14} height={14} strokeWidth={1.75} aria-hidden />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  ) : null;

  return (
    <div className="nav-notification-bell">
      {toastNode && canPortal ? createPortal(toastNode, document.body) : toastNode}

      <button
        ref={triggerRef}
        type="button"
        className={cn("nav-notification-trigger", open && "nav-notification-trigger--open")}
        aria-label={t("bellLabel")}
        aria-expanded={open}
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) {
            positionPanel();
            // eslint-disable-next-line react-hooks/rules-of-hooks -- refresh from useEffectEvent, safe in event handler
            refresh();
          }
        }}
      >
        <Bell width={20} height={20} strokeWidth={1.75} aria-hidden />
        {unreadCount > 0 ? (
          <span className="nav-notification-badge">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        ) : null}
      </button>

      {panelNode && canPortal ? createPortal(panelNode, document.body) : panelNode}
    </div>
  );
}
