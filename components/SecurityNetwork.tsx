"use client";

import * as I from "./Icons";
import { useReducedMotion, useReveal } from "./useReveal";
import RevealText from "./RevealText";

/* ═══════════════════════════════════════════════════════════════════════
   Transport and browser isolation — SECURITY.md §8 and §9, kept to the
   posture claims a security review actually asks about (is traffic
   encrypted, can an end user point the app somewhere else, is the
   embedded browser isolated) rather than internal transport plumbing.
   How the desktop app's own local process talks to itself is
   implementation detail, not a security control a customer evaluates —
   left out on purpose, the same edit made to the sign-in methods on
   SecurityArchitecture above. ═══════════════════════════════════════ */

const ISOLATION = [
  { icon: I.Lock, title: "Electron hardening", body: "Context isolation on, Node integration off, sandboxing on. The preload script exposes only a small, audited set of IPC calls — not a general bridge to Node or OS APIs." },
  { icon: I.Globe, title: "The browser pane is isolated", body: "Pages the agent views run inside their own separate, isolated renderer process from the main app UI — never sharing a process with your conversation or your files." },
  { icon: I.Shield, title: "Domain policy is enforced server-side", body: "Before navigating anywhere on your behalf, the app asks the server whether that domain is currently allowed — so a modified client can't simply skip the check." },
];

export default function SecurityNetwork() {
  const reduced = useReducedMotion();
  const reveal = useReveal<HTMLDivElement>(reduced);

  return (
    <section className="sec-net" id="network">
      <div className="wrap">
        <div className={`sec-net-inner ${reveal.shown ? "shown" : ""}`} ref={reveal.ref}>
          <span className="sec-eyebrow">Network &amp; transport</span>
          <RevealText as="h2" lines={["Every connection to Kryex Server is encrypted, and can't be silently redirected."]} />
          <p className="sec-sub">
            All communication with Kryex Server goes over HTTPS. The Gateway URL a desktop app is
            configured to use explicitly refuses a plaintext <code>http://</code> target for any
            non-loopback host, and an organization can centrally lock that URL via policy so an end
            user can&apos;t silently point their own app at a different server.
          </p>

          <div className="sec-cards">
            {ISOLATION.map((c, i) => (
              <div className="sec-card" style={{ ["--i" as string]: i }} key={c.title}>
                <div className="sec-card-top">
                  <c.icon className="ico ico-sm" style={{ color: "var(--accent)" }} />
                  <h4>{c.title}</h4>
                </div>
                <p>{c.body}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
