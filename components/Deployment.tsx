"use client";

import Link from "next/link";
import * as I from "./Icons";
import { useReducedMotion, useReveal } from "./useReveal";
import RevealText from "./RevealText";

/* ═══════════════════════════════════════════════════════════════════════
   How it deploys — a live trace of the call, not a labeled box diagram.

   Grounded in the real architecture (Figma "01 · System Architecture",
   fileKey Pv72255cYrgE7KKMKvyUpA, node 1:2): Kryex IS the agent. Every
   action already runs through Kryex's own Tool Proxy → PDP before it
   happens. There's no separate client to trust; governed systems are reached only through Kryex Server, so
   there's nothing to compare against and nothing to pick between.

   REVISED — this used to present three integration paths (Native /
   Gateway / MCP), the last two being ways to bolt Kryex onto a
   third-party editor or agent instead of adopting Kryex Code itself.
   Per repositioning: the product is the coding agent, not a gateway you
   attach to someone else's — so this is native-only now, no mode
   switcher. Gateway/MCP as governed CONNECTION types (an MCP server
   Kryex itself connects to, same as a database or a browser) are a
   completely different concept and are untouched everywhere else on the
   site — this component only ever described the three ways to adopt
   Kryex in the first place, not what it can connect to once adopted. */

export default function Deployment({ compact = false }: { compact?: boolean }) {
  const reduced = useReducedMotion();
  const reveal = useReveal<HTMLDivElement>(reduced);

  return (
    <section className={`dep2 ${compact ? "compact" : ""}`} id={compact ? undefined : "deployment"}>
      <div className={compact ? "" : "wrap"}>
        <div className={`dep2-inner ${reveal.shown ? "shown" : ""}`} ref={reveal.ref}>
          {!compact && (
            <>
              <span className="dep2-eyebrow">How it deploys</span>
              <RevealText as="h2" lines={["Kryex is the agent. Governed systems go through one gate."]} />
              <p className="dep2-sub">
                No separate client to trust, no config pointing somewhere else — Kryex already is
                the client. Governed systems are reachable only through Kryex Server, as long as
                their credentials live only there.
              </p>
            </>
          )}

          <div className="dep2-stage">
            <FlowDiagram reduced={reduced} />
          </div>

          <div className="dep2-detail">
            <span className="dep2-risk protected">
              <I.Shield className="ico" />
              Structurally enforced
            </span>
            <h3>Kryex is the agent</h3>

            <dl className="dep2-facts">
              <div className="dep2-fact">
                <dt>For</dt>
                <dd>Teams adopting Kryex as their coding agent, not bolting it onto an existing one.</dd>
              </div>
              <div className="dep2-fact">
                <dt>Setup</dt>
                <dd>Nothing to configure — Kryex already is the client.</dd>
              </div>
              <div className="dep2-fact">
                <dt>Enforcement</dt>
                <dd>Server-side. Database, MCP and browser actions pass through Kryex&apos;s own Tool Proxy → PDP before they run; proposed commands are checked against your command rules.</dd>
              </div>
            </dl>
          </div>

          {!compact && (
            <div className="dep2-extra">
              <div className="dep2-extra-item">
                <I.Search className="ico ico-sm" />
                <div>
                  <span className="dep2-extra-k">Tool discovery, gated by a human</span>
                  <span className="dep2-extra-v">
                    Every MCP connection is introspected automatically — new or changed tools land
                    quarantined until an admin reviews and approves them. The tool surface shown to
                    the model stays a constant size whether your org has one connection or five
                    hundred.
                  </span>
                </div>
              </div>
              <div className="dep2-extra-item">
                <I.Layers className="ico ico-sm" />
                <div>
                  <span className="dep2-extra-k">Identity-based, not fleet-based</span>
                  <span className="dep2-extra-v">
                    Access is assigned per person or role — junior, senior, lead, admin — and
                    applies instantly. No per-team policy file to hand-build and keep in sync as
                    the org's hierarchy grows.
                  </span>
                </div>
              </div>
              {/* MCP-specific guarantees — every line maps to shipped behaviour
                  documented on /docs/en/mcp-connectors. */}
              <div className="dep2-extra-item dep2-extra-wide">
                <I.Shield className="ico ico-sm" />
                <div>
                  <span className="dep2-extra-k">MCP tools, governed one by one</span>
                  <ul className="dep2-extra-list">
                    <li>
                      <b>Changed tools are pulled automatically.</b> If an MCP tool&apos;s definition
                      changes, it&apos;s taken out of use until an admin re-approves it.
                    </li>
                    <li>
                      <b>Approval holds the actual call.</b> &ldquo;Requires approval&rdquo; holds
                      the call itself until an admin approves, then runs exactly that call.
                    </li>
                    <li>
                      <b>Org-wide control per tool.</b> Allowed, Needs approval, or Blocked for
                      everyone. Destructive tools need approval by default.
                    </li>
                    <li>
                      <b>People connect their own accounts.</b> GitHub, Atlassian and more, as
                      personal connectors. Every call runs as them; the org decides which tools
                      are allowed.
                    </li>
                  </ul>
                  <Link className="dep2-extra-link" href="/docs/en/mcp-connectors">
                    How MCP connectors are secured <I.ArrowRight className="ico ico-xs" />
                  </Link>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function FlowDiagram({ reduced }: { reduced: boolean }) {
  return (
    <div className="dep2-flow">
      <div className="dep2-col dep2-sources">
        <div className="dep2-chip">
          <I.KryexMark className="dep2-chip-logo" />
          <span>Kryex Code</span>
        </div>
      </div>

      <div className={`dep2-line ${reduced ? "" : "active"}`} />

      <div className="dep2-col dep2-gate">
        <div className="dep2-gate-node">
          <I.Shield className="ico" />
          <span className="dep2-gate-pulse" aria-hidden="true" />
        </div>
        <span className="dep2-col-label">Tool Proxy · PDP</span>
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
