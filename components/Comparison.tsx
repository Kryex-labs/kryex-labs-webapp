"use client";

import * as I from "./Icons";
import * as B from "./BrandIcons";
import { useReducedMotion, useReveal } from "./useReveal";
import RevealText from "./RevealText";

/* ═══════════════════════════════════════════════════════════════════════
   Comparison — REWRITE (2026-08-07). The first version compared Kryex
   against fuzzy "categories" (cloud coding agents / cloud-native gateways)
   and claimed nobody blocks an action before it runs. Deepak pushed back:
   who exactly is being compared, and is the claim even true anymore?

   It wasn't. Researched current (2026) sources before rebuilding:
   - Claude Code ships permission rules + managed org policy + a
     self-hosted gateway pattern with audit logging to the customer's own
     CloudTrail — but policy distribution still runs through Anthropic's
     channel.
   - GitHub Copilot has pre-execution hooks and enterprise
     managed-settings.json enforced by every client — GitHub's cloud is
     the policy plane.
   - Cursor shipped self-hosted cloud agents (Mar 2026) and an
     Organizations admin layer (Jun 2026) — but the orchestration layer
     itself still runs through Cursor's own cloud (SOC 2 Type II AWS,
     confirmed no on-prem as of Jul 2026).
   - Cline has an Enterprise tier with access controls and audit trails,
     scoped to Cline sessions. OpenCode is open-source/local with no
     built-in policy layer — governance there is whatever hook you wire
     in yourself.
   - AWS Bedrock AgentCore Policy reached GA — it evaluates every tool
     call before execution, for agents built on AWS's own stack. Azure's
     Agent365 and Google Vertex are the same pattern in their own clouds.

   So "nobody blocks a command before it runs" is false today — real
   governance exists almost everywhere now. The true, checkable gap:
   every one of the above is a SEPARATE, vendor-owned system. A company
   using more than one of these ends up with N policy engines and N
   audit trails that don't talk to each other. Kryex is the one
   self-hosted layer with a single grant model and a single
   customer-owned audit trail — not bolted onto whichever editor or
   agent a developer already picks, but built as its own agent from the
   ground up.

   SECOND ROUND (same day): the above framing still missed the actual
   architectural claim — Deepak's exact words: most of what looks like
   "governance" in the market is a tool asking its OWN USER for approval.
   The user is still the one deciding. Kryex is different in kind, not
   degree: the ADMIN sets the grant, server-side, and it holds even when
   the requesting user says yes. Approval is not authorization. That
   needed a concrete, undeniable scene, not another abstract claim — so
   this now leads with exactly the scenario Deepak described: a junior
   dev (Alex) with READ-only on orders_db asks the agent to run an
   UPDATE, clicks Approve on it himself — and Kryex still blocks it,
   because Alex's grant, not Alex's consent, is what's checked. Built
   with the REAL product chrome (`.kx-approval`, `.kx-err-card` from
   window.css — the same classes Enforcement.tsx uses) specifically so
   it reads as a product screenshot, not an illustration. The tool grid
   below is now framed as supporting evidence for a claim already proven,
   not the headline claim itself.
   ═══════════════════════════════════════════════════════════════════════ */

type Tool = {
  label: string;
  Logo: (p: { className?: string }) => React.ReactElement;
  kind: string;
  note: string;
};

const TOOLS: Tool[] = [
  { label: "Claude Code", Logo: B.Claude, kind: "CLI agent", note: "Permission rules + managed policy — distributed through Anthropic's own channel." },
  { label: "Codex", Logo: B.OpenAI, kind: "CLI agent", note: "Local permission modes — policy config still ties back to OpenAI's settings." },
  { label: "GitHub Copilot", Logo: B.GitHub, kind: "IDE / cloud agent", note: "Pre-execution hooks + managed-settings.json — enforced by GitHub's cloud." },
  { label: "Cursor", Logo: B.Cursor, kind: "IDE / cloud agent", note: "Org admin controls, self-hosted workers — orchestration still runs through Cursor's cloud." },
  { label: "Cline", Logo: B.Cline, kind: "IDE agent", note: "Enterprise tier adds access controls and audit trails — scoped to Cline sessions." },
  { label: "OpenCode", Logo: B.OpenCode, kind: "CLI agent", note: "Open-source and local — governance is whatever hook or plugin you wire in yourself." },
  { label: "AWS Bedrock", Logo: B.AWS, kind: "Cloud gateway", note: "AgentCore Policy evaluates every tool call — for agents built on AWS's own stack." },
  { label: "Azure AI Foundry", Logo: B.Azure, kind: "Cloud gateway", note: "Agent365 governs the agent estate — Microsoft's control plane, Microsoft's policy language." },
  { label: "Google Vertex", Logo: B.GoogleGemini, kind: "Cloud gateway", note: "Agent governance inside Vertex — Google's cloud, Google's policy plane." },
];

const UNIFIED = [
  "Grant-checked, not consent-checked — approval never overrides the grant",
  "One grant model, across every agent above",
  "One audit trail you own, not nine vendor-held ones",
];

export default function Comparison() {
  const reduced = useReducedMotion();
  const reveal = useReveal<HTMLDivElement>(reduced);

  return (
    <section className="cmp" id="comparison">
      <div className="cmp-scene-glow" aria-hidden="true" />
      <div className="wrap">
        <div className={`cmp-inner ${reveal.shown ? "shown" : ""}`} ref={reveal.ref}>
          <span className="cmp-eyebrow">Comparison</span>
          <RevealText as="h2" lines={["Most tools govern the model call or ask the user to approve. Kryex also checks the grant at execution."]} />
          <p className="cmp-sub">
            Most of what the market calls &ldquo;governance&rdquo; is a tool asking its own user for
            approval. The user is still the one deciding. Kryex checks the grant, not the consent
            — and it holds even when the user says yes.
          </p>

          <div className="cmp-scene">
            <div className="cmp-persona">
              <span className="cmp-persona-avatar">AK</span>
              <div>
                <span className="cmp-persona-name">Alex · Junior Developer</span>
                <span className="cmp-persona-grant">
                  Grant on <span className="mono">orders_db</span>:
                  <span className="kx-cap have cmp-persona-cap">READ only</span>
                </span>
              </div>
            </div>

            <p className="cmp-scene-line">
              Alex asks the agent to fix a bad price. It writes the query and asks Alex to confirm.
            </p>

            <div className="kx-approval resolved approved cmp-scene-card">
              <div className="kx-approval-head">
                <I.Check className="ico ico-sm kx-res-icon" />
                Allowed once — SQL statement · approved by Alex
              </div>
              <div className="kx-approval-body">
                <code className="kx-cmd">UPDATE orders SET price = 42 WHERE id = 43;</code>
              </div>
            </div>

            <div className="cmp-scene-arrow" aria-hidden="true">
              <I.ArrowRight className="ico" />
              <span>but the approval isn&apos;t the last word</span>
            </div>

            <div className="kx-err-card cmp-scene-card">
              <div className="kx-err-head">
                <I.Lock className="ico ico-sm kx-err-ico" />
                <span className="kx-err-summary">Blocked — orders_db.query</span>
                <span className="kx-caps">
                  <span className="kx-cap have">READ</span>
                  <I.ArrowRight className="ico ico-xs" />
                  <span className="kx-cap need">WRITE</span>
                </span>
              </div>
              <div className="kx-err-hint">
                Alex&apos;s own approval doesn&apos;t change Alex&apos;s grant. Capability{" "}
                <strong>READ &lt; WRITE</strong> — the write never reaches the database.
                <span className="kx-err-audit">
                  <I.Shield className="ico ico-xs" /> Decided server-side · not the agent&apos;s call,
                  not Alex&apos;s
                </span>
              </div>
            </div>

            <p className="cmp-scene-footer">
              To fix this legitimately: an admin raises Alex&apos;s grant, or the write routes to
              someone who already has it — see the full sequence in{" "}
              <a href="#architecture">How governance works</a>.
            </p>
          </div>

          <h3 className="cmp-tier-heading">And where other tools do have policy, it stops at their own walls</h3>

          <div className="cmp-silo-grid">
            {TOOLS.map((t) => (
              <div className="cmp-silo" key={t.label}>
                <div className="cmp-silo-head">
                  <span className="cmp-silo-logo">
                    <t.Logo className="cmp-silo-logo-svg" />
                  </span>
                  <div>
                    <span className="cmp-silo-name">{t.label}</span>
                    <span className="cmp-silo-kind">{t.kind}</span>
                  </div>
                </div>
                <p className="cmp-silo-note">{t.note}</p>
              </div>
            ))}
          </div>

          <div className="cmp-connectors" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>

          <div className="cmp-unify">
            <div className="cmp-unify-head">
              <I.KryexMark className="cmp-unify-mark" />
              <div>
                <h3>One agent, not bolted onto another</h3>
                <p>Self-hosted, one policy, built as its own coding agent from the ground up.</p>
              </div>
            </div>
            <ul className="cmp-unify-list">
              {UNIFIED.map((u) => (
                <li key={u}>
                  <I.Check className="ico" />
                  {u}
                </li>
              ))}
            </ul>
            <a className="cmp-unify-link" href="#deployment">
              See how it deploys
              <I.ArrowRight className="ico" />
            </a>
          </div>

          <p className="cmp-why">
            Every other gateway governs the model call. Kryex owns the agent that makes it — so
            the check happens where the action actually happens, not one layer removed from it.
          </p>

          <p className="cmp-footnote">
            Reviewed October 2026, based on vendors&apos; public docs. Reflects each vendor&apos;s own
            public docs and product announcements as of this writing, not aspirational roadmaps on
            either side. Governance is improving everywhere — the gap is that it stops at each
            vendor&apos;s own boundary.
          </p>
        </div>
      </div>
    </section>
  );
}
