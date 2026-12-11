// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-nocheck -- OSS stub: demo references stubbed content types with incomplete structure
"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import type { AiOpsScenario } from "@/lib/site/pages/content/guide-ai-crm-demos";
import { cn } from "@/lib/utils";

type AiOperationsDemoProps = {
  scenarios: AiOpsScenario[];
  youLabel: string;
  pilotLabel: string;
  operationsLabel: string;
  ariaLabel: string;
  finalAnnouncement: string;
};

type OpsPhase = "idle" | "typing" | "steps" | "summary" | "done";

type OpsState = {
  scenarioIndex: number;
  phase: OpsPhase;
  typedPrompt: string;
  /** Steps 0..runningStep-1 are done; runningStep is in progress. */
  doneSteps: number;
  runningStep: number | null;
  showSummary: boolean;
  showCursor: boolean;
};

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function charDelayMs(): number {
  return 16 + Math.floor(Math.random() * 11);
}

function finalState(scenarioIndex: number, scenario: AiOpsScenario): OpsState {
  return {
    scenarioIndex,
    phase: "done",
    typedPrompt: scenario.prompt,
    doneSteps: scenario.steps.length,
    runningStep: null,
    showSummary: true,
    showCursor: false,
  };
}

function idleState(): OpsState {
  return {
    scenarioIndex: 0,
    phase: "idle",
    typedPrompt: "",
    doneSteps: 0,
    runningStep: null,
    showSummary: false,
    showCursor: false,
  };
}

export function AiOperationsDemo({
  scenarios,
  youLabel,
  pilotLabel,
  operationsLabel,
  ariaLabel,
  finalAnnouncement,
}: AiOperationsDemoProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const timersRef = useRef<number[]>([]);
  const autoplayDoneRef = useRef(false);
  const runningRef = useRef(false);
  const scenariosRef = useRef(scenarios);
  const finalAnnouncementRef = useRef(finalAnnouncement);
  const [announce, setAnnounce] = useState("");
  const [state, setState] = useState<OpsState>(idleState);

  useEffect(() => {
    scenariosRef.current = scenarios;
  }, [scenarios]);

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

  const runScenario = useCallback(
    (index: number) => {
      const list = scenariosRef.current;
      const scenario = list[index];
      if (!scenario) return;

      clearTimers();
      runningRef.current = true;
      setAnnounce("");

      if (prefersReducedMotion()) {
        setState(finalState(index, scenario));
        setAnnounce(finalAnnouncementRef.current);
        runningRef.current = false;
        return;
      }

      setState({
        scenarioIndex: index,
        phase: "typing",
        typedPrompt: "",
        doneSteps: 0,
        runningStep: null,
        showSummary: false,
        showCursor: true,
      });

      let i = 0;
      const typeNext = () => {
        if (i >= scenario.prompt.length) {
          setState((prev) => ({
            ...prev,
            typedPrompt: scenario.prompt,
            showCursor: false,
            phase: "steps",
          }));

          let step = 0;
          const runStep = () => {
            setState((prev) => ({
              ...prev,
              runningStep: step,
              doneSteps: step,
            }));
            schedule(() => {
              step += 1;
              const isLast = step >= scenario.steps.length;
              setState((prev) => ({
                ...prev,
                doneSteps: step,
                runningStep: null,
                phase: isLast ? "summary" : "steps",
              }));
              if (!isLast) {
                schedule(runStep, 380);
                return;
              }
              schedule(() => {
                setState((prev) => ({
                  ...prev,
                  showSummary: true,
                  phase: "done",
                }));
                setAnnounce(finalAnnouncementRef.current);
                runningRef.current = false;
              }, 420);
            }, 820);
          };

          schedule(runStep, 380);
          return;
        }
        i += 1;
        setState((prev) => ({
          ...prev,
          typedPrompt: scenario.prompt.slice(0, i),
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
      runScenario(index);
    },
    [clearTimers, runScenario],
  );

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry?.isIntersecting || autoplayDoneRef.current) return;
        autoplayDoneRef.current = true;
        runScenario(0);
      },
      { threshold: 0.4 },
    );

    observer.observe(root);
    return () => {
      observer.disconnect();
      clearTimers();
    };
  }, [clearTimers, runScenario]);

  const scenario = scenarios[state.scenarioIndex] ?? scenarios[0]!;

  return (
    <div ref={rootRef} className="guide-demo" aria-label={ariaLabel}>
      <div className="guide-demo-chips" role="group" aria-label={ariaLabel}>
        {scenarios.map((item, index) => (
          <button
            key={item.id}
            type="button"
            className={cn(
              "guide-demo-chip",
              state.scenarioIndex === index && "guide-demo-chip--active",
            )}
            aria-pressed={state.scenarioIndex === index}
            onClick={() => onChipClick(index)}
          >
            {item.chipLabel}
          </button>
        ))}
      </div>

      <div className="guide-demo-panel guide-demo-panel--ops">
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

          {(state.doneSteps > 0 ||
            state.runningStep !== null ||
            state.phase === "done") && (
            <div className="guide-chat-turn guide-chat-turn--ai">
              <div className="guide-turn-header">
                <span className="guide-turn-role guide-turn-role--ai">
                  {pilotLabel}
                </span>
              </div>

              <ol className="guide-ops-steps">
                {scenario.steps.map((step, index) => {
                  const isDone = index < state.doneSteps;
                  const isRunning = state.runningStep === index;
                  if (!isDone && !isRunning) return null;
                  return (
                    <li
                      key={step.id}
                      className={cn(
                        "guide-ops-step",
                        isDone && "guide-ops-step--done",
                        isRunning && "guide-ops-step--running",
                      )}
                    >
                      <span
                        className="guide-ops-step-marker"
                        aria-hidden="true"
                      />
                      <div className="guide-ops-step-main">
                        <div className="guide-ops-step-head">
                          <span className="guide-ops-step-label">
                            {step.label}
                          </span>
                          <span className="guide-tool-chip">{step.tool}</span>
                        </div>
                        {isDone ? (
                          <p className="guide-ops-step-result">{step.result}</p>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ol>

              {state.showSummary ? (
                <p className="guide-ops-summary">{scenario.summary}</p>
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
