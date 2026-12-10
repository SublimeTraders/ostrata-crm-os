"use client";

import { useTranslations } from "next-intl";

import { MarketingPilotPixelGrid } from "@/components/marketing/marketing-pilot-pixel-grid";
import type { PilotDemoExample } from "@/lib/site/pages/types";
import { MARKETING_DEMO_CONTACTS } from "@/lib/site/pages/marketing-demos";
import { cn } from "@/lib/utils";

type MarketingPilotDemoProps = {
  example: PilotDemoExample;
  variant?: "hero" | "inline" | "showcase";
  pixelBackdrop?: boolean;
};

export function MarketingPilotDemo({
  example,
  variant = "hero",
  pixelBackdrop = false,
}: MarketingPilotDemoProps) {
  const t = useTranslations("marketing.pilotDemo");

  if (variant === "inline") {
    return (
      <div className="marketing-demo-inline" aria-label={t("example")}>
        <div className="marketing-demo-panel-hd">
          <span className="marketing-demo-panel-status" />
          <span className="marketing-demo-panel-title">
            {t("pilot")} · {t("operations")}
          </span>
        </div>
        <div className="marketing-demo-panel-body">
          <PilotTurns example={example} />
        </div>
      </div>
    );
  }

  if (variant === "showcase") {
    return (
      <div className="marketing-demo-showcase" aria-label={t("example")}>
        <div className="marketing-terminal">
          <div className="marketing-terminal-header">
            <span className="marketing-t-dot" />
            <span className="marketing-t-label">{t("pilot")}</span>
            <span className="marketing-t-model">{t("operations")}</span>
          </div>
          <div className="marketing-terminal-body marketing-terminal-body--showcase">
            <PilotTurns example={example} />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={cn("marketing-hero-demo", pixelBackdrop && "marketing-hero-demo--pixels")}>
      {pixelBackdrop ? <MarketingPilotPixelGrid /> : null}
      <div className="marketing-terminal-wrap">
        <div className="marketing-terminal marketing-terminal--elevated">
          <div className="marketing-terminal-header">
            <span className="marketing-t-dot" />
            <span className="marketing-t-label">{t("pilot")}</span>
            <span className="marketing-t-model">{t("operations")}</span>
          </div>
          <div className="marketing-terminal-body">
            <PilotTurns example={example} />
          </div>
        </div>
      </div>
    </div>
  );
}

function PilotTurns({ example }: { example: PilotDemoExample }) {
  const t = useTranslations("marketing.pilotDemo");

  return (
    <>
      <div className="marketing-chat-turn marketing-chat-turn--user vis">
        <div className="marketing-turn-header">
          <span className="marketing-turn-role marketing-turn-role--user">{t("you")}</span>
        </div>
        <div className="marketing-turn-body">{example.prompt}</div>
      </div>
      <div className="marketing-chat-turn marketing-chat-turn--ai vis">
        <div className="marketing-turn-header">
          <span className="marketing-turn-role marketing-turn-role--ai">{t("pilot")}</span>
          <span className="marketing-tool-chip">{example.tool}</span>
        </div>
        <div className="marketing-turn-body">{example.response}</div>
        {example.showContactCards ? (
          <div className="marketing-result-set">
            {MARKETING_DEMO_CONTACTS.map((c) => (
              <div className="marketing-r-card vis" key={c.email}>
                <span className="marketing-r-name">{c.name}</span>
                <span className="marketing-r-meta">
                  {c.email} · {c.company}
                </span>
                <span className="marketing-r-stage">{c.stage}</span>
                <span className="marketing-r-date">{c.added}</span>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </>
  );
}
