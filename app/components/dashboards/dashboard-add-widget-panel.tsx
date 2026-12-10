"use client";

import {
  AppWindow,
  BarChart3,
  LayoutList,
  Type,
} from "lucide-react";
import { useTranslations } from "next-intl";

import type { WidgetType } from "@/lib/dashboards/types";

type DashboardAddWidgetPanelProps = {
  onPick: (type: WidgetType) => void;
};

const OPTIONS: Array<{
  type: WidgetType;
  icon: typeof BarChart3;
  labelKey: "widgetChart" | "widgetView" | "widgetIframe" | "widgetRichText";
  descKey:
    | "widgetChartDesc"
    | "widgetViewDesc"
    | "widgetIframeDesc"
    | "widgetRichTextDesc";
}> = [
  {
    type: "graph",
    icon: BarChart3,
    labelKey: "widgetChart",
    descKey: "widgetChartDesc",
  },
  {
    type: "view",
    icon: LayoutList,
    labelKey: "widgetView",
    descKey: "widgetViewDesc",
  },
  {
    type: "iframe",
    icon: AppWindow,
    labelKey: "widgetIframe",
    descKey: "widgetIframeDesc",
  },
  {
    type: "rich_text",
    icon: Type,
    labelKey: "widgetRichText",
    descKey: "widgetRichTextDesc",
  },
];

export function DashboardAddWidgetPanel({ onPick }: DashboardAddWidgetPanelProps) {
  const t = useTranslations("Dashboards");

  return (
    <div className="dashboard-builder__sidebar-inner">
      <h3 className="dashboard-builder__section-title" style={{ marginTop: 0 }}>
        {t("addWidget")}
      </h3>
      <div className="dashboard-builder__add-list">
        {OPTIONS.map((option) => {
          const Icon = option.icon;
          return (
            <button
              key={option.type}
              type="button"
              className="dashboard-builder__add-item"
              onClick={() => onPick(option.type)}
            >
              <span className="dashboard-builder__add-item-icon" aria-hidden>
                <Icon className="size-4" />
              </span>
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="text-[length:var(--text-sm)] font-medium">
                  {t(option.labelKey)}
                </span>
                <span className="text-[length:var(--text-xs)] text-[var(--fg-3)]">
                  {t(option.descKey)}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
