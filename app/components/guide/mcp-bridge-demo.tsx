// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-nocheck -- OSS stub: demo references stubbed content types with incomplete structure
"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import {
  ArrowUp,
  Check,
  MousePointer2,
  Plus,
  SlidersHorizontal,
  StickyNote,
} from "lucide-react";

import type {
  McpBridgeScript,
  McpCall,
  McpDetailSection,
} from "@/lib/site/pages/content/guide-ai-crm-mcp-demo";
import { cn } from "@/lib/utils";

import "./mcp-bridge-demo.css";

type McpBridgeDemoProps = {
  script: McpBridgeScript;
  endpointLabel: string;
  ariaLabel: string;
  finalAnnouncement: string;
};

type WireDir = "out" | "back";

type ActiveWire = {
  dir: WireDir;
  label: string;
  sub?: string;
  key: number;
};

type BridgeState = {
  scenarioIndex: number;
  connected: boolean;
  composer: string;
  typing: boolean;
  userSent: boolean;
  callsStarted: number;
  callsDone: number;
  answerWords: number;
  wire: ActiveWire | null;
  matched: string[];
  noted: string[];
  updated: Record<string, string>;
  openId: string | null;
  openSections: McpDetailSection[];
  cursorId: string | null;
  log: string[];
};

type Point = { x: number; y: number };

type WireGeometry = {
  width: number;
  height: number;
  out: { d: string; mid: Point };
  back: { d: string; mid: Point };
};

const TRAVEL_MS = 820;
const EFFECT_HOLD_MS = 620;
const ROW_STAGGER_MS = 160;
const CALL_GAP_MS = 340;
const WORD_MS = 42;
const ARROW_GAP = 3;

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function charDelayMs(): number {
  return 18 + Math.floor(Math.random() * 12);
}

function wordsOf(text: string): string[] {
  return text.split(" ");
}

function effectTargets(call: McpCall): string[] {
  const { effect } = call;
  return effect.kind === "match" || effect.kind === "note"
    ? effect.ids
    : [effect.id];
}

function applyEffect(prev: BridgeState, call: McpCall, id: string): BridgeState {
  const { effect } = call;
  const next = { ...prev, cursorId: id };
  switch (effect.kind) {
    case "match":
      return { ...next, matched: [...prev.matched, id] };
    case "note":
      return { ...next, noted: [...prev.noted, id] };
    case "update":
      return { ...next, updated: { ...prev.updated, [id]: effect.stage } };
    case "open":
      return {
        ...next,
        openId: id,
        openSections: [...prev.openSections, effect.section],
      };
  }
}

function blankState(scenarioIndex: number, connected: boolean): BridgeState {
  return {
    scenarioIndex,
    connected,
    composer: "",
    typing: false,
    userSent: false,
    callsStarted: 0,
    callsDone: 0,
    answerWords: 0,
    wire: null,
    matched: [],
    noted: [],
    updated: {},
    openId: null,
    openSections: [],
    cursorId: null,
    log: [],
  };
}

function finalState(script: McpBridgeScript, index: number): BridgeState {
  const scenario = script.scenarios[index]!;
  let state = blankState(index, true);
  for (const call of scenario.calls) {
    for (const id of effectTargets(call)) state = applyEffect(state, call, id);
    state = { ...state, log: [...state.log, call.log] };
  }
  return {
    ...state,
    cursorId: null,
    userSent: true,
    callsStarted: scenario.calls.length,
    callsDone: scenario.calls.length,
    answerWords: wordsOf(scenario.answer).length,
  };
}

function cubic(p0: Point, p1: Point, p2: Point, p3: Point) {
  return {
    d: `M${p0.x},${p0.y} C${p1.x},${p1.y} ${p2.x},${p2.y} ${p3.x},${p3.y}`,
    mid: {
      x: (p0.x + 3 * p1.x + 3 * p2.x + p3.x) / 8,
      y: (p0.y + 3 * p1.y + 3 * p2.y + p3.y) / 8,
    },
  };
}

function measureWires(
  stage: HTMLElement,
  claude: HTMLElement,
  ostrata: HTMLElement,
): WireGeometry {
  const s = stage.getBoundingClientRect();
  const rel = (r: DOMRect) => ({
    left: r.left - s.left,
    right: r.right - s.left,
    top: r.top - s.top,
    bottom: r.bottom - s.top,
    width: r.width,
    height: r.height,
  });
  const c = rel(claude.getBoundingClientRect());
  const o = rel(ostrata.getBoundingClientRect());

  // Stacked (narrow): two vertical wires through the gap between panels.
  if (o.top >= c.bottom - 1) {
    const gap = o.top - c.bottom;
    const outX = c.left + c.width * 0.7;
    const backX = c.left + c.width * 0.3;
    return {
      width: s.width,
      height: s.height,
      out: cubic(
        { x: outX, y: c.bottom },
        { x: outX, y: c.bottom + gap * 0.5 },
        { x: outX, y: o.top - gap * 0.5 },
        { x: outX, y: o.top - ARROW_GAP },
      ),
      back: cubic(
        { x: backX, y: o.top },
        { x: backX, y: o.top - gap * 0.5 },
        { x: backX, y: c.bottom + gap * 0.5 },
        { x: backX, y: c.bottom + ARROW_GAP },
      ),
    };
  }

  // Offset (wide): Claude's right edge → OSTRATA's top; OSTRATA's left edge → Claude's bottom.
  const outStart = { x: c.right, y: c.top + c.height * 0.24 };
  const outEnd = { x: o.left + o.width * 0.5, y: o.top - ARROW_GAP };
  const backStart = { x: o.left, y: o.top + o.height * 0.74 };
  const backEnd = { x: c.left + c.width * 0.5, y: c.bottom + ARROW_GAP };
  return {
    width: s.width,
    height: s.height,
    out: cubic(
      outStart,
      { x: outStart.x + (outEnd.x - outStart.x) * 0.85, y: outStart.y },
      { x: outEnd.x, y: outEnd.y - (outEnd.y - outStart.y) * 0.85 },
      outEnd,
    ),
    back: cubic(
      backStart,
      { x: backStart.x - (backStart.x - backEnd.x) * 0.85, y: backStart.y },
      { x: backEnd.x, y: backEnd.y + (backStart.y - backEnd.y) * 0.85 },
      backEnd,
    ),
  };
}

function ClaudeMark({ size = 14 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      {Array.from({ length: 12 }, (_, i) => (
        <rect
          key={i}
          x={11}
          y={i % 2 === 0 ? 1.5 : 3.5}
          width={2.2}
          height={i % 2 === 0 ? 9.5 : 7.5}
          rx={1.1}
          fill="#d97757"
          transform={`rotate(${i * 30} 12 12)`}
        />
      ))}
    </svg>
  );
}

export function McpBridgeDemo({
  script,
  endpointLabel,
  ariaLabel,
  finalAnnouncement,
}: McpBridgeDemoProps) {
  const markerId = useId().replace(/:/g, "");
  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const claudeRef = useRef<HTMLDivElement>(null);
  const ostrataRef = useRef<HTMLDivElement>(null);
  const timersRef = useRef<number[]>([]);
  const autoplayDoneRef = useRef(false);
  const connectedRef = useRef(false);
  const wireKeyRef = useRef(0);
  const scriptRef = useRef(script);
  const finalAnnouncementRef = useRef(finalAnnouncement);
  const [announce, setAnnounce] = useState("");
  const [geometry, setGeometry] = useState<WireGeometry | null>(null);
  const [state, setState] = useState<BridgeState>(() => blankState(0, false));

  useEffect(() => {
    scriptRef.current = script;
  }, [script]);

  useEffect(() => {
    finalAnnouncementRef.current = finalAnnouncement;
  }, [finalAnnouncement]);

  useLayoutEffect(() => {
    const stage = stageRef.current;
    const claude = claudeRef.current;
    const ostrata = ostrataRef.current;
    if (!stage || !claude || !ostrata) return;
    const update = () => setGeometry(measureWires(stage, claude, ostrata));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(stage);
    observer.observe(claude);
    observer.observe(ostrata);
    return () => observer.disconnect();
  }, []);

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  const runScenario = useCallback(
    (index: number) => {
      const current = scriptRef.current;
      const scenario = current.scenarios[index];
      if (!scenario) return;

      clearTimers();
      setAnnounce("");

      if (prefersReducedMotion()) {
        connectedRef.current = true;
        setState(finalState(current, index));
        setAnnounce(finalAnnouncementRef.current);
        return;
      }

      const wasConnected = connectedRef.current;
      setState(blankState(index, wasConnected));

      let t = 180;
      const step = (delay: number, fn: () => void) => {
        t += delay;
        const id = window.setTimeout(fn, t);
        timersRef.current.push(id);
      };
      const patch = (partial: Partial<BridgeState>) =>
        setState((prev) => ({ ...prev, ...partial }));
      const wire = (dir: WireDir, label: string, sub?: string): ActiveWire => {
        wireKeyRef.current += 1;
        return { dir, label, sub, key: wireKeyRef.current };
      };

      if (!wasConnected) {
        step(0, () =>
          patch({
            wire: wire("out", "initialize", current.labels.handshakeOutArgs),
          }),
        );
        step(TRAVEL_MS, () =>
          patch({
            wire: wire(
              "back",
              "tools/list",
              current.labels.handshakeBackResult,
            ),
          }),
        );
        step(TRAVEL_MS, () => {
          connectedRef.current = true;
          patch({ wire: null, connected: true });
        });
        step(360, () => undefined);
      }

      for (let i = 1; i <= scenario.prompt.length; i += 1) {
        step(i === 1 ? 0 : charDelayMs(), () =>
          patch({ composer: scenario.prompt.slice(0, i), typing: true }),
        );
      }
      step(300, () => patch({ composer: "", typing: false, userSent: true }));

      scenario.calls.forEach((call, i) => {
        step(i === 0 ? 480 : CALL_GAP_MS, () =>
          patch({
            callsStarted: i + 1,
            wire: wire("out", call.tool, call.args),
          }),
        );
        step(TRAVEL_MS, () =>
          setState((prev) => ({
            ...prev,
            wire: null,
            log: [...prev.log, call.log],
          })),
        );
        effectTargets(call).forEach((id, k) => {
          step(k === 0 ? 60 : ROW_STAGGER_MS, () =>
            setState((prev) => applyEffect(prev, call, id)),
          );
        });
        step(EFFECT_HOLD_MS, () =>
          patch({ cursorId: null, wire: wire("back", call.result) }),
        );
        step(TRAVEL_MS, () => patch({ wire: null, callsDone: i + 1 }));
      });

      const words = wordsOf(scenario.answer);
      words.forEach((_, w) => {
        step(w === 0 ? 420 : WORD_MS, () => patch({ answerWords: w + 1 }));
      });
      step(0, () => setAnnounce(finalAnnouncementRef.current));
    },
    [clearTimers],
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
      { threshold: 0.35 },
    );
    observer.observe(root);
    return () => {
      observer.disconnect();
      clearTimers();
    };
  }, [clearTimers, runScenario]);

  const { labels } = script;
  const scenario = script.scenarios[state.scenarioIndex] ?? script.scenarios[0]!;
  const answer = wordsOf(scenario.answer).slice(0, state.answerWords).join(" ");
  const answering =
    state.answerWords > 0 &&
    state.answerWords < wordsOf(scenario.answer).length;
  const visibleRecords = state.openId
    ? script.records.filter((record) => record.id === state.openId)
    : script.records;
  const anyMatch = state.matched.length > 0;
  const activeDir = state.wire?.dir ?? null;
  const labelPoint =
    state.wire && geometry
      ? state.wire.dir === "out"
        ? geometry.out.mid
        : geometry.back.mid
      : null;

  return (
    <div ref={rootRef} className="guide-mcp" aria-label={ariaLabel}>
      <div className="guide-mcp-chips" role="group" aria-label={ariaLabel}>
        {script.scenarios.map((item, index) => (
          <button
            key={item.id}
            type="button"
            className={cn(
              "guide-mcp-chip",
              state.scenarioIndex === index && "guide-mcp-chip--active",
            )}
            aria-pressed={state.scenarioIndex === index}
            onClick={() => runScenario(index)}
          >
            {item.chipLabel}
          </button>
        ))}
      </div>

      <div className="guide-mcp-stage">
        <div ref={stageRef} className="guide-mcp-canvas">
          {geometry ? (
            <svg
              className="guide-mcp-wires"
              viewBox={`0 0 ${geometry.width} ${geometry.height}`}
              aria-hidden="true"
            >
              <defs>
                {(["idle", "out", "back"] as const).map((tone) => (
                  <marker
                    key={tone}
                    id={`${markerId}-${tone}`}
                    viewBox="0 0 8 8"
                    refX="6.5"
                    refY="4"
                    markerWidth="8"
                    markerHeight="8"
                    markerUnits="userSpaceOnUse"
                    orient="auto"
                  >
                    <path
                      d="M1,1 L7,4 L1,7"
                      className={`guide-mcp-arrow guide-mcp-arrow--${tone}`}
                    />
                  </marker>
                ))}
              </defs>
              {(["out", "back"] as const).map((dir) => {
                const active = activeDir === dir;
                return (
                  <g key={dir}>
                    <path
                      d={geometry[dir].d}
                      className={cn(
                        "guide-mcp-wire",
                        active && `guide-mcp-wire--${dir}`,
                      )}
                      markerEnd={`url(#${markerId}-${active ? dir : "idle"})`}
                    />
                    {active ? (
                      <>
                        <path
                          key={`lit-${state.wire?.key}`}
                          d={geometry[dir].d}
                          pathLength={100}
                          className={`guide-mcp-wire-lit guide-mcp-wire-lit--${dir}`}
                        />
                        <path
                          key={`flow-${state.wire?.key}`}
                          d={geometry[dir].d}
                          pathLength={100}
                          className={`guide-mcp-flow guide-mcp-flow--${dir}`}
                        />
                      </>
                    ) : null}
                  </g>
                );
              })}
            </svg>
          ) : null}

          {state.wire && labelPoint ? (
            <span
              key={state.wire.key}
              className={cn(
                "guide-mcp-wire-label",
                `guide-mcp-wire-label--${state.wire.dir}`,
              )}
              style={
                { left: labelPoint.x, top: labelPoint.y } as CSSProperties
              }
              aria-hidden="true"
            >
              <span className="guide-mcp-wire-label-kind">
                {state.wire.dir === "out" ? labels.request : labels.response}
              </span>
              <code>{state.wire.label}</code>
              {state.wire.sub ? (
                <span className="guide-mcp-wire-label-sub">{state.wire.sub}</span>
              ) : null}
            </span>
          ) : null}

          <div ref={claudeRef} className="guide-mcp-claude">
            <div className="guide-mcp-claude-hd">
              <span className="guide-mcp-claude-dots" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
              <ClaudeMark />
              <span>Claude</span>
            </div>

            <div className="guide-mcp-claude-feed">
              {state.userSent ? (
                <p className="guide-mcp-claude-user">{scenario.prompt}</p>
              ) : null}
              {scenario.calls.slice(0, state.callsStarted).map((call, i) => {
                const done = i < state.callsDone;
                return (
                  <div key={call.id} className="guide-mcp-claude-tool">
                    <span
                      className={cn(
                        "guide-mcp-claude-tool-ico",
                        done && "is-done",
                      )}
                    >
                      {done ? (
                        <Check size={9} strokeWidth={3} aria-hidden="true" />
                      ) : null}
                    </span>
                    <code>ostrata · {call.tool}</code>
                    {done ? (
                      <span className="guide-mcp-claude-tool-result">
                        {call.result}
                      </span>
                    ) : null}
                  </div>
                );
              })}
              {state.answerWords > 0 ? (
                <div className="guide-mcp-claude-answer">
                  <span
                    className={cn(
                      "guide-mcp-claude-answer-mark",
                      answering && "is-streaming",
                    )}
                  >
                    <ClaudeMark size={15} />
                  </span>
                  <p>{answer}</p>
                </div>
              ) : null}
            </div>

            <div className="guide-mcp-claude-composer">
              <p
                className={cn(
                  "guide-mcp-claude-input",
                  !state.composer && "is-placeholder",
                )}
              >
                {state.composer || labels.placeholder}
                {state.typing ? (
                  <span className="guide-mcp-caret" aria-hidden="true" />
                ) : null}
              </p>
              <div className="guide-mcp-claude-composer-row">
                <span className="guide-mcp-claude-icon-btn" aria-hidden="true">
                  <Plus size={13} strokeWidth={2} />
                </span>
                <span className="guide-mcp-claude-icon-btn" aria-hidden="true">
                  <SlidersHorizontal size={12} strokeWidth={2} />
                </span>
                <span
                  className={cn(
                    "guide-mcp-claude-connector",
                    state.connected && "is-on",
                  )}
                >
                  <span className="guide-mcp-claude-connector-dot" />
                  {labels.connector}
                </span>
                <span
                  className={cn(
                    "guide-mcp-claude-send",
                    state.composer && "is-ready",
                  )}
                  aria-hidden="true"
                >
                  <ArrowUp size={13} strokeWidth={2.4} />
                </span>
              </div>
            </div>
          </div>

          <div ref={ostrataRef} className="guide-mcp-ost">
            <div className="guide-mcp-ost-hd">
              <span className="guide-mcp-ost-brand">
                OSTRATA
                <span className="guide-mcp-ost-brand-dot" aria-hidden="true" />
              </span>
              <span className="guide-mcp-ost-object">{script.objectLabel}</span>
              <span
                className={cn(
                  "guide-mcp-ost-status",
                  state.connected && "is-on",
                  activeDir && "is-busy",
                )}
              >
                <span className="guide-mcp-ost-status-dot" />
                {state.connected ? labels.connected : labels.waiting}
              </span>
            </div>

            <div className="guide-mcp-ost-list">
              {visibleRecords.map((record) => {
                const matched = state.matched.includes(record.id);
                const noted = state.noted.includes(record.id);
                const newStage = state.updated[record.id];
                const isOpen = state.openId === record.id;
                const detail =
                  isOpen && script.detail.id === record.id ? script.detail : null;
                return (
                  <article
                    key={record.id}
                    className={cn(
                      "guide-mcp-rec",
                      (matched || isOpen) && "is-match",
                      anyMatch && !matched && "is-dim",
                    )}
                  >
                    {newStage ? (
                      <span className="guide-mcp-rec-dot" aria-hidden="true" />
                    ) : null}
                    <div className="guide-mcp-rec-title">
                      <span className="guide-mcp-rec-type">{script.objectType}</span>
                      <span className="guide-mcp-rec-name">{record.name}</span>
                    </div>
                    <span className="guide-mcp-rec-meta">
                      <span className="guide-mcp-rec-meta-text">{record.meta}</span>
                      {noted ? (
                        <span className="guide-mcp-rec-note">
                          <StickyNote size={9} strokeWidth={2.4} aria-hidden="true" />
                          1 {labels.note}
                        </span>
                      ) : null}
                    </span>
                    <span
                      key={newStage ? "new" : "old"}
                      className={cn(
                        "guide-mcp-rec-badge",
                        newStage && "is-changed",
                      )}
                    >
                      {newStage ?? record.stage}
                    </span>
                    <span className="guide-mcp-rec-time">
                      {newStage ? labels.now : record.lastContact}
                    </span>

                    {detail ? (
                      <div className="guide-mcp-rec-detail">
                        {state.openSections.includes("fields")
                          ? detail.fields.map((field) => (
                              <div key={field.label} className="guide-mcp-rec-field">
                                <span>{field.label}</span>
                                <span>{field.value}</span>
                              </div>
                            ))
                          : null}
                        {state.openSections.includes("notes") ? (
                          <div className="guide-mcp-rec-field guide-mcp-rec-field--section">
                            <span>{detail.notesLabel}</span>
                            <span>{detail.notesValue}</span>
                          </div>
                        ) : null}
                        {state.openSections.includes("related") ? (
                          <div className="guide-mcp-rec-field guide-mcp-rec-field--section">
                            <span>{detail.relatedLabel}</span>
                            <span>{detail.relatedValue}</span>
                          </div>
                        ) : null}
                      </div>
                    ) : null}

                    {state.cursorId === record.id ? (
                      <span className="guide-mcp-cursor" aria-hidden="true">
                        <MousePointer2 size={13} strokeWidth={2} />
                        <span>Claude</span>
                      </span>
                    ) : null}
                  </article>
                );
              })}
            </div>

            <div className="guide-mcp-ost-log">
              <span className="guide-mcp-ost-log-hd">
                {labels.activity}
                <span>{labels.via}</span>
              </span>
              {state.log
                .slice(-2)
                .reverse()
                .map((entry) => (
                  <span key={entry} className="guide-mcp-ost-log-row">
                    <ClaudeMark size={11} />
                    <span className="guide-mcp-ost-log-text">{entry}</span>
                    <span className="guide-mcp-ost-log-time">{labels.now}</span>
                  </span>
                ))}
            </div>
          </div>

          <code className="guide-mcp-endpoint">{endpointLabel}</code>
        </div>
      </div>

      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {announce}
      </div>
    </div>
  );
}
