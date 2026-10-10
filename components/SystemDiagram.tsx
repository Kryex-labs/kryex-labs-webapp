"use client";

import { useLayoutEffect, useRef } from "react";
import gsap from "gsap";
import * as I from "./Icons";
import { useReducedMotion, useReveal } from "./useReveal";
import RevealText from "./RevealText";

/* ═══════════════════════════════════════════════════════════════════════
   System architecture — real content from product doc §5 "Product
   Architecture at a Glance" (the ASCII box diagram: Kryex Desktop ◄──►
   Kryex Server ◄──► Kryex Admin, Server as the fulcrum with the database,
   fanning out to the governed connections it enforces).

   REVISED (2026-08-11) after direct feedback on the first pass:
   1. The three governed-connection leaves under-reported what's actually
      registered — the doc names a fourth real category entirely absent
      before: Git / Azure DevOps / Jira for the PR lifecycle (§7.2). Now
      four leaves, not three, and the database leaf names what it
      actually supports (Postgres/MySQL families, §12) instead of the
      generic word "Databases."
   2. Hub subtitles were a keyword dump (`Org chart · connections ·
      approvals · usage & quotas`) — the same mistake made once already
      on the Security page's audit cards. Rewritten as one real
      explanatory sentence fragment per hub, sourced from the doc's own
      framing of what each component IS, not a feature list.
   3. RENAMED (2026-10-09): the middle component was called "Kryex Cloud"
      until a copy pass found that name reading as a third-party hosted
      backend next to an otherwise self-hosted pitch — a buyer skimming
      past it could reasonably assume it's the one piece NOT running on
      their own infrastructure, which is exactly backwards. Renamed to
      "Kryex Server" everywhere on the site; the internal id ("cloud"),
      the "fulcrum" CSS class, and the icon are unchanged, since none of
      those are user-visible. The `.arch-boundary` frame drawn around all
      three hubs together — showing they share one self-hosted perimeter,
      not a property of one node specifically — stays exactly as it was:
      the new name removes the half-second misread the frame was already
      compensating for, but doesn't make the frame redundant, since the
      frame is still the thing that visually states all three run inside
      your walls. A text tag on that frame ("Your infrastructure") was
      tried and cut — the headline, sub-copy, and footnote already say
      this in words; the frame's job is to say it visually, once, without
      repeating itself in a fourth place on the same section.
   4. Icons corrected to match what each component actually does: Cloud
      is the enforcement point, so it gets Shield (a guard glyph, not
      the Server/rack icon that read as a database to the eye); Admin is
      where activity is monitored and configured, so it gets a real
      reporting glyph (`BarChart`, new in Icons.tsx) instead of
      Shield, which now belongs on Cloud specifically. Desktop keeps
      Terminal — unchanged, it was already the right read for "the
      agent."
   5. Mobile no longer horizontal-scrolls a fixed-width diagram — every
      card dimension and font size is `clamp()`-based against the
      diagram's own container width, so the whole composition shrinks as
      one proportional unit instead of requiring a scroll to see the
      rest of it.

   VISUAL TECHNIQUE — studied konghq.com's "Unified API and AI Platform"
   diagram live in-browser, not just screenshots. Their moving connectors
   turned out to be the page's scroll-progress indicor (traced via DOM
   inspection, not what it first looked like) — built an original
   equivalent instead: real SVG `<path>` connectors with
   `stroke-dasharray` + a GSAP-driven `stroke-dashoffset` tween, reading
   as continuous flowing signal without a separate animated dot per line.

   Reduced motion: the whole GSAP setup is skipped, connectors render as
   static dashed lines — fully legible without any motion.
   ═══════════════════════════════════════════════════════════════════════ */

/* Positions (%) are the same 900×460 coordinate system the SVG paths
   below are drawn in, so a card's rendered center always lands exactly
   where its connector actually terminates — one shared grid. */
const HUBS = [
  {
    id: "desktop",
    icon: I.Terminal,
    title: "Kryex Desktop",
    role: "THE CLIENT",
    body: "Where developers work — an autonomous coding agent, any model, every action governed.",
    left: 150 / 900,
    top: 90 / 460,
  },
  {
    id: "cloud",
    icon: I.Shield,
    title: "Kryex Server",
    role: "THE FULCRUM",
    body: "The only component with a database. Every model call and every tool call is authorized here — nowhere else.",
    left: 450 / 900,
    top: 90 / 460,
  },
  {
    id: "admin",
    icon: I.BarChart,
    title: "Kryex Admin",
    role: "THE CONTROL PLANE",
    body: "One console where an administrator manages the whole organization — who can do what, to which system.",
    left: 750 / 900,
    top: 90 / 460,
  },
];

const LEAVES = [
  { id: "db", icon: I.Database, label: "Postgres · MySQL", left: 150 / 900, top: 340 / 460 },
  { id: "browser", icon: I.Globe, label: "Browser", left: 350 / 900, top: 340 / 460 },
  { id: "mcp", icon: I.Code, label: "MCP servers", left: 550 / 900, top: 340 / 460 },
  { id: "vcs", icon: I.Pr, label: "Git · Azure DevOps · Jira", left: 750 / 900, top: 340 / 460 },
];

export default function SystemDiagram({ compact = false }: { compact?: boolean }) {
  const reduced = useReducedMotion();
  const reveal = useReveal<HTMLDivElement>(reduced);
  const svgRef = useRef<SVGSVGElement>(null);

  useLayoutEffect(() => {
    if (reduced || !svgRef.current) return;
    const paths = svgRef.current.querySelectorAll<SVGPathElement>(".arch-flow");
    const ctx = gsap.context(() => {
      paths.forEach((p, i) => {
        gsap.to(p, {
          strokeDashoffset: -32,
          duration: 1.1 + (i % 3) * 0.15,
          repeat: -1,
          ease: "none",
        });
      });
    });
    return () => ctx.revert();
  }, [reduced]);

  return (
    <section className={`arch ${compact ? "compact" : ""}`} id={compact ? undefined : "system-architecture"}>
      <div className={compact ? "" : "wrap"}>
        <div className={`arch-inner ${reveal.shown ? "shown" : ""}`} ref={reveal.ref}>
          {!compact && (
            <>
              <span className="arch-eyebrow">System architecture</span>
              <RevealText as="h2" lines={["One system, three parts. Nothing self-hosted is optional."]} />
              <p className="arch-sub">
                Kryex Server is the fulcrum — the only component with a database, the only one
                that makes an authorization decision, the only one that writes the audit log.
                Desktop never holds the credential or the decision, by design — it only ever
                finds out what Server decided. That&apos;s what makes the boundary structural, not a setting
                the agent could be talked past.
              </p>
            </>
          )}

          <div className="arch-diagram">
            <svg ref={svgRef} viewBox="0 0 900 460" className="arch-svg" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
              {/* One shared boundary around the WHOLE diagram — the three
                  hubs AND the governed connections they reach — not just
                  the top row. The point is the entire architecture shown
                  here runs inside your walls, not only Kryex's own three
                  components. */}
              <rect className="arch-boundary" x="18" y="8" width="864" height="384" rx="20" />
              {/* Desktop → Server, Server → Admin */}
              <path className="arch-rail" d="M 210 90 L 390 90" />
              <path className="arch-flow" d="M 210 90 L 390 90" />
              <path className="arch-rail" d="M 510 90 L 690 90" />
              <path className="arch-flow" d="M 510 90 L 690 90" />
              {/* Server → four governed leaves */}
              <path className="arch-rail" d="M 450 130 L 450 200 L 150 200 L 150 300" />
              <path className="arch-flow" d="M 450 130 L 450 200 L 150 200 L 150 300" />
              <path className="arch-rail" d="M 450 130 L 450 200 L 350 200 L 350 300" />
              <path className="arch-flow" d="M 450 130 L 450 200 L 350 200 L 350 300" />
              <path className="arch-rail" d="M 450 130 L 450 200 L 550 200 L 550 300" />
              <path className="arch-flow" d="M 450 130 L 450 200 L 550 200 L 550 300" />
              <path className="arch-rail" d="M 450 130 L 450 200 L 750 200 L 750 300" />
              <path className="arch-flow" d="M 450 130 L 450 200 L 750 200 L 750 300" />
            </svg>

            {HUBS.map((h) => (
              <div
                className={`arch-hub ${h.id === "cloud" ? "fulcrum" : ""}`}
                key={h.id}
                style={{ left: `${h.left * 100}%`, top: `${h.top * 100}%` }}
              >
                <span className="arch-hub-ico">
                  <h.icon className="ico" />
                </span>
                <span className="arch-hub-role">{h.role}</span>
                <span className="arch-hub-title">{h.title}</span>
                <span className="arch-hub-body">{h.body}</span>
              </div>
            ))}

            {LEAVES.map((l) => (
              <div className="arch-leaf" key={l.id} style={{ left: `${l.left * 100}%`, top: `${l.top * 100}%` }}>
                <span className="arch-leaf-ico">
                  <l.icon className="ico" />
                </span>
                <span>{l.label}</span>
              </div>
            ))}
          </div>

          <p className="arch-footnote">
            <I.Lock className="ico ico-xs" />
            In a self-hosted deployment, all three run inside your own infrastructure. Nothing
            about the architecture requires Kryex Labs&apos; own servers to be reachable at all.
          </p>
        </div>
      </div>
    </section>
  );
}
