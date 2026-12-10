"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MessageSquare, List } from "lucide-react";

import { cn } from "@/lib/utils";

const TABS = [
  { href: "/telegram", label: "Chat", icon: MessageSquare, exact: true },
  { href: "/telegram/threads", label: "Threads", icon: List, exact: false },
] as const;

export function TelegramTabBar() {
  const pathname = usePathname();

  return (
    <nav className="telegram-tab-bar" aria-label="Sections">
      {TABS.map((tab) => {
        const active = tab.exact
          ? pathname === tab.href || pathname.startsWith("/telegram/record")
          : pathname.startsWith(tab.href);
        const Icon = tab.icon;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={cn("telegram-tab", active && "telegram-tab--active")}
            aria-current={active ? "page" : undefined}
          >
            <Icon className="size-5" strokeWidth={1.75} aria-hidden />
            <span>{tab.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
