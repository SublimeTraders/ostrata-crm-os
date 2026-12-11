// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-nocheck -- OSS stub: demo references stubbed content types with incomplete structure
"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import type { LiveViewScript } from "@/lib/site/pages/content/guide-ai-crm-demos";
import { cn } from "@/lib/utils";

type LiveViewDemoProps = {
  script: LiveViewScript;
  youLabel: string;
  liveViewLabel: string;
  ariaLabel: string;
  replayLabel: string;
  finalAnnouncement: string;
};

type LiveViewPhase =
  | "idle"
  | "typing"
  | "building"
  | "rows"
  | "updating"
  | "removed"
  | "incoming"
  | "done";

type LiveViewState = {
  phase: LiveViewPhase;
  typedCommand: string;
  showCursor: boolean;
  visibleRowCount: number;
  /** Row currently highlighted with its update badge. */
  updatedRowVisible: boolean;
  removedRowGone: boolean;
  incomingRowVisible: boolean;
  eventLabel: string | null;
};

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function charDelayMs(): number {
  return 20 + Math.floor(Math.random() * 12);
}

function idleState(): LiveViewState {
  return {
    phase: "idle",
    typedCommand: "",
    showCursor: false,
    visibleRowCount: 0,
    updatedRowVisible: false,
    removedRowGone: false,
    incomingRowVisible: false,
    eventLabel: null,
  };
}

function finalState(script: LiveViewScript): LiveViewState {
  return {
    phase: "done",
    typedCommand: script.command,
    showCursor: false,
    visibleRowCount: script.initialRows.length,
    updatedRowVisible: false,
    removedRowGone: true,
    incomingRowVisible: true,
    eventLabel: null,
  };
}

export function LiveViewDemo({
  script,
  youLabel,
  liveViewLabel,
  ariaLabel,
  replayLabel,
  finalAnnouncement,
}: LiveViewDemoProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const timersRef = useRef<number[]>([]);
  const autoplayDoneRef = useRef(false);
  const runningRef = useRef(false);
  const scriptRef = useRef(script);
  const finalAnnouncementRef = useRef(finalAnnouncement);
  const [announce, setAnnounce] = useState("");
  const [state, setState] = useState<LiveViewState>(idleState);

  useEffect(() => {
    scriptRef.current = script;
  }, [script]);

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

  const run = useCallback(() => {
    const s = scriptRef.current;
    clearTimers();
    runningRef.current = true;
    setAnnounce("");

    if (prefersReducedMotion()) {
      setState(finalState(s));
      setAnnounce(finalAnnouncementRef.current);
      runningRef.current = false;
      return;
    }

    setState({ ...idleState(), phase: "typing", showCursor: true });

    let i = 0;
    const typeNext = () => {
      if (i >= s.command.length) {
        setState((prev) => ({
          ...prev,
          typedCommand: s.command,
          showCursor: false,
          phase: "building",
        }));

        schedule(() => {
          // Reveal rows one by one.
          let row = 0;
          const revealRow = () => {
            row += 1;
            setState((prev) => ({
              ...prev,
              phase: "rows",
              visibleRowCount: row,
            }));
            if (row < s.initialRows.length) {
              schedule(revealRow, 170);
              return;
            }

            // Beat 1: a record changes in Operations and leaves the view.
            schedule(() => {
              setState((prev) => ({
                ...prev,
                phase: "updating",
                updatedRowVisible: true,
                eventLabel: s.updateEventLabel,
              }));
              schedule(() => {
                setState((prev) => ({
                  ...prev,
                  phase: "removed",
                  updatedRowVisible: false,
                  removedRowGone: true,
                }));

                // Beat 2: a new record arrives and enters the view.
                schedule(() => {
                  setState((prev) => ({
                    ...prev,
                    phase: "incoming",
                    incomingRowVisible: true,
                    eventLabel: s.incomingEventLabel,
                  }));
                  schedule(() => {
                    setState((prev) => ({
                      ...prev,
                      phase: "done",
                      eventLabel: null,
                    }));
                    setAnnounce(finalAnnouncementRef.current);
                    runningRef.current = false;
                  }, 1400);
                }, 900);
              }, 1300);
            }, 1200);
          };
          schedule(revealRow, 200);
        }, 950);
        return;
      }
      i += 1;
      setState((prev) => ({
        ...prev,
        typedCommand: s.command.slice(0, i),
        showCursor: true,
        phase: "typing",
      }));
      schedule(typeNext, charDelayMs());
    };

    schedule(typeNext, 120);
  }, [clearTimers, schedule]);

  const onReplay = useCallback(() => {
    if (runningRef.current) {
      clearTimers();
      runningRef.current = false;
    }
    run();
  }, [clearTimers, run]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry?.isIntersecting || autoplayDoneRef.current) return;
        autoplayDoneRef.current = true;
        run();
      },
      { threshold: 0.4 },
    );

    observer.observe(root);
    return () => {
      observer.disconnect();
      clearTimers();
    };
  }, [clearTimers, run]);

  const rows = script.initialRows;
  const baseCount = state.visibleRowCount;
  const removedAdjustment = state.removedRowGone ? -1 : 0;
  const incomingAdjustment = state.incomingRowVisible ? 1 : 0;
  const displayedCount = Math.max(
    0,
    baseCount + removedAdjustment + incomingAdjustment,
  );
  const showPanel = state.phase !== "idle" && state.phase !== "typing";

  return (
    <div ref={rootRef} className="guide-demo" aria-label={ariaLabel}>
      <div className="guide-live-command">
        <span className="guide-turn-role guide-turn-role--user">
          {youLabel}
        </span>
        <code className="guide-live-command-text">
          {state.typedCommand}
          {state.showCursor ? (
            <span className="guide-demo-cursor" aria-hidden="true" />
          ) : null}
        </code>
      </div>

      <div className="guide-demo-panel guide-demo-panel--live">
        <div className="guide-demo-panel-hd">
          <span
            className={cn(
              "guide-demo-panel-status",
              showPanel && "guide-demo-panel-status--live",
            )}
            aria-hidden="true"
          />
          <span className="guide-demo-panel-title">
            {liveViewLabel}
            {showPanel && state.phase !== "building"
              ? ` · ${script.viewTitle}`
              : ""}
          </span>
          {showPanel && state.phase !== "building" ? (
            <span className="guide-live-count">{displayedCount}</span>
          ) : null}
        </div>

        <div className="guide-live-body">
          {state.phase === "building" ? (
            <div className="guide-live-building">
              <span className="guide-live-skeleton" aria-hidden="true" />
              <span className="guide-live-skeleton" aria-hidden="true" />
              <span className="guide-live-skeleton" aria-hidden="true" />
              <p className="guide-live-building-label">
                {script.buildingLabel}
              </p>
            </div>
          ) : null}

          {showPanel && state.phase !== "building" ? (
            <>
              <ul className="guide-result-rows guide-live-rows">
                {state.incomingRowVisible ? (
                  <li className="guide-result-row guide-live-row guide-live-row--incoming">
                    <span className="guide-result-primary">
                      {script.incomingRow.primary}
                      <span className="guide-live-badge guide-live-badge--new">
                        {script.incomingBadge}
                      </span>
                    </span>
                    <span className="guide-result-secondary">
                      {script.incomingRow.secondary}
                    </span>
                    <span className="guide-result-meta">
                      {script.incomingRow.meta}
                    </span>
                  </li>
                ) : null}
                {rows.slice(0, state.visibleRowCount).map((row) => {
                  const isUpdated = row.id === script.updatedRowId;
                  if (isUpdated && state.removedRowGone) return null;
                  return (
                    <li
                      key={row.id}
                      className={cn(
                        "guide-result-row",
                        "guide-live-row",
                        isUpdated &&
                          state.updatedRowVisible &&
                          "guide-live-row--updated",
                      )}
                    >
                      <span className="guide-result-primary">
                        {row.primary}
                        {isUpdated && state.updatedRowVisible ? (
                          <span className="guide-live-badge guide-live-badge--done">
                            {script.updatedBadge}
                          </span>
                        ) : null}
                      </span>
                      <span className="guide-result-secondary">
                        {row.secondary}
                      </span>
                      <span className="guide-result-meta">{row.meta}</span>
                    </li>
                  );
                })}
              </ul>

              <div className="guide-live-footer">
                <span className="guide-live-event" aria-hidden="true">
                  {state.eventLabel ?? script.footerSynced}
                </span>
                {state.phase === "done" ? (
                  <button
                    type="button"
                    className="guide-live-replay"
                    onClick={onReplay}
                  >
                    {replayLabel}
                  </button>
                ) : null}
              </div>
            </>
          ) : null}
        </div>
      </div>

      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {announce}
      </div>
    </div>
  );
}
