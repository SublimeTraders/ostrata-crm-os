import type { MarketingSectionIconId } from "@/lib/site/pages/types";
import { cn } from "@/lib/utils";

type MarketingSectionIconProps = {
  id: MarketingSectionIconId;
  className?: string;
  /** When false, animations stay paused (e.g. before scroll reveal). */
  active?: boolean;
};

export function MarketingSectionIcon({
  id,
  className,
  active = true,
}: MarketingSectionIconProps) {
  const props = {
    className: cn("marketing-story-svg", "mkt-icon", `mkt-icon--${id}`, className),
    "data-icon": id,
    "data-active": active ? "true" : "false",
    width: 28,
    height: 28,
    viewBox: "0 0 28 28",
    fill: "none",
    xmlns: "http://www.w3.org/2000/svg",
    "aria-hidden": true as const,
  };

  switch (id) {
    case "workflow":
      return (
        <svg {...props}>
          <rect className="mkt-wf-row mkt-wf-row--1" x="3" y="4" width="22" height="5" rx="1.5" stroke="currentColor" strokeWidth="1.5" />
          <rect className="mkt-wf-row mkt-wf-row--2" x="3" y="11.5" width="14" height="5" rx="1.5" stroke="currentColor" strokeWidth="1.5" />
          <rect className="mkt-wf-row mkt-wf-row--3" x="3" y="19" width="18" height="5" rx="1.5" stroke="currentColor" strokeWidth="1.5" />
          <path className="mkt-wf-plus-h" d="M21 14h4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          <path className="mkt-wf-plus-v" d="M23 12v4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
    case "commands":
      return (
        <svg {...props}>
          <path className="mkt-cmd-line mkt-cmd-line--1" d="M6 9h16" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          <path className="mkt-cmd-line mkt-cmd-line--2" d="M6 14h10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          <path className="mkt-cmd-line mkt-cmd-line--3" d="M6 19h13" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          <path className="mkt-cmd-cursor" d="M20 17l3 2-3 2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "thread":
      return (
        <svg {...props}>
          <path
            className="mkt-thread-bubble"
            d="M7 6h14a2 2 0 012 2v7a2 2 0 01-2 2H12l-4 4v-4H7a2 2 0 01-2-2V8a2 2 0 012-2z"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path className="mkt-thread-line mkt-thread-line--1" d="M10 11h8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          <path className="mkt-thread-line mkt-thread-line--2" d="M10 14h5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
    case "schema":
      return (
        <svg {...props}>
          <ellipse className="mkt-schema-layer mkt-schema-layer--1" cx="14" cy="7" rx="8" ry="3" stroke="currentColor" strokeWidth="1.5" />
          <path className="mkt-schema-layer mkt-schema-layer--2" d="M6 7v7c0 1.7 3.6 3 8 3s8-1.3 8-3V7" stroke="currentColor" strokeWidth="1.5" />
          <path className="mkt-schema-layer mkt-schema-layer--3" d="M6 14v7c0 1.7 3.6 3 8 3s8-1.3 8-3v-7" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      );
    case "shield":
      return (
        <svg {...props}>
          <path
            className="mkt-shield-body"
            d="M14 4l8 3v6c0 5-3.5 8.5-8 11-4.5-2.5-8-6-8-11V7l8-3z"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path
            className="mkt-shield-check"
            d="M10.5 14l2.2 2.2L17.5 11.5"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
      );
    case "chart":
      return (
        <svg {...props}>
          <path className="mkt-chart-axis-y" d="M5 23V5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          <path className="mkt-chart-axis-x" d="M5 23h18" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          <rect className="mkt-chart-bar mkt-chart-bar--1" x="8" y="14" width="3" height="9" rx="0.5" fill="currentColor" opacity="0.35" />
          <rect className="mkt-chart-bar mkt-chart-bar--2" x="13" y="10" width="3" height="13" rx="0.5" fill="currentColor" opacity="0.55" />
          <rect className="mkt-chart-bar mkt-chart-bar--3" x="18" y="6" width="3" height="17" rx="0.5" fill="currentColor" opacity="0.85" />
        </svg>
      );
    case "pin":
      return (
        <svg {...props}>
          <path className="mkt-pin-stem" d="M14 4v12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          <path className="mkt-pin-head" d="M10 10h8l-2 4H12l-2-4z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
          <circle className="mkt-pin-dot" cx="14" cy="21" r="2" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      );
    case "objects":
      return (
        <svg {...props}>
          <rect className="mkt-obj-node mkt-obj-node--1" x="4" y="5" width="9" height="9" rx="2" stroke="currentColor" strokeWidth="1.5" />
          <rect className="mkt-obj-node mkt-obj-node--2" x="15" y="5" width="9" height="9" rx="2" stroke="currentColor" strokeWidth="1.5" />
          <rect className="mkt-obj-node mkt-obj-node--3" x="9.5" y="16" width="9" height="9" rx="2" stroke="currentColor" strokeWidth="1.5" />
          <path className="mkt-obj-link mkt-obj-link--1" d="M13 9.5h2.5M18.5 14v2" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" opacity="0.5" />
        </svg>
      );
    case "link":
      return (
        <svg {...props}>
          <path
            className="mkt-link-ring mkt-link-ring--a"
            d="M11 17a4 4 0 010-5.7l2.3-2.3a4 4 0 015.7 5.7l-1.2 1.2"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <path
            className="mkt-link-ring mkt-link-ring--b"
            d="M17 11a4 4 0 010 5.7l-2.3 2.3a4 4 0 01-5.7-5.7l1.2-1.2"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
      );
    case "google":
      return (
        <svg {...props}>
          <circle className="mkt-google-globe" cx="14" cy="14" r="9" stroke="currentColor" strokeWidth="1.5" />
          <path className="mkt-google-meridian" d="M14 5v18" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" opacity="0.5" />
          <path className="mkt-google-equator" d="M5 14h18" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" opacity="0.5" />
          <path className="mkt-google-orbit" d="M8 9.5c2-2 4.5-3 6-3M20 18.5c-2 2-4.5 3-6 3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
    case "users":
      return (
        <svg {...props}>
          <circle className="mkt-user mkt-user--primary" cx="11" cy="10" r="3.5" stroke="currentColor" strokeWidth="1.5" />
          <path className="mkt-user mkt-user--primary-body" d="M4.5 22c0-3.6 2.9-6.5 6.5-6.5S17.5 18.4 17.5 22" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          <circle className="mkt-user mkt-user--secondary" cx="19" cy="9" r="2.5" stroke="currentColor" strokeWidth="1.5" />
          <path className="mkt-user mkt-user--secondary-body" d="M16 22c.4-2.2 2-3.8 4.5-4.2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
    case "pipeline":
      return (
        <svg {...props}>
          <path className="mkt-pipe-stage mkt-pipe-stage--1" d="M4 8h6v4H4z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
          <path className="mkt-pipe-stage mkt-pipe-stage--2" d="M11 14h6v4h-6z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
          <path className="mkt-pipe-stage mkt-pipe-stage--3" d="M18 6h6v6h-6z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
          <path className="mkt-pipe-flow mkt-pipe-flow--1" d="M10 10h1.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          <path className="mkt-pipe-flow mkt-pipe-flow--2" d="M17 12h1.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
    case "phone":
      return (
        <svg {...props}>
          <path
            className="mkt-phone-handset"
            d="M9.5 6.5c2.2 4.4 4.6 6.8 9 9l2-2.5a1.5 1.5 0 011.4-.4c1.5.5 3.2.8 4.8.8a1.5 1.5 0 011.5 1.5V21a1.5 1.5 0 01-1.5 1.5C11.8 22.5 5.5 16.2 5.5 8A1.5 1.5 0 017 6.5h2.8a1.5 1.5 0 011.4.9l.3 1.1z"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinejoin="round"
            transform="scale(0.82) translate(2 1)"
          />
          <path className="mkt-phone-ring mkt-phone-ring--1" d="M3 4.5c1.2 0 2.2 1 2.2 2.2" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" opacity="0.55" />
          <path className="mkt-phone-ring mkt-phone-ring--2" d="M1.5 2.5c2.2 0 4 1.8 4 4" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" opacity="0.35" />
        </svg>
      );
    case "calendar":
      return (
        <svg {...props}>
          <rect className="mkt-cal-frame" x="5" y="6" width="18" height="17" rx="2" stroke="currentColor" strokeWidth="1.5" />
          <path className="mkt-cal-header" d="M9 4v4M19 4v4M5 11h18" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          <rect className="mkt-cal-day" x="9" y="14" width="4" height="4" rx="0.5" fill="currentColor" opacity="0.4" />
        </svg>
      );
    case "handshake":
      return (
        <svg {...props}>
          <path className="mkt-handshake-path" d="M5 15l4-4 3 3 5-6 6 5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          <path className="mkt-handshake-base mkt-handshake-base--l" d="M5 19h5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          <path className="mkt-handshake-base mkt-handshake-base--r" d="M18 19h5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
    case "target":
      return (
        <svg {...props}>
          <circle className="mkt-target-ring mkt-target-ring--outer" cx="14" cy="14" r="9" stroke="currentColor" strokeWidth="1.5" />
          <circle className="mkt-target-ring mkt-target-ring--mid" cx="14" cy="14" r="5" stroke="currentColor" strokeWidth="1.5" opacity="0.6" />
          <circle className="mkt-target-core" cx="14" cy="14" r="1.5" fill="currentColor" />
        </svg>
      );
    case "rocket":
      return (
        <svg {...props}>
          <path className="mkt-rocket-body" d="M14 5c3 4 4 8 4 12 0 2-1.5 4-4 4s-4-2-4-4c0-4 1-8 4-12z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
          <path className="mkt-rocket-fin mkt-rocket-fin--l" d="M11 19l-2 4 5-2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          <path className="mkt-rocket-fin mkt-rocket-fin--r" d="M17 19l2 4-5-2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          <circle className="mkt-rocket-window" cx="14" cy="13" r="1.5" fill="currentColor" />
          <path className="mkt-rocket-flame" d="M14 21v2M12 22.5h4" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" opacity="0.65" />
        </svg>
      );
    case "store":
      return (
        <svg {...props}>
          <path className="mkt-store-awning" d="M5 11l2-6h14l2 6" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
          <rect className="mkt-store-body" x="6" y="11" width="16" height="11" rx="1.5" stroke="currentColor" strokeWidth="1.5" />
          <path className="mkt-store-door" d="M11 15h6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
    default:
      return null;
  }
}
