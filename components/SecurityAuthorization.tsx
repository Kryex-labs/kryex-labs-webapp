"use client";

import * as I from "./Icons";
import { useReducedMotion, useReveal } from "./useReveal";
import RevealText from "./RevealText";

/* ═══════════════════════════════════════════════════════════════════════
   The governed-access model, SECURITY.md §3 and §7. The capability ladder
   is the same shape CapabilityLadder.tsx already uses on the docs site,
   restyled for this page rather than imported directly — the docs
   component is styled against docs.css tokens (.docs-ladder-*), which
   isn't loaded on /security, and duplicating four lines of markup here
   is cheaper and safer than pulling a second stylesheet onto this route.

   The permission-mode matrix is the one genuinely new mechanic on this
   page: cells reveal row-by-row, column-by-column (--row/--col drive the
   transition-delay), so the animation itself reads as "the table filling
   in," distinct from the bar-fill on LiveEnforcement and the chain-link
   stagger on AuditChain elsewhere on this same page. ═══════════════════ */

const LADDER = ["None", "Read", "Write", "Admin"];

const MATRIX: { mode: string; file: string; shell: string; db: string }[] = [
  { mode: "manual / plan", file: "Ask every time", shell: "Ask every time", db: "Server grant decides" },
  { mode: "accept_edits", file: "Auto-approved", shell: "Ask every time", db: "Server grant decides" },
  { mode: "auto", file: "Auto-approved", shell: "Ask if destructive", db: "Server grant decides" },
  { mode: "bypass", file: "Auto-approved", shell: "Runs, within admin rules", db: "Server grant decides" },
];

function cellClass(v: string) {
  if (v === "Auto-approved") return "auto";
  if (v === "Ask if destructive") return "warn";
  return "";
}

export default function SecurityAuthorization() {
  const reduced = useReducedMotion();
  const reveal = useReveal<HTMLDivElement>(reduced);

  return (
    <section className="sec-authz" id="authorization">
      <div className="wrap">
        <div className={`sec-authz-inner ${reveal.shown ? "shown" : ""}`} ref={reveal.ref}>
          <span className="sec-eyebrow">Authorization</span>
          <RevealText as="h2" lines={["No grant on file means no access. Full stop."]} />
          <p className="sec-sub">
            Every connection an agent can touch — a database, a browser session, web research —
            is governed by an explicit grant, never implicit trust. Every permission resolves to
            one position on one ladder, in strict order, and destructive SQL — DELETE, DROP,
            ALTER, TRUNCATE — is classified as admin, not write, on purpose.
          </p>

          <div className="sec-ladder">
            {LADDER.map((label, i) => (
              <span key={label} style={{ display: "contents" }}>
                <span className={`sec-ladder-step ${label === "Admin" ? "admin" : ""}`} style={{ ["--i" as string]: i }}>
                  <span className="sec-ladder-dot">{label === "Admin" ? <I.Shield className="ico ico-xs" /> : i}</span>
                  <span className="sec-ladder-label">{label}</span>
                </span>
                {i < LADDER.length - 1 && <I.ArrowRight className="sec-ladder-arrow" />}
              </span>
            ))}
          </div>

          <p className="sec-arch-note" style={{ marginTop: 32 }}>
            Separately, the desktop app has its own local <strong>permission mode</strong> —
            purely a UX convenience for how much confirmation you want before the agent acts.
            It never affects what the server-side grant allows: the governed-access column below is
            decided by the server grant in every mode and never auto-approved by a local mode,
            because that check cannot be turned off locally.
            An admin can also lock which mode a user is allowed to run in, and block specific
            destructive shell commands outright regardless of mode — including in{" "}
            <code>bypass</code>, where auto-approval below is subject to that admin policy, not a
            way around it.
          </p>

          <div className="sec-matrix-wrap">
            <div className="sec-matrix">
              <div className="sec-matrix-head">Mode</div>
              <div className="sec-matrix-head">File edits</div>
              <div className="sec-matrix-head">Shell commands</div>
              <div className="sec-matrix-head">Governed DB calls</div>
              {MATRIX.map((row, r) => (
                <div className="sec-matrix-row" key={row.mode} style={{ display: "contents" }}>
                  <div className="sec-matrix-mode">{row.mode}</div>
                  <div className={`sec-matrix-cell ${cellClass(row.file)}`} style={{ ["--row" as string]: r, ["--col" as string]: 1 }}>{row.file}</div>
                  <div className={`sec-matrix-cell ${cellClass(row.shell)}`} style={{ ["--row" as string]: r, ["--col" as string]: 2 }}>{row.shell}</div>
                  <div className={`sec-matrix-cell ${cellClass(row.db)}`} style={{ ["--row" as string]: r, ["--col" as string]: 3 }}>{row.db}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="sec-note">
            <I.Lock className="ico" style={{ color: "var(--ok, var(--accent))" }} />
            <p>
              Shell and destructive-command policy is set by your admin, pushed from the server,
              signed, and stored at the OS level — default-deny unless explicitly allowed. It
              applies to Kryex Code&apos;s own terminal, not the user&apos;s machine as a whole: it
              governs what the agent can run inside the app, not what the user can run themselves
              outside it. For every model call through Kryex Server, each command the model proposes
              is also checked there against the same rules, so a blocked command never reaches the
              device, even if the app is modified.
            </p>
          </div>

          <div className="sec-note">
            <I.Check className="ico" style={{ color: "var(--ok, var(--accent))" }} />
            <p>
              Grant changes reach a live session on its very next tool call — there&apos;s no
              persistent connection, so the desktop app polls a manifest on a short cache window,
              but every actual call is re-authorized server-side at call time regardless of what
              that cache currently believes. A stale cache can only delay how quickly a revoked
              capability disappears from the UI, never grant access the server wouldn&apos;t
              currently allow. New or changed tools on an existing connection start at zero access
              until an admin explicitly re-approves them.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
