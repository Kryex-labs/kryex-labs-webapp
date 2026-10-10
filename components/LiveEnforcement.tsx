"use client";

import * as I from "./Icons";
import { useReducedMotion, useReveal } from "./useReveal";
import RevealText from "./RevealText";

/* ═══════════════════════════════════════════════════════════════════════
   Live enforcement — grounded in product doc §17 and engineering doc
   §2.2: "the license JWT signature proves the license was valid at
   issuance — it says nothing about whether the account has been
   suspended since. Every quota check re-reads status live, on every
   request, specifically so an admin's suspension takes effect on the
   very next call, not up to 24 hours later when the license would
   naturally expire."

   The claim is a NUMBER (24 hours vs one request), so the proof is a
   width comparison, not a metaphor — two bars, same suspend point, wildly
   different exposure windows. Deliberately built as a sequential CSS
   width transition (fill to the marker, THEN grow the exposure segment)
   rather than an animated dot that has to change color mid-flight —
   simpler, more honest as data, and trivial to make reduced-motion safe
   (skip straight to final widths). ═══════════════════════════════════ */

export default function LiveEnforcement() {
  const reduced = useReducedMotion();
  const reveal = useReveal<HTMLDivElement>(reduced);

  return (
    <section className="sec-live" id="live">
      <div className="wrap">
        <div className={`sec-live-inner ${reveal.shown ? "shown" : ""}`} ref={reveal.ref}>
          <span className="sec-eyebrow">Live, not cached</span>
          <RevealText as="h2" lines={["A suspended account is blocked on the next call. Not eventually — now."]} />
          <p className="sec-sub">
            A license proves it was valid when issued. It says nothing about whether the
            account has been suspended since. So Kryex never trusts the license alone —
            suspension, quota, and grant state are re-verified on the actual request, every
            time. This live check is how the hosted individual tier works today; in an
            air-gapped deployment there is no outside call to make, so the license is instead
            signed and validated entirely by your own Kryex Server — see below.
          </p>

          <div className="sec-live-board">
            <LiveRow
              tag="Cached-token approach"
              tagClass="bad"
              detail="Trusts the license claim until it naturally expires."
              exposurePct={62}
              exposureClass="bad"
              endLabel="up to 24 hours"
            />
            <LiveRow
              tag="Kryex — live check"
              tagClass="good"
              detail="Re-reads account status from Kryex Server on this exact request."
              exposurePct={2}
              exposureClass="good"
              endLabel="one request"
            />
          </div>

          <p className="sec-arch-note" style={{ marginTop: 24 }}>
            In air-gapped deployments the license is signed and validated by your own Kryex
            Server, with no call out to Kryex Labs required. Tampering is detected and alerts
            your org admins.
          </p>
        </div>
      </div>
    </section>
  );
}

function LiveRow({
  tag,
  tagClass,
  detail,
  exposurePct,
  exposureClass,
  endLabel,
}: {
  tag: string;
  tagClass: "bad" | "good";
  detail: string;
  exposurePct: number;
  exposureClass: "bad" | "good";
  endLabel: string;
}) {
  return (
    <div className="sec-live-row">
      <div className="sec-live-label">
        <span className={`sec-live-tag ${tagClass}`}>{tag}</span>
        <span className="sec-live-detail">{detail}</span>
      </div>
      <div className="sec-live-track">
        <span className="sec-live-fill-normal" />
        <span
          className="sec-live-marker"
          style={{ left: "35%" }}
          title="Admin suspends the account here"
        >
          <I.Alert className="ico ico-xs" />
        </span>
        <span
          className={`sec-live-exposure ${exposureClass}`}
          style={{ ["--exposure" as string]: `${exposurePct}%` }}
        />
      </div>
      <span className={`sec-live-end ${exposureClass}`}>
        Window of continued access: <strong>{endLabel}</strong>
      </span>
    </div>
  );
}
