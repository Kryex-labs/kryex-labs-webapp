"use client";

import { useState } from "react";
import * as I from "./Icons";
import * as B from "./BrandIcons";
import { useReducedMotion, useReveal } from "./useReveal";
import RevealText from "./RevealText";

/* ═══════════════════════════════════════════════════════════════════════
   Deployment modes — a live trace of the call, not a labeled box diagram.

   Grounded in the real architecture (Figma "01 · System Architecture",
   fileKey Pv72255cYrgE7KKMKvyUpA, node 1:2) plus the exact routing Deepak
   spelled out:

   Native  — Kryex IS the agent. Every action already runs through Kryex's
             own Tool Proxy → PDP before it happens. There is no separate
             client to trust, so there is no path around the gate.
   Gateway — BYOM editors (Cursor, Cline, OpenCode, ...) that let you point
             their model config elsewhere. Configure the provider key in
             Kryex instead of the tool itself; Kryex exposes an
             OpenAI-compatible endpoint (the "Model Gateway" / brain path
             in the architecture) and holds the real key server-side.
             Every prompt is structurally forced through the gateway.
   MCP     — Claude Code / Codex don't allow a third-party endpoint at all,
             so Kryex ships as an MCP server they can call instead. The
             real gap: the agent decides whether to call it. Unlike the
             other two modes, there is no structural wall — a user who
             insists can still talk the agent into skipping the tool. The
             diagram draws this literally, as a second, dashed, bypass
             path around the gate — that IS the "elevated risk" claim,
             not a caption next to it.
   ═══════════════════════════════════════════════════════════════════════ */

type ModeId = "native" | "gateway" | "mcp";

type Source = { label: string; Logo: (p: { className?: string }) => React.ReactElement };

const MODES: {
  id: ModeId;
  short: string;
  riskLabel: string;
  risk: "protected" | "elevated";
  title: string;
  gateLabel: string;
  facts: { for: string; setup: string; enforcement: string };
  sources: Source[];
  bypass: boolean;
}[] = [
  {
    id: "native",
    short: "Native",
    risk: "protected",
    riskLabel: "Recommended — structurally enforced",
    title: "Kryex is the agent",
    gateLabel: "Tool Proxy · PDP",
    facts: {
      for: "Teams adopting Kryex as their coding agent, not bolting it onto an existing one.",
      setup: "Nothing to configure — Kryex already is the client.",
      enforcement: "Structural. Every read, write, and execute passes through Kryex's own Tool Proxy → PDP before it runs.",
    },
    sources: [{ label: "Kryex Code", Logo: I.KryexMark }],
    bypass: false,
  },
  {
    id: "gateway",
    short: "Gateway",
    risk: "protected",
    riskLabel: "Structurally enforced",
    title: "Bring your own editor",
    gateLabel: "Model Gateway",
    facts: {
      for: "Teams already on Cursor, Cline, OpenCode, or any editor that lets you set a custom model endpoint.",
      setup: "Point the tool's model config at Kryex instead of the provider — Kryex holds the real key server-side.",
      enforcement: "Structural. Kryex exposes the only endpoint configured — there's no other path to a model.",
    },
    sources: [
      { label: "Cursor", Logo: B.Cursor },
      { label: "Cline", Logo: B.Cline },
      { label: "OpenCode", Logo: B.OpenCode },
    ],
    bypass: false,
  },
  {
    id: "mcp",
    short: "MCP",
    risk: "elevated",
    riskLabel: "Elevated risk — agent-mediated",
    title: "Claude Code & Codex",
    gateLabel: "Kryex MCP",
    facts: {
      for: "Agents that don't allow a third-party endpoint at all — Claude Code, Codex.",
      setup: "Kryex ships as an MCP server the agent can call to check policy before acting.",
      enforcement: "Agent-mediated, not structural. The agent decides whether to call it — a user who insists can talk it past the check.",
    },
    sources: [
      { label: "Claude Code", Logo: B.Claude },
      { label: "Codex", Logo: B.OpenAI },
    ],
    bypass: true,
  },
];

export default function Deployment({ compact = false }: { compact?: boolean }) {
  const reduced = useReducedMotion();
  const reveal = useReveal<HTMLDivElement>(reduced);
  const [active, setActive] = useState<ModeId>("native");
  const mode = MODES.find((m) => m.id === active)!;

  return (
    <section className={`dep2 ${compact ? "compact" : ""}`} id={compact ? undefined : "deployment"}>
      <div className={compact ? "" : "wrap"}>
        <div className={`dep2-inner ${reveal.shown ? "shown" : ""}`} ref={reveal.ref}>
          {!compact && (
            <>
              <span className="dep2-eyebrow">How it deploys</span>
              <RevealText as="h2" lines={["Three ways in. One gate every call still has to pass."]} />
              <p className="dep2-sub">
                The route to Kryex changes. Whether that route can be talked around does not —
                except once, and we&apos;re not going to pretend otherwise.
              </p>
            </>
          )}

          <div className="dep2-switch" role="tablist" aria-label="Deployment modes">
            {MODES.map((m) => (
              <button
                key={m.id}
                role="tab"
                aria-selected={m.id === active}
                className={`dep2-switch-btn ${m.id === active ? "active" : ""}`}
                onClick={() => setActive(m.id)}
              >
                {m.short}
              </button>
            ))}
          </div>

          <div className="dep2-stage">
            <FlowDiagram mode={mode} reduced={reduced} />
          </div>

          <div className="dep2-detail" key={mode.id}>
            <span className={`dep2-risk ${mode.risk}`}>
              {mode.risk === "elevated" ? <I.Alert className="ico" /> : <I.Shield className="ico" />}
              {mode.riskLabel}
            </span>
            <h3>{mode.title}</h3>

            <dl className="dep2-facts">
              <div className="dep2-fact">
                <dt>For</dt>
                <dd>{mode.facts.for}</dd>
              </div>
              <div className="dep2-fact">
                <dt>Setup</dt>
                <dd>{mode.facts.setup}</dd>
              </div>
              <div className={`dep2-fact ${mode.risk === "elevated" ? "warn" : ""}`}>
                <dt>Enforcement</dt>
                <dd>{mode.facts.enforcement}</dd>
              </div>
            </dl>
          </div>
        </div>
      </div>
    </section>
  );
}

function FlowDiagram({ mode, reduced }: { mode: (typeof MODES)[number]; reduced: boolean }) {
  return (
    <div className={`dep2-flow ${mode.bypass ? "has-bypass" : ""}`} key={mode.id}>
      {mode.bypass && (
        <svg className="dep2-bypass" viewBox="0 0 600 140" preserveAspectRatio="none" aria-hidden="true">
          <path d="M 90 70 C 220 -10, 380 -10, 510 70" className="dep2-bypass-path" />
        </svg>
      )}
      {mode.bypass && (
        <div className="dep2-bypass-tag">
          <I.Alert className="ico" />
          agent can choose to skip this
        </div>
      )}

      <div className="dep2-col dep2-sources">
        {mode.sources.map((s) => (
          <div className="dep2-chip" key={s.label}>
            <s.Logo className="dep2-chip-logo" />
            <span>{s.label}</span>
          </div>
        ))}
      </div>

      <div className={`dep2-line ${reduced ? "" : "active"}`} />

      <div className="dep2-col dep2-gate">
        <div className="dep2-gate-node">
          <I.Shield className="ico" />
          <span className="dep2-gate-pulse" aria-hidden="true" />
        </div>
        <span className="dep2-col-label">{mode.gateLabel}</span>
      </div>

      <div className={`dep2-line ${reduced ? "" : "active"}`} />

      <div className="dep2-col dep2-exec">
        <div className="dep2-exec-node">
          <I.Terminal className="ico" />
        </div>
        <span className="dep2-col-label">Execution</span>
      </div>
    </div>
  );
}
