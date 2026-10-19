"use client";

import { useReducedMotion, useReveal } from "./useReveal";
import RevealText from "./RevealText";

/* ═══════════════════════════════════════════════════════════════════════
   Pricing hero — same eyebrow/h1/sub scaffold as the Security page's own
   hero (security.css's .sec-hero), just in this page's own stylesheet:
   a new route gets its own file, per the site's existing per-route CSS
   convention (security.css, about.css, docs.css). ═══════════════════ */

export default function PricingHero() {
  const reduced = useReducedMotion();
  const reveal = useReveal<HTMLDivElement>(reduced);

  return (
    <header className="pricing-hero">
      <div className="wrap">
        <div className={`pricing-hero-inner ${reveal.shown ? "shown" : ""}`} ref={reveal.ref}>
          <span className="pricing-eyebrow">Pricing</span>
          <RevealText as="h1" lines={["Simple pricing for real builders."]} />
          <p className="pricing-hero-sub">Start free. Go further with enterprise.</p>
          <p className="pricing-hero-note">Claude Opus 5.5, Sonnet 5.5 and Haiku 5.5 included free. Or bring your own — no markup.</p>
        </div>
      </div>
    </header>
  );
}
