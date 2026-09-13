"use client";

import * as I from "./Icons";
import { useReducedMotion, useReveal } from "./useReveal";
import RevealText from "./RevealText";

/* ═══════════════════════════════════════════════════════════════════════
   Filesystem sandboxing, SECURITY.md §6. The one genuinely new mechanic
   here: the boundary itself draws in via stroke-dashoffset on an inline
   SVG rect, then a blocked escape attempt fades in at its edge — the
   containment reads as something that gets DRAWN and then HOLDS, rather
   than another fade-up card. Different from every other reveal on this
   page (bar-fill, chain-link stagger, chip stagger, matrix fill).

   The real incident (an agent searching the entire local drive in bypass
   mode, no prompt) is the actual reason this check now runs even in
   bypass mode — stated directly rather than smoothed into generic
   "we take security seriously" language. ═══════════════════════════════ */

export default function SecuritySandbox() {
  const reduced = useReducedMotion();
  const reveal = useReveal<HTMLDivElement>(reduced);

  return (
    <section className="sec-sandbox">
      <div className="wrap">
        <div className={`sec-sandbox-inner ${reveal.shown ? "shown" : ""}`} ref={reveal.ref}>
          <span className="sec-eyebrow">Filesystem sandboxing</span>
          <RevealText as="h2" lines={["The boundary holds even in the app's most permissive mode."]} />
          <p className="sec-sub">
            When a conversation isn&apos;t pointed at a repository you opened, its file operations
            are confined to a private, per-conversation sandbox — not a shared scratch space other
            conversations can see into. A separate check gates any attempt to touch a path outside
            the intended root, and it runs regardless of permission mode.
          </p>

          <div className="sec-sandbox-visual">
            <svg viewBox="0 0 300 170" width="100%" role="img" aria-label="A dashed boundary contains agent activity; an escape attempt is blocked at the edge">
              <rect x="16" y="14" width="230" height="142" rx="14" className="sec-sandbox-rect" />
              <circle cx="90" cy="85" r="4" className="sec-sandbox-dot" />
              <circle cx="130" cy="60" r="4" className="sec-sandbox-dot" />
              <circle cx="150" cy="110" r="4" className="sec-sandbox-dot" />
              <line x1="246" y1="85" x2="284" y2="85" className="sec-sandbox-escape" />
              {/* Positioning lives on this outer <g>'s SVG transform attribute;
                  the inner <g> only ever gets a CSS transform (for the reveal
                  scale). Those two must stay on separate elements — a CSS
                  `transform` on an SVG node overrides its own `transform`
                  attribute rather than composing with it, which silently
                  snapped this whole mark back to the canvas origin the first
                  time both lived on one <g>. */}
              <g transform="translate(284 85)">
                <g className="sec-sandbox-block">
                  <circle r="13" fill="var(--danger-soft, var(--surface-2))" />
                  <line x1="-5" y1="-5" x2="5" y2="5" stroke="var(--danger)" strokeWidth="2" strokeLinecap="round" />
                  <line x1="5" y1="-5" x2="-5" y2="5" stroke="var(--danger)" strokeWidth="2" strokeLinecap="round" />
                </g>
              </g>
            </svg>
            <span className="sec-sandbox-caption">Blocked at the boundary — even with Bypass mode on</span>
          </div>

          <p className="sec-arch-note">
            This wasn&apos;t theoretical: this check used to be disabled specifically in the
            app&apos;s most permissive mode, and a real incident showed why that was wrong — an
            agent searched the entire local drive with no approval prompt ever firing. That gap is
            closed; a dedicated, off-by-default toggle is now the only way to disable this check at
            all.
          </p>

          <div className="sec-note">
            <I.Alert className="ico" />
            <p>
              <strong>Stated honestly:</strong> for shell commands specifically, path-containment
              checking today is text-pattern scanning of the command string — it doesn&apos;t yet
              catch relative-path traversal, environment-variable expansion, symlink indirection,
              or a deliberately obfuscated command. True OS-level process containment, independent
              of what the command text says, is a known, tracked gap — being built deliberately
              rather than rushed, since a fast version would break legitimate broad-access commands
              like package installs.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
