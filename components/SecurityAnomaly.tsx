"use client";

import * as I from "./Icons";
import { useReducedMotion, useReveal } from "./useReveal";
import RevealText from "./RevealText";

/* ═══════════════════════════════════════════════════════════════════════
   Anomaly detection, SECURITY.md §10. Framed the way the doc itself
   insists on: "a signal for a human to review, not an automatic
   lockout" — so severity dots are informational, not alarm-red across
   the board, and the one genuinely unambiguous signal (a revoked device
   trying to re-authenticate) is the only one marked high. ═══════════════ */

const SIGNALS = [
  { title: "Multiple devices, one account", body: "Several devices active on the same account within a short window.", sev: "mid" },
  { title: "IP changing too fast", body: "The same device's IP address shifting in a way that isn't physically plausible.", sev: "mid" },
  { title: "A burst of new devices", body: "Several brand-new devices appearing for one account within a single day.", sev: "mid" },
  { title: "A revoked device, trying anyway", body: "A device that was explicitly revoked attempting to re-authenticate — the one zero-ambiguity signal, always flagged at the highest severity.", sev: "high" },
  { title: "A burst of policy denials", body: "An unusually high rate of blocked calls in a short window.", sev: "mid" },
];

export default function SecurityAnomaly() {
  const reduced = useReducedMotion();
  const reveal = useReveal<HTMLDivElement>(reduced);

  return (
    <section className="sec-anomaly">
      <div className="wrap">
        <div className={`sec-anomaly-inner ${reveal.shown ? "shown" : ""}`} ref={reveal.ref}>
          <span className="sec-eyebrow">Anomaly detection</span>
          <RevealText as="h2" lines={["A signal for a human to review — never an automatic lockout."]} />
          <p className="sec-sub">
            A set of heuristic checks run over the audit log and device table, evaluated when an
            org admin opens the Security page. A false positive here should read as &ldquo;worth a
            look,&rdquo; not &ldquo;your access was just cut off&rdquo; — and if one heuristic
            fails to evaluate, it reports its own error rather than silently suppressing the rest.
          </p>

          <div className="sec-cards" style={{ gridTemplateColumns: "repeat(3, 1fr)" }}>
            {SIGNALS.map((s, i) => (
              <div className="sec-card" style={{ ["--i" as string]: i }} key={s.title}>
                <div className="sec-card-top">
                  <span className={`sec-card-severity ${s.sev}`} />
                  <h4>{s.title}</h4>
                </div>
                <p>{s.body}</p>
              </div>
            ))}
          </div>

          <div className="sec-note">
            <I.Alert className="ico" />
            <p>
              <strong>Not yet built:</strong> geographic-velocity (&ldquo;impossible travel&rdquo;)
              detection, analysis of prompt or message content for abuse signals, and correlation
              of anomalies across different organizations. This runs on demand today, not as a
              continuous background job.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
