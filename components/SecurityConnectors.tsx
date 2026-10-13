"use client";

import Link from "next/link";
import * as I from "./Icons";
import { useReducedMotion, useReveal } from "./useReveal";
import RevealText from "./RevealText";

/* ═══════════════════════════════════════════════════════════════════════
   MCP connectors — the security summary. Same section vocabulary as
   SecurityNetwork (eyebrow, one-line headline, sub, three cards), sourced
   from Kryex MCP Connectors — Architecture, Security & Governance. The
   full mechanics (call flow, tiering, drift, envelope encryption, known
   limits) live on /docs/en/mcp-connectors; this section links there
   rather than repeating it. ═══════════════════════════════════════════ */

const POINTS = [
  {
    icon: I.Lock,
    title: "Credentials stay on the server",
    body: "Every MCP call runs from Kryex Server. Credentials are sealed with a per-organization key bound to the org's ID, and no API ever returns one — the desktop only sends which tool and which arguments.",
  },
  {
    icon: I.Shield,
    title: "No tool runs until a human approves it",
    body: "Discovered tools start quarantined. An AI suggests READ / WRITE / ADMIN, a keyword floor stops it understating risk, and an admin decides. A tool whose definition changes goes back to quarantine.",
  },
  {
    icon: I.Check,
    title: "Per person, per tool, default deny",
    body: "READ, WRITE and ADMIN are granted independently per user and per tool. \"Requires approval\" holds the call itself until an admin approves, then runs exactly that call.",
  },
];

export default function SecurityConnectors() {
  const reduced = useReducedMotion();
  const reveal = useReveal<HTMLDivElement>(reduced);

  return (
    <section className="sec-net" id="connectors">
      <div className="wrap">
        <div className={`sec-net-inner ${reveal.shown ? "shown" : ""}`} ref={reveal.ref}>
          <span className="sec-eyebrow">MCP connectors</span>
          <RevealText as="h2" lines={["Outside tools, reached without putting a single token on a laptop."]} />
          <p className="sec-sub">
            Kryex Code reaches issue trackers, code hosts, wikis and internal services over the
            Model Context Protocol. Shared organization servers use one service identity; personal
            connectors use each person&apos;s own account. Both are governed from the same console
            and recorded in the same tamper-evident audit log.
          </p>

          <div className="sec-cards">
            {POINTS.map((c, i) => (
              <div className="sec-card" style={{ ["--i" as string]: i }} key={c.title}>
                <div className="sec-card-top">
                  <c.icon className="ico ico-sm" style={{ color: "var(--accent)" }} />
                  <h4>{c.title}</h4>
                </div>
                <p>{c.body}</p>
              </div>
            ))}
          </div>

          <div className="sec-connectors-links">
            <Link className="btn btn-outline" href="/docs/en/mcp-connectors">
              How MCP connectors are secured <I.ArrowRight className="ico" />
            </Link>
            <Link className="btn btn-outline" href="/docs/en/connect-mcp">
              Set up an MCP server
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
