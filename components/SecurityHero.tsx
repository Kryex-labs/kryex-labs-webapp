"use client";

import Link from "next/link";
import * as I from "./Icons";
import { useReducedMotion, useReveal } from "./useReveal";
import RevealText from "./RevealText";

/* ═══════════════════════════════════════════════════════════════════════
   Security — hero + the four architectural properties. Every claim here
   is sourced from KRYEX_PRODUCT_DOCUMENTATION.md §17 "Security and
   Deployment Posture", not written from the deck or inferred — the real
   spec, not the pitch version.

   Reference points: Cursor's /security (certifications → infrastructure
   → client/agent security → internal practices → privacy → disclosure)
   and Apple's design-foundations principle of Craft — "nothing is
   random; every value is a deliberate choice you can defend." Kryex has
   no infrastructure of its own to certify yet (self-hosted — the
   customer's infra IS the infrastructure), so the shape here is
   different: four falsifiable architectural properties, not a
   certifications list that doesn't exist yet.
   ═══════════════════════════════════════════════════════════════════════ */

const PILLARS = [
  {
    id: "credentials",
    icon: I.Lock,
    title: "Credentials never reach the client",
    body: "A database password, an upstream model API key — masked to its last few characters even to an administrator, used only inside the one backend process that executes the call.",
    demo: "credential",
  },
  {
    id: "live",
    icon: I.Refresh,
    title: "Every check is live, not cached",
    body: "Suspension, quota, and grant state are re-verified on the actual request — never trusted from a claim baked into a license token issued up to 24 hours earlier.",
    demo: "live",
  },
  {
    id: "deny",
    icon: I.Shield,
    title: "Default deny, everywhere",
    body: "No configuration state in Kryex ever defaults to permissive. The absence of a grant is a denial, full stop — never an oversight to be caught later.",
    demo: "deny",
  },
  {
    id: "closed",
    icon: I.Alert,
    title: "Fail closed on ambiguity",
    body: "An unrecognized SQL statement, an unrecognized browser action, an unparseable URL — every classifier treats what it doesn't understand as the highest-risk category, never the lowest.",
    demo: "closed",
  },
];

export default function SecurityHero() {
  const reduced = useReducedMotion();
  const reveal = useReveal<HTMLDivElement>(reduced);
  const pillars = useReveal<HTMLDivElement>(reduced);

  return (
    <>
      <header className="sec-hero">
        <div className="wrap">
          <div className={`sec-hero-inner ${reveal.shown ? "shown" : ""}`} ref={reveal.ref}>
            <span className="eyebrow">
              <I.Shield className="ico" />
              Security
            </span>
            <RevealText
              as="h1"
              lines={[
                "Self-hosted and air-gap-capable",
                <span className="accent" key="accent">by construction.</span>,
              ]}
            />
            <p className="sec-hero-sub">
              Not a policy promise — an architectural one. Every component that touches your
              code, your data, or your credentials is designed to run entirely inside your own
              network, with no dependency on Kryex Labs&apos; own infrastructure ever being
              reachable at all.
            </p>
            <div className="hero-ctas">
              <Link className="btn btn-primary" href="/demo">Request a security review</Link>
              <Link className="btn btn-outline" href="/enterprise#architecture">See it enforced, live</Link>
            </div>
          </div>
        </div>
      </header>

      <section className="sec-pillars-section">
        <div className="wrap">
          <div className={`sec-pillars ${pillars.shown ? "shown" : ""}`} ref={pillars.ref}>
            {PILLARS.map((p, i) => (
              <PillarCard key={p.id} pillar={p} index={i} />
            ))}
          </div>
        </div>
      </section>
    </>
  );
}

function PillarCard({ pillar, index }: { pillar: (typeof PILLARS)[number]; index: number }) {
  const Icon = pillar.icon;
  return (
    <div className="sec-pillar" style={{ ["--i" as string]: index }}>
      <div className="sec-pillar-ico">
        <Icon className="ico" />
      </div>
      <h3>{pillar.title}</h3>
      <p>{pillar.body}</p>
      {pillar.demo === "credential" && (
        <div className="sec-pillar-demo">
          <span className="sec-pillar-demo-label">orders_db.password</span>
          <code className="kx-cmd sec-masked-key">sk_live_••••••••••••7f21</code>
        </div>
      )}
    </div>
  );
}
