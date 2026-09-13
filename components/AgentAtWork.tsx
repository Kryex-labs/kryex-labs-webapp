"use client";

import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import * as I from "./Icons";
import { renderCell } from "./AgentWindow";
import { WORKFLOWS, cellsAt, type Workflow } from "./workflows";
import { useReducedMotion, useReveal } from "./useReveal";
import RevealText from "./RevealText";

/* ═══════════════════════════════════════════════════════════════════════
   Two real sessions, live-played side by side, not one static dump.

   Left reuses the Hero demo's own "debug" workflow verbatim (same
   WORKFLOWS/cellsAt/renderCell the interactive window uses — no second
   copy of that content to drift out of sync) and ends by hitting a grant
   wall, bridging straight into Enforcement's detailed walkthrough right
   after this section.

   Right is a new, purpose-built scenario this section owns on its own —
   an agent working from a governed MCP connection rather than a
   database, since nothing on the page had shown that specific case yet.
   It's a clearly-labeled illustrative example (Eng-Docs-Context-MCP is
   a fictional internal tool, same convention as "ledger-api"/"orders_db"
   elsewhere on this page), but the MECHANISM it shows is real: an MCP
   connection is queried with an explicit capability level, and the
   write that follows still goes through the same approval gate any
   other governed action does — same grant model, same audit trail,
   per the real claim already made in Deployment.tsx. Deliberately NOT
   added to workflows.ts's own WORKFLOWS array — that list populates the
   Hero's own suggestion cards, and this scenario was designed for a
   fixed two-up layout here, not for a visitor to pick standalone.

   Both panels autoplay on their own timer (the exact same step-driver
   pattern AgentWindow.tsx uses — `setTimeout` chained off each step's
   own `ms`), starting once the section scrolls into view, auto-scrolling
   to follow new content the way a real chat does, and looping back to
   the start a few seconds after finishing so the section stays alive
   for as long as a visitor's looking at it. Fixed max-height with its
   own scrollbar instead of letting the whole page section grow to fit
   whichever workflow is longer. Reduced motion skips all of this and
   renders each workflow at its finished state, no animation, no loop —
   the established convention everywhere else on this page. */

const debugWf = WORKFLOWS.find((w) => w.id === "debug")!;

const mcpWf: Workflow = {
  id: "mcp-example",
  category: "Building against a governed MCP",
  short: "Update the retry runbook",
  prompt: "Our payments retry policy changed last quarter — check the internal eng docs and update the on-call runbook to match.",
  term: [],
  steps: [
    { status: "Connecting to Eng-Docs-Context-MCP…", ms: 1300, op: { t: "add", cell: {
      k: "tools", isRunning: true,
      running: "Querying Eng-Docs-Context-MCP",
      done: "Queried 1 governed MCP connection",
      count: "2 tool calls · 1.4s",
      rows: [
        ["Connected", "Eng-Docs-Context-MCP", "capability: READ"],
        ["Queried", "“payments retry policy”", "3 docs found"],
      ],
    } } },
    { status: "Reading the returned docs…", ms: 1500, op: { t: "done" } },
    { status: "Comparing against the runbook…", ms: 2000, op: { t: "add", cell: {
      k: "md",
      text: "The retry policy doc — updated last quarter — now caps retries at 3 with exponential backoff, up to 30s. The on-call runbook still says 5 retries, fixed 10s delay. That's the drift.",
    } } },
    { status: "Planning the update…", ms: 1400, op: { t: "add", cell: {
      k: "todo", done: 0,
      items: ["Correct the retry parameters in the runbook", "Cite the source doc", "Flag the on-call channel"],
    } } },
    { status: "Editing the runbook…", ms: 1500, op: { t: "add", cell: {
      k: "tools", isRunning: true,
      running: "Editing payments-retry.md",
      done: "Edited runbooks/payments-retry.md +2 −2",
      count: "1 tool call · 0.8s",
      rows: [["Edit", "runbooks/payments-retry.md", "applied"]],
      diff: [
        { o: 14, t: "- Retries: 5, fixed 10s delay", k: "del" },
        { n: 14, t: "+ Retries: 3, exponential backoff (max 30s)", k: "add" },
        { n: 15, t: "+ Source: Eng-Docs-Context-MCP — payments retry policy", k: "add" },
      ],
    } } },
    { status: "Verifying the change…", ms: 1400, op: { t: "done" } },
    { status: "Requesting sign-off…", ms: 2000, op: { t: "add", cell: {
      k: "approval",
      tool: "run_command",
      cmd: "git commit -m \"docs: correct retry policy in on-call runbook\"",
    } } },
    { status: "Publishing the update…", ms: 1800, op: { t: "approve" } },
    { status: "Ready for review.", ms: 2600, op: { t: "add", cell: {
      k: "md",
      text: "Runbook now matches the real policy, sourced straight from Eng-Docs-Context-MCP — same grant model and audit trail as any other governed connection.",
    } } },
    { status: "Ready for review.", ms: 2600, op: { t: "add", cell: {
      k: "meta", time: "42s", tokens: "9.1k", note: "1 governed MCP query · 1 file changed",
    } } },
  ],
};

const noop = () => {};
const RESTART_PAUSE_MS = 3200;

function WorkflowPanel({ wf, label }: { wf: Workflow; label: string }) {
  const reduced = useReducedMotion();
  const reveal = useReveal<HTMLDivElement>(reduced);
  const [step, setStep] = useState(reduced ? wf.steps.length - 1 : -1);
  const streamRef = useRef<HTMLDivElement>(null);

  /* Starts the first time this panel scrolls into view, never again after —
     the loop below (not this effect) is what re-starts subsequent runs. */
  useEffect(() => {
    if (reduced || !reveal.shown || step >= 0) return;
    setStep(0);
  }, [reveal.shown, reduced, step]);

  /* The step driver — identical shape to AgentWindow.tsx's own: advance one
     step after that step's own `ms`, then pause and loop back to the start
     once the sequence finishes, so the section stays visibly alive rather
     than freezing on its last frame forever. */
  useEffect(() => {
    if (reduced || step < 0) return;
    const atEnd = step >= wf.steps.length - 1;
    const t = setTimeout(() => setStep(atEnd ? 0 : step + 1), atEnd ? RESTART_PAUSE_MS : wf.steps[step].ms);
    return () => clearTimeout(t);
  }, [step, reduced, wf]);

  /* Follows new content the way a real chat does — but only while the
     visitor was already at the bottom. The first version here always
     forced scrollTop to the bottom on every new cell, which fights
     anyone who scrolls up mid-session to actually read something —
     exactly the bug AgentWindow.tsx's own live demo already solved once
     (see its `lastBounds`/`wasAtBottom` comment): read scrollTop fresh
     on every check rather than caching it, since a manual scroll between
     two renders would otherwise go unnoticed and get overridden right
     back to the bottom. Reusing that exact technique here instead of
     re-deriving a second, weaker version of it. */
  const lastBounds = useRef({ height: 0, client: 0 });
  useLayoutEffect(() => {
    const el = streamRef.current;
    if (!el) return;
    const { height: prevHeight, client: prevClient } = lastBounds.current;
    const wasAtBottom = prevHeight === 0 || prevHeight - el.scrollTop - prevClient < 72;
    if (wasAtBottom) el.scrollTop = el.scrollHeight;
    lastBounds.current = { height: el.scrollHeight, client: el.clientHeight };
  }, [step]);

  const cells = step >= 0 ? cellsAt(wf, step) : [];
  const running = step >= 0 && step < wf.steps.length - 1;

  return (
    <div className="agentwork-col" ref={reveal.ref}>
      <h3 className="agentwork-col-label">{label}</h3>
      <div className="agentwork-panel" ref={streamRef}>
        <div className="kx-cell-user">
          <div className="kx-bubble">{wf.prompt}</div>
        </div>
        <div className="kx-cell-assistant">
          {cells.map((c, i) => (
            <Fragment key={i}>{renderCell(c, noop, reduced)}</Fragment>
          ))}
          {running && (
            <div className="kx-turn-meta thinking">
              <I.Spark className="ico ico-sm ico-fill kx-spark" />
              <span key={step}>{wf.steps[step].status}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function AgentAtWork() {
  const reduced = useReducedMotion();
  const heading = useReveal<HTMLDivElement>(reduced);

  return (
    <section className="agentwork">
      <div className="wrap">
        <div className={`agentwork-inner ${heading.shown ? "shown" : ""}`} ref={heading.ref}>
          <span className="agentwork-eyebrow">Watch it work</span>
          <RevealText as="h2" lines={["Two different problems.", "The same real agent."]} />
          <p className="agentwork-sub">
            Not mockups — real product chrome, run to the actual end. A database incident, a
            governed knowledge base — whatever the task looks like, it plans, reads, writes, and
            checks in with the gate before it acts, every time.
          </p>

          <div className="agentwork-grid">
            <WorkflowPanel wf={debugWf} label="Fixing a production incident" />
            <div className="agentwork-divider" aria-hidden="true" />
            <WorkflowPanel wf={mcpWf} label="Building against a governed MCP" />
          </div>
        </div>
      </div>
    </section>
  );
}
