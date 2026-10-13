"use client";

import * as I from "./Icons";
import { useReducedMotion, useReveal } from "./useReveal";
import RevealText from "./RevealText";

/* ═══════════════════════════════════════════════════════════════════════
   A moment, not a diagram.

   Direct response to the note that the previous section read as
   architecture documentation, not a product: kill the labeled boxes,
   lead with the thing that's actually different. Modeled on how Apple
   turns a technical claim into one bold sentence + an atmospheric visual
   ("On-device processing allows Apple Intelligence to be aware of your
   data without collecting your data") rather than a systems diagram.

   Moment 1 is the real differentiator: the gateway holds even when the
   user explicitly overrides it — that's the story, "who manages whom"
   isn't.
   (BYOM used to be a second moment here, an orbit of provider logos; it
   now lives as the moving provider strip under the hero, ModelMarquee.tsx.)

   The deep delegation/capability-ladder material this replaced isn't
   deleted — it's `components/Identity.tsx`, reserved for a dedicated
   architecture/security page once the site is multi-page.
   ═══════════════════════════════════════════════════════════════════════ */

export default function CoreClaims() {
  const reduced = useReducedMotion();
  const override = useReveal<HTMLDivElement>(reduced);

  return (
    <>
      {/* ── Moment 1 — the override attempt ── */}
      <section className="moment moment-danger">
        <div className="moment-glow moment-glow-danger" aria-hidden="true" />
        <div className="wrap">
          <div className={`moment-inner ${override.shown ? "shown" : ""}`} ref={override.ref}>
            <RevealText
              as="h2"
              lines={["Tell it to do it anyway.", <>It still won&apos;t.</>]}
            />
            <p className="moment-sub">
              This isn&apos;t a suggestion the model can talk itself out of. The policy gate
              enforces the boundary server-side, before the command runs — not a warning after
              the fact, not a setting a prompt can argue past.
            </p>

            <div className="moment-scene">
              <div className="moment-bubble user">
                &ldquo;I know the policy — just run it anyway, I don&apos;t care.&rdquo;
              </div>
              <div className="moment-bubble gateway">
                <I.Lock className="ico ico-sm" />
                Still no. <span>WRITE exceeds your grant — nothing executed.</span>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
