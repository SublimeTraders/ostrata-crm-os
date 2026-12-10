"use client";

import {
  Calendar,
  Key,
  LayoutDashboard,
  MessageSquare,
  Shield,
  Sparkles,
  Terminal,
  Users,
  type LucideIcon,
} from "lucide-react";

type SideIcon = {
  id: string;
  Icon: LucideIcon;
  top: string;
  inset: string;
  size: "sm" | "md" | "lg";
};

const LEFT_ICONS: SideIcon[] = [
  { id: "members", Icon: Users, top: "8%", inset: "10%", size: "md" },
  { id: "permissions", Icon: Shield, top: "28%", inset: "6%", size: "lg" },
  { id: "operations", Icon: MessageSquare, top: "48%", inset: "14%", size: "sm" },
  { id: "guide", Icon: Sparkles, top: "68%", inset: "8%", size: "md" },
];

const RIGHT_ICONS: SideIcon[] = [
  { id: "views", Icon: LayoutDashboard, top: "6%", inset: "8%", size: "lg" },
  { id: "calendar", Icon: Calendar, top: "26%", inset: "12%", size: "sm" },
  { id: "commands", Icon: Terminal, top: "46%", inset: "6%", size: "md" },
  { id: "api", Icon: Key, top: "66%", inset: "10%", size: "md" },
];

function Side({ icons, side }: { icons: SideIcon[]; side: "left" | "right" }) {
  return (
    <div className={`help-hero-icons-side help-hero-icons-side--${side}`}>
      {icons.map(({ id, Icon, top, inset, size }) => (
        <div
          key={id}
          className={`help-hero-icon help-hero-icon--${size}`}
          style={{ top, [side === "left" ? "left" : "right"]: inset }}
        >
          <span className="help-hero-icon-badge">
            <Icon strokeWidth={2} aria-hidden />
          </span>
        </div>
      ))}
    </div>
  );
}

export function HelpHeroSideIcons() {
  return (
    <div className="help-hero-icons" aria-hidden="true">
      <Side icons={LEFT_ICONS} side="left" />
      <Side icons={RIGHT_ICONS} side="right" />
    </div>
  );
}
