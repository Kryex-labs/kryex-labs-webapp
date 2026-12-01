"use client";

import Link from "next/link";
import * as I from "./Icons";
import * as B from "./BrandIcons";
import { useReducedMotion, useReveal } from "./useReveal";
import RevealText from "./RevealText";

/* ═══════════════════════════════════════════════════════════════════════
   Identity federation + compliance roadmap — product doc §16 and §21.
   Both are explicitly ROADMAP in the source doc, not shipped: §16 opens
   "Kryex's near-term enterprise roadmap centers on identity federation,"
   and §21's ordered roadmap lists SSO/SAML/OIDC (#2), SCIM sync (#3),
   and SOC 2 Type I / ISO 27001 (#6) as future work, not current state.

   Hard rule carried over from the deck's own SHIPPED/BUILD/SEED badges:
   status must be stated honestly. Nothing here is labeled "shipped" —
   everything is "planned" or "in progress," matching the source
   document exactly. Overclaiming compliance posture on a SECURITY page
   specifically would be the single worst place on the whole site to get
   this wrong. ═══════════════════════════════════════════════════════ */

const IDENTITY = [
  { label: "Microsoft Entra ID", Logo: B.Azure, note: "SAML / OIDC" },
  { label: "Okta", Logo: B.Okta, note: "SAML / OIDC" },
];

const COMPLIANCE: { label: string; status: "planned" }[] = [
  { label: "SOC 2 Type I", status: "planned" },
  { label: "ISO 27001", status: "planned" },
  { label: "HIPAA path", status: "planned" },
  { label: "FedRAMP path", status: "planned" },
];

export default function SecurityIdentity() {
  const reduced = useReducedMotion();
  const reveal = useReveal<HTMLDivElement>(reduced);

  return (
    <section className="sec-identity" id="identity">
      <div className="wrap">
        <div className={`sec-identity-inner ${reveal.shown ? "shown" : ""}`} ref={reveal.ref}>
          <span className="sec-eyebrow">Enterprise identity</span>
          <RevealText as="h2" lines={["Federated identity, not a second directory to manage."]} />
          <p className="sec-sub">
            Once live, authentication for Kryex Code and Kryex Admin flows entirely through
            your own identity provider — Kryex never becomes a separately-managed identity
            source inside your organization. The grants engine already treats groups as
            first-class principals today, built from day one to become live mirrors of your
            real directory groups.
          </p>

          <div className="sec-idp-row">
            {IDENTITY.map((p) => (
              <div className="sec-idp-card" key={p.label}>
                <span className="sec-idp-logo">
                  <p.Logo className="sec-idp-logo-svg" />
                </span>
                <div>
                  <span className="sec-idp-name">{p.label}</span>
                  <span className="sec-idp-note">{p.note}</span>
                </div>
                <span className="sec-status planned">Planned</span>
              </div>
            ))}
            <div className="sec-idp-card scim">
              <span className="sec-idp-logo">
                <I.Refresh className="ico" />
              </span>
              <div>
                <span className="sec-idp-name">SCIM directory sync</span>
                <span className="sec-idp-note">Provisioning · de-provisioning · group sync</span>
              </div>
              <span className="sec-status planned">Planned</span>
            </div>
          </div>

          <div className="sec-compliance">
            <span className="sec-compliance-label">Compliance path</span>
            <div className="sec-compliance-track">
              {COMPLIANCE.map((c, i) => (
                <div className="sec-compliance-step" key={c.label} style={{ ["--i" as string]: i }}>
                  <span className={`sec-status ${c.status}`}>Planned</span>
                  <span className="sec-compliance-name">{c.label}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="sec-closing">
            <h3>Have a security questionnaire?</h3>
            <p>Send it over — we&apos;ll fill it out against the architecture, not a template.</p>
            <Link className="btn btn-primary" href="/demo">Request a security review</Link>{" "}
            <Link className="btn btn-outline" href="/security/review">See the answers</Link>
          </div>
        </div>
      </div>
    </section>
  );
}
