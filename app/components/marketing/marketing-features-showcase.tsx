"use client";

import { useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";

import { MarketingShowcaseContactRecord } from "@/components/marketing/marketing-showcase-contact-record";
import type { FeaturePillarKey } from "@/lib/site/feature-pillars";
import { cn } from "@/lib/utils";

type ShowcaseMode = "nl" | "command";

type ShowcaseExchange = {
  prompt: string;
  response: string;
  tool: string | null;
  outcome: "none" | "record";
};

type ShowcaseTurn = {
  id: string;
  role: "user" | "ai";
  text: string;
  tool: string | null;
  outcome: ShowcaseExchange["outcome"];
  visible: boolean;
};

type MarketingFeaturesShowcaseProps = {
  pillar: FeaturePillarKey;
};

function useShowcaseScript(pillar: FeaturePillarKey) {
  const t = useTranslations(`featuresIndex.showcase.pillars.${pillar}`);

  return useMemo(() => {
    const threadCount = 3;
    const threads = Array.from({ length: threadCount }, (_, index) => ({
      title: t(`threads.${index}.title`),
      badge: t(`threads.${index}.badge`),
      active: t(`threads.${index}.active`) === "true",
    }));

    const parseExchange = (index: 0 | 1): ShowcaseExchange => ({
      prompt: t(`exchanges.${index}.prompt`),
      response: t(`exchanges.${index}.response`),
      tool: t(`exchanges.${index}.tool`) === "none" ? null : t(`exchanges.${index}.tool`),
      outcome: t(`exchanges.${index}.outcome`) as ShowcaseExchange["outcome"],
    });

    return {
      threads,
      nlExchange: parseExchange(0),
      commandExchange: parseExchange(1),
    };
  }, [t]);
}

function ShowcaseOutcome({
  outcome,
  visible,
}: {
  outcome: ShowcaseExchange["outcome"];
  visible: boolean;
}) {
  if (outcome !== "record" || !visible) return null;
  return <MarketingShowcaseContactRecord className="marketing-features-showcase-outcome" />;
}

function MarketingFeaturesShowcaseConversation({
  exchange,
  mode,
}: {
  exchange: ShowcaseExchange;
  mode: ShowcaseMode;
}) {
  const tDemo = useTranslations("marketing.pilotDemo");

  const [turns, setTurns] = useState<ShowcaseTurn[]>([]);
  const [composerText, setComposerText] = useState("");
  const [isThinking, setIsThinking] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const timeouts: number[] = [];
    let typeTimer: number | undefined;

    const schedule = (fn: () => void, ms: number) => {
      const id = window.setTimeout(() => {
        if (!cancelled) fn();
      }, ms);
      timeouts.push(id);
    };

    const typeText = (text: string, speed: number, done: () => void) => {
      let i = 0;
      setComposerText("");
      const step = () => {
        if (cancelled) return;
        if (i < text.length) {
          setComposerText(text.slice(0, i + 1));
          i += 1;
          typeTimer = window.setTimeout(step, speed);
        } else {
          done();
        }
      };
      step();
    };

    const addTurn = (role: "user" | "ai") => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setTurns((prev) => [
        ...prev,
        {
          id,
          role,
          text: role === "user" ? exchange.prompt : exchange.response,
          tool: role === "ai" ? exchange.tool : null,
          outcome: role === "ai" ? exchange.outcome : "none",
          visible: false,
        },
      ]);
      schedule(() => {
        setTurns((prev) =>
          prev.map((turn) => (turn.id === id ? { ...turn, visible: true } : turn)),
        );
      }, 30);
    };

    const runExchange = () => {
      if (cancelled) return;

      typeText(exchange.prompt, 26, () => {
        if (cancelled) return;
        setComposerText("");
        addTurn("user");

        schedule(() => {
          if (cancelled) return;
          setIsThinking(true);

          schedule(() => {
            if (cancelled) return;
            setIsThinking(false);
            addTurn("ai");
          }, 950);
        }, 280);
      });
    };

    schedule(runExchange, 600);

    return () => {
      cancelled = true;
      timeouts.forEach((id) => window.clearTimeout(id));
      if (typeTimer !== undefined) window.clearTimeout(typeTimer);
    };
  }, [exchange]);

  return (
    <div
      id="showcase-panel"
      role="tabpanel"
      aria-labelledby={mode === "nl" ? "showcase-tab-nl" : "showcase-tab-command"}
      className="marketing-features-showcase-terminal"
    >
      <div className="marketing-features-showcase-header">
        <span className="marketing-features-showcase-pilot-dot" aria-hidden />
        <span className="marketing-features-showcase-pilot-label">{tDemo("pilot")}</span>
        <span className="marketing-features-showcase-surface-label">{tDemo("operations")}</span>
      </div>

      <div className="marketing-features-showcase-scroll">
        {turns.map((turn) => (
          <div
            key={turn.id}
            className={cn(
              "marketing-features-showcase-turn",
              turn.role === "user"
                ? "marketing-features-showcase-turn--user"
                : "marketing-features-showcase-turn--ai",
              turn.visible && "is-visible",
            )}
          >
            <div className="marketing-features-showcase-turn-header">
              <span
                className={cn(
                  "marketing-features-showcase-turn-role",
                  turn.role === "user"
                    ? "marketing-features-showcase-turn-role--user"
                    : "marketing-features-showcase-turn-role--ai",
                )}
              >
                {turn.role === "user" ? tDemo("you") : tDemo("pilot")}
              </span>
              {turn.tool ? (
                <span className="marketing-features-showcase-tool-chip">{turn.tool}</span>
              ) : null}
            </div>
            <div className="marketing-features-showcase-turn-body">{turn.text}</div>
            {turn.role === "ai" ? (
              <div className="marketing-features-showcase-ai-extra">
                <ShowcaseOutcome outcome={turn.outcome} visible={turn.visible} />
              </div>
            ) : null}
          </div>
        ))}

        {isThinking ? (
          <div className="marketing-features-showcase-thinking is-visible" aria-hidden>
            <span className="marketing-features-showcase-dot" />
            <span className="marketing-features-showcase-dot" />
            <span className="marketing-features-showcase-dot" />
          </div>
        ) : null}
      </div>

      <div className="marketing-features-showcase-footer">
        <div className="marketing-features-showcase-input">
          <span className="marketing-features-showcase-cursor" aria-hidden />
          <span className="marketing-features-showcase-input-text">{composerText}</span>
        </div>
      </div>
    </div>
  );
}

export function MarketingFeaturesShowcase({ pillar }: MarketingFeaturesShowcaseProps) {
  const tShell = useTranslations("featuresIndex.showcase");
  const tDemo = useTranslations("marketing.pilotDemo");
  const { threads, nlExchange, commandExchange } = useShowcaseScript(pillar);

  const [mode, setMode] = useState<ShowcaseMode>("nl");
  const activeExchange = mode === "nl" ? nlExchange : commandExchange;

  return (
    <div
      className="features-index-showcase features-index-showcase--split marketing-features-showcase"
      aria-label={tDemo("example")}
    >
      <aside className="features-index-showcase-sidebar marketing-features-showcase-sidebar">
        <p className="features-index-showcase-sidebar-label">{tShell("threadsLabel")}</p>
        <ul className="features-index-showcase-sidebar-list">
          {threads.map((thread) => (
            <li
              key={thread.title}
              className={cn(
                "features-index-showcase-sidebar-item",
                thread.active && "is-active",
              )}
            >
              <span className="marketing-features-showcase-thread-title">{thread.title}</span>
              <span className="marketing-features-showcase-thread-badge">{thread.badge}</span>
            </li>
          ))}
        </ul>
      </aside>

      <div className="features-index-showcase-main marketing-features-showcase-main">
        <div
          className="marketing-features-showcase-tabs"
          role="tablist"
          aria-label={tShell("tabs.label")}
        >
          <button
            type="button"
            role="tab"
            id="showcase-tab-nl"
            aria-selected={mode === "nl"}
            aria-controls="showcase-panel"
            className={cn(
              "marketing-features-showcase-tab",
              mode === "nl" && "is-active",
            )}
            onClick={() => setMode("nl")}
          >
            {tShell("tabs.naturalLanguage")}
          </button>
          <button
            type="button"
            role="tab"
            id="showcase-tab-command"
            aria-selected={mode === "command"}
            aria-controls="showcase-panel"
            className={cn(
              "marketing-features-showcase-tab",
              mode === "command" && "is-active",
            )}
            onClick={() => setMode("command")}
          >
            {tShell("tabs.commands")}
          </button>
        </div>

        <MarketingFeaturesShowcaseConversation
          key={`${pillar}-${mode}`}
          exchange={activeExchange}
          mode={mode}
        />
      </div>
    </div>
  );
}
