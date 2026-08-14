import type { Metadata } from "next";
import Link from "next/link";
import * as I from "@/components/Icons";
import Deployment from "@/components/Deployment";
import DocsPageHead from "@/components/DocsPageHead";
import DocsCaseStudy from "@/components/DocsCaseStudy";

/* Product doc §6 — same three facts the interactive switcher above shows
   live, restated as durable prose so the page reads completely without
   JS and the assistant's read_doc_page tool has real sentences to quote,
   not just a UI description. */
const MODES = [
  {
    name: "Native",
    strength: "Strongest enforcement",
    body: "The customer runs Kryex's own agent and runtime, self-hosted. Policy is enforced at the moment of action — a junior developer's agent attempting an ALTER TABLE against production is blocked before it runs, not flagged afterward. This is where Kryex's differentiated technology, execution-boundary enforcement, actually lives.",
  },
  {
    name: "Gateway",
    strength: "Frictionless adoption",
    body: "The customer keeps whatever agent they already use — Cursor, Cline, OpenCode — and points its model configuration at a self-hosted Kryex gateway instead of a raw provider endpoint. Every prompt is now governed with zero workflow change for the developer. Governs the brain only.",
  },
  {
    name: "MCP",
    strength: "Compatibility bridge",
    body: "Enterprise tools are exposed to any agent — not just Kryex's own — through a governed Model Context Protocol layer. Built for organizations with heterogeneous agent tooling already in place. Not the core enforcement story: the agent decides whether to call it.",
  },
];

export const metadata: Metadata = {
  title: "Deployment Modes — Kryex Docs",
  description: "Native, Gateway, and MCP — three ways in, in increasing order of migration effort and decreasing order of enforcement strength.",
};

export default function DeploymentDocs() {
  return (
    <>
      <DocsPageHead
        icon={I.Cpu}
        kicker="Deployment Modes"
        title="Three ways in. One gate."
        lede="Kryex meets an enterprise where its current tooling already is. There are three modes, in increasing order of enforcement strength and decreasing order of migration effort — most teams land in Gateway first, then expand into Native as trust deepens."
      />

      <h2 id="the-three-modes">The three modes, live</h2>
      <p>
        Switch the pill above the diagram to trace the exact path a call takes in each mode — the
        dashed amber arc that appears in MCP mode is the actual claim, drawn rather than just
        asserted: a real second path around the gate.
      </p>
      <div className="docs-embed">
        <Deployment compact />
      </div>

      <h2 id="which-mode">Which mode should you start with?</h2>
      <p>
        <strong>Gateway</strong> is the fastest path to proving value — zero workflow change for
        developers, every prompt governed from day one. <strong>Native</strong> is where the
        differentiated technology lives: execution-boundary enforcement, the full brain-and-hands
        story in one deployment. <strong>MCP</strong> is a compatibility bridge for agents that
        can&apos;t point at a custom endpoint at all (Claude Code, Codex) — useful, but it&apos;s
        the one mode where the agent itself decides whether to call the check, not a structural
        wall.
      </p>

      <div className="docs-callout">
        <I.Alert className="ico" />
        <p>
          <strong>MCP mode is agent-mediated, not structural.</strong> A user who insists can talk
          the agent into skipping the check. This is stated plainly rather than glossed over —
          see the dashed bypass path in the diagram above when MCP is selected.
        </p>
      </div>

      <DocsCaseStudy
        title="An honest gap, drawn on the diagram instead of buried in a footnote"
        problem="Most vendors describing a weaker enforcement mode either don't mention the gap at all, or bury it in fine print far from the diagram that's supposed to explain the architecture — leaving a customer to discover the limitation the hard way, in production."
        solution="MCP mode's gap isn't a caveat added after the fact — it's drawn directly into the live diagram above as a real, dashed, amber arc looping around the gate: a literal second path a call can take that skips the Tool Proxy, visible the moment MCP is selected."
        example="Switch the pill above to MCP and the bypass arc appears immediately, labeled 'agent can choose to skip this' — the same diagram that shows Native and Gateway as fully enforced shows MCP's real limitation without needing separate text to explain it."
        impact="The trade-off is something a customer can see and decide about before they deploy, not something they discover after."
      />

      <h2 id="all-three">All three, in detail</h2>
      <div className="docs-role-grid" style={{ gridTemplateColumns: "1fr" }}>
        {MODES.map((m) => (
          <div className="docs-role" key={m.name}>
            <h3 style={{ display: "flex", alignItems: "center", gap: 8 }}>
              {m.name}
              <span className="docs-badge role">{m.strength}</span>
            </h3>
            <p>{m.body}</p>
          </div>
        ))}
      </div>

      <h2 id="typical-path">The typical adoption path</h2>
      <p>
        Most enterprises land in Gateway first — it&apos;s the fastest way to prove Kryex governs
        model traffic correctly with no workflow disruption. As trust deepens and the team is
        ready for full execution-boundary enforcement, they expand into Native. MCP stays a
        compatibility bridge for whichever agents can&apos;t be pointed at a custom endpoint at
        all, used alongside the other two rather than as a replacement for them. See{" "}
        <Link href="/docs/en/tool-calling">Tool Calling &amp; Governed Actions</Link> for what
        happens after a call passes through whichever gate is in front of it.
      </p>
    </>
  );
}
