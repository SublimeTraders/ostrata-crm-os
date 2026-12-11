// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-nocheck -- OSS stub: demo references stubbed content types with incomplete structure
"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import type { PillarDemoExchange } from "@/lib/site/pages/content/guide-conversational-crm-demos";
import { cn } from "@/lib/utils";

type PillarPilotDemoProps = {
  exchanges: PillarDemoExchange[];
  youLabel: string;
  pilotLabel: string;
  operationsLabel: string;
  ariaLabel: string;
  finalAnnouncement: string;
};

type ReplayPhase =
  | "idle"
  | "typing"
  | "tool"
  | "lines"
  | "rows"
  | "done";

type ReplayState = {
  exchangeIndex: number;
  phase: ReplayPhase;
  typedPrompt: string;
  visibleLineCount: number;
  visibleRowCount: number;
  showTool: boolean;
  showCursor: boolean;
};

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function charDelayMs(): number {
  return 18 + Math.floor(Math.random() * 11);
}

function finalState(
  exchangeIndex: number,
  exchange: PillarDemoExchange,
): ReplayState {
  return {
    exchangeIndex,
    phase: "done",
    typedPrompt: exchange.prompt,
    visibleLineCount: exchange.responseLines.length,
    visibleRowCount: exchange.rows?.length ?? 0,
    showTool: true,
    showCursor: false,
  };
}

function idleState(): ReplayState {
  return {
    exchangeIndex: 0,
    phase: "idle",
    typedPrompt: "",
    visibleLineCount: 0,
    visibleRowCount: 0,
    showTool: false,
    showCursor: false,
  };
}

export function PillarPilotDemo({
  exchanges,
  youLabel,
  pilotLabel,
  operationsLabel,
  ariaLabel,
  finalAnnouncement,
}: PillarPilotDemoProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const timersRef = useRef<number[]>([]);
  const autoplayDoneRef = useRef(false);
  const runningRef = useRef(false);
  const exchangesRef = useRef(exchanges);
  const finalAnnouncementRef = useRef(finalAnnouncement);
  const [announce, setAnnounce] = useState("");
  const [state, setState] = useState<ReplayState>(idleState);

  useEffect(() => {
    exchangesRef.current = exchanges;
  }, [exchanges]);

  useEffect(() => {
    finalAnnouncementRef.current = finalAnnouncement;
  }, [finalAnnouncement]);

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  const schedule = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
  }, []);

  const runExchange = useCallback(
    (index: number) => {
      const list = exchangesRef.current;
      const exchange = list[index];
      if (!exchange) return;

      clearTimers();
      runningRef.current = true;
      setAnnounce("");

      if (prefersReducedMotion()) {
        setState(finalState(index, exchange));
        setAnnounce(finalAnnouncementRef.current);
        runningRef.current = false;
        return;
      }

      setState({
        exchangeIndex: index,
        phase: "typing",
        typedPrompt: "",
        visibleLineCount: 0,
        visibleRowCount: 0,
        showTool: false,
        showCursor: true,
      });

      let i = 0;
      const typeNext = () => {
        if (i >= exchange.prompt.length) {
          setState((prev) => ({
            ...prev,
            typedPrompt: exchange.prompt,
            showCursor: false,
            phase: "tool",
          }));
          schedule(() => {
            setState((prev) => ({ ...prev, showTool: true, phase: "lines" }));
            let line = 0;
            const revealLine = () => {
              line += 1;
              setState((prev) => ({
                ...prev,
                visibleLineCount: line,
                phase:
                  line >= exchange.responseLines.length ? "rows" : "lines",
              }));
              if (line < exchange.responseLines.length) {
                schedule(revealLine, 220);
                return;
              }
              const rowTotal = exchange.rows?.length ?? 0;
              if (rowTotal === 0) {
                setState((prev) => ({ ...prev, phase: "done" }));
                setAnnounce(finalAnnouncementRef.current);
                runningRef.current = false;
                return;
              }
              let row = 0;
              const revealRow = () => {
                row += 1;
                setState((prev) => ({
                  ...prev,
                  visibleRowCount: row,
                  phase: row >= rowTotal ? "done" : "rows",
                }));
                if (row < rowTotal) {
                  schedule(revealRow, 180);
                  return;
                }
                setAnnounce(finalAnnouncementRef.current);
                runningRef.current = false;
              };
              schedule(revealRow, 160);
            };
            schedule(revealLine, 180);
          }, 280);
          return;
        }
        i += 1;
        setState((prev) => ({
          ...prev,
          typedPrompt: exchange.prompt.slice(0, i),
          showCursor: true,
          phase: "typing",
        }));
        schedule(typeNext, charDelayMs());
      };

      schedule(typeNext, 120);
    },
    [clearTimers, schedule],
  );

  const onChipClick = useCallback(
    (index: number) => {
      if (runningRef.current) {
        clearTimers();
        runningRef.current = false;
      }
      runExchange(index);
    },
    [clearTimers, runExchange],
  );

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry?.isIntersecting || autoplayDoneRef.current) return;
        autoplayDoneRef.current = true;
        runExchange(0);
      },
      { threshold: 0.5 },
    );

    observer.observe(root);
    return () => {
      observer.disconnect();
      clearTimers();
    };
  }, [clearTimers, runExchange]);

  const exchange = exchanges[state.exchangeIndex] ?? exchanges[0]!;
  const rows = exchange.rows ?? [];

  return (
    <div ref={rootRef} className="guide-demo" aria-label={ariaLabel}>
      <div className="guide-demo-chips" role="group" aria-label={ariaLabel}>
        {exchanges.map((item, index) => (
          <button
            key={item.id}
            type="button"
            className={cn(
              "guide-demo-chip",
              state.exchangeIndex === index && "guide-demo-chip--active",
            )}
            aria-pressed={state.exchangeIndex === index}
            onClick={() => onChipClick(index)}
          >
            {item.chipLabel}
          </button>
        ))}
      </div>

      <div className="guide-demo-panel">
        <div className="guide-demo-panel-hd">
          <span className="guide-demo-panel-status" aria-hidden="true" />
          <span className="guide-demo-panel-title">
            {pilotLabel} · {operationsLabel}
          </span>
        </div>

        <div className="guide-demo-body">
          <div className="guide-chat-turn guide-chat-turn--user">
            <div className="guide-turn-header">
              <span className="guide-turn-role guide-turn-role--user">
                {youLabel}
              </span>
            </div>
            <div className="guide-turn-body">
              <span>{state.typedPrompt}</span>
              {state.showCursor ? (
                <span className="guide-demo-cursor" aria-hidden="true" />
              ) : null}
            </div>
          </div>

          {(state.showTool ||
            state.visibleLineCount > 0 ||
            state.phase === "done") && (
            <div className="guide-chat-turn guide-chat-turn--ai">
              <div className="guide-turn-header">
                <span className="guide-turn-role guide-turn-role--ai">
                  {pilotLabel}
                </span>
                {state.showTool ? (
                  <span className="guide-tool-chip">{exchange.tool}</span>
                ) : null}
              </div>
              <div className="guide-turn-body">
                {exchange.responseLines
                  .slice(0, state.visibleLineCount)
                  .map((line) => (
                    <p key={line} className="guide-turn-line">
                      {line}
                    </p>
                  ))}
              </div>

              {state.visibleRowCount > 0 ? (
                <div
                  className={cn(
                    "guide-result-set",
                    exchange.resultKind === "report" &&
                      "guide-result-set--report",
                  )}
                >
                  {exchange.resultTitle ? (
                    <p className="guide-result-title">{exchange.resultTitle}</p>
                  ) : null}
                  <ul className="guide-result-rows">
                    {rows.slice(0, state.visibleRowCount).map((row) => (
                      <li
                        key={`${row.primary}-${row.meta}`}
                        className="guide-result-row"
                      >
                        <span className="guide-result-primary">
                          {row.primary}
                        </span>
                        {row.secondary ? (
                          <span className="guide-result-secondary">
                            {row.secondary}
                          </span>
                        ) : null}
                        {row.meta ? (
                          <span className="guide-result-meta">{row.meta}</span>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                  {exchange.totalLabel &&
                  state.visibleRowCount >= rows.length ? (
                    <p className="guide-result-total">{exchange.totalLabel}</p>
                  ) : null}
                </div>
              ) : null}
            </div>
          )}
        </div>
      </div>

      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {announce}
      </div>
    </div>
  );
}
