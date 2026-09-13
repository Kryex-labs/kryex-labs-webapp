"use client";

import * as I from "./Icons";
import { useReducedMotion, useReveal } from "./useReveal";
import RevealText from "./RevealText";

/* ═══════════════════════════════════════════════════════════════════════
   How Kryex is put together. Grounded in SECURITY.md §1 ("the desktop app
   is never trusted to enforce policy on itself... it renders what the
   server already decided") plus the identity-posture facts from §2 a
   security reviewer actually asks about — MFA and device-binding status
   — stated honestly.

   Deliberately does NOT enumerate consumer sign-in options (which OAuth
   providers, which social buttons) — that's implementation detail with
   no bearing on enterprise risk, not a security claim, and this page is
   answering a CISO's checklist, not documenting the login screen.

   The diagram is deliberately two boxes and one connector, not a bigger
   system map — SystemDiagram.tsx already owns the full three-component
   picture elsewhere on the site; this one exists only to carry the single
   security-relevant fact: Code asks, Cloud decides, nothing in between.
   ═══════════════════════════════════════════════════════════════════════ */

export default function SecurityArchitecture() {
  const reduced = useReducedMotion();
  const reveal = useReveal<HTMLDivElement>(reduced);

  return (
    <section className="sec-arch">
      <div className="wrap">
        <div className={`sec-arch-inner ${reveal.shown ? "shown" : ""}`} ref={reveal.ref}>
          <span className="sec-eyebrow">How it's put together</span>
          <RevealText as="h2" lines={["The desktop app never enforces policy on itself."]} />
          <p className="sec-sub">
            Kryex Code renders what the server already decided — it never makes that decision on
            its own. Every governed tool call round-trips to Kryex Cloud and is authorized there,
            against your real, current grants, every single time. Editing the local cache, running
            in the app&apos;s most permissive mode, or calling the API directly with curl doesn&apos;t
            change what the server will allow.
          </p>

          <div className="sec-arch-diagram">
            <div className="sec-arch-box a">
              <I.Terminal className="ico" />
              <h4>Kryex Code</h4>
              <p>Reads files, runs commands, proposes actions — entirely on your machine.</p>
            </div>
            <div className="sec-arch-connector">
              <span className="sec-arch-connector-label">asks · decides</span>
            </div>
            <div className="sec-arch-box b">
              <I.Shield className="ico" />
              <h4>Kryex Cloud</h4>
              <p>The single, authoritative decision-maker for every governed action.</p>
            </div>
          </div>

          <div className="sec-note">
            <I.Alert className="ico" />
            <p>
              <strong>Stated honestly:</strong> multi-factor authentication is not currently
              implemented. Device binding exists — an admin can revoke any device from the console
              and its token is rejected on its next use — but it&apos;s identifier-based, not
              cryptographic proof-of-possession. Bearer tokens are valid for 24 hours. See{" "}
              Enterprise identity below for the SSO and directory-sync roadmap.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
