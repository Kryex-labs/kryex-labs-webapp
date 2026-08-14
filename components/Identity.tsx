"use client";

import { Fragment } from "react";
import * as I from "./Icons";
import { useReducedMotion, useReveal, type RevealDir } from "./useReveal";

/* ═══════════════════════════════════════════════════════════════════════
   Identity & delegated administration — grounded in Figma "02 · Identity
   & Delegated Administration" (node 3:2), not invented: the IdP mirror,
   the 3-role delegation chain, the atomic Grant formula, the capability
   ladder, and the policy resolution rules are all lifted directly from
   that diagram's real content.

   Motion varies deliberately — up/left/right, alternated per direction —
   rather than everything rising the same way, per explicit direction.
   ═══════════════════════════════════════════════════════════════════════ */

function Reveal({
  dir = "up",
  delay = 0,
  className = "",
  children,
}: {
  dir?: RevealDir;
  delay?: number;
  className?: string;
  children: React.ReactNode;
}) {
  const reduced = useReducedMotion();
  const { ref, shown } = useReveal<HTMLDivElement>(reduced);
  return (
    <div
      ref={ref}
      className={`reveal reveal-${dir} ${shown ? "shown" : ""} ${className}`}
      style={{ transitionDelay: shown ? `${delay}ms` : "0ms" }}
    >
      {children}
    </div>
  );
}

export default function Identity() {
  return (
    <section className="idn" id="identity">
      <div className="wrap">
        <div className="idn-head">
          <span className="eyebrow">
            <I.Server className="ico" />
            Identity &amp; delegated administration
          </span>
          <h2>Your org chart stays yours. Kryex mirrors it.</h2>
          <p className="idn-sub">
            The company&apos;s IdP stays the source of truth. Admins delegate bounded slices of
            control to managers; managers grant access to their own people — never above the
            ceiling they were given.
          </p>
        </div>

        <Onboarding />
        <DelegationChain />
        <GrantFormula />
        <CapabilityLadder />
        <PolicyRules />
      </div>
    </section>
  );
}

/* ── Onboarding — the migration gate ── */
function Onboarding() {
  const stages = [
    {
      dir: "left" as RevealDir,
      badge: "SSO · OIDC / SAML",
      title: "Enterprise IdP",
      sub: "Entra ID · Okta · Google Workspace — theirs, untouched.",
      rows: ["eng-payments · 34", "eng-platform · 18", "eng-managers · 7", "security-audit · 3"],
    },
    {
      dir: "up" as RevealDir,
      badge: "THE WHOLE ORG IN 3 RULES",
      title: "Group → role mapping",
      sub: "Written once.",
      rows: [
        "eng-payments → Developer @ team/payments",
        "eng-managers → Team Admin @ their team",
        "security-audit → Auditor @ org (read-only)",
      ],
    },
    {
      dir: "right" as RevealDir,
      badge: "PILOT FALLBACK · EMAIL INVITE / CSV",
      title: "Kryex users & groups",
      sub: "Created just-in-time on first SSO login. SCIM keeps joiners, movers, and leavers in sync — deactivation is automatic, a compliance requirement.",
      rows: [],
    },
  ];
  return (
    <div className="idn-block">
      <p className="idn-block-label">Onboarding — the migration gate</p>
      <div className="idn-onboard">
        {stages.map((s, i) => (
          <Fragment key={s.title}>
            <Reveal dir={s.dir} delay={i * 90} className="idn-stage">
              <span className="idn-stage-badge">{s.badge}</span>
              <h3>{s.title}</h3>
              <p>{s.sub}</p>
              {s.rows.length > 0 && (
                <div className="idn-stage-rows">
                  {s.rows.map((r) => (
                    <span key={r}>{r}</span>
                  ))}
                </div>
              )}
            </Reveal>
            {i < stages.length - 1 && (
              <I.ArrowRight className="ico idn-onboard-arrow" aria-hidden="true" />
            )}
          </Fragment>
        ))}
      </div>
    </div>
  );
}

/* ── Delegation chain — who manages whom ── */
function DelegationChain() {
  return (
    <div className="idn-block">
      <p className="idn-block-label">Delegation — who manages whom</p>

      <div className="idn-chain">
        <Reveal dir="left" className="idn-role idn-role-admin">
          <span className="idn-role-tag">Org Admin</span>
          <h3>CTO / Director / Platform lead</h3>
          <p>Full control. Registers connections, writes policy, issues delegations.</p>
        </Reveal>

        <div className="idn-chain-link">
          <span>delegates · audited</span>
        </div>

        <Reveal dir="right" className="idn-slice">
          <div className="idn-slice-head"><I.Lock className="ico ico-sm" /> The bounded slice</div>
          <div className="idn-slice-rows">
            <div><span>grantee</span><code>eng-managers / payments</code></div>
            <div><span>scope</span><code>team/payments only</code></div>
            <div><span>ceiling</span><code>orders_db ≤ READ · azure_devops ≤ WRITE</code></div>
            <div><span>redelegable</span><code>no</code></div>
            <div><span>expires</span><code>90d</code></div>
          </div>
          <p className="idn-slice-note">
            A manager can never grant above the ceiling, outside the scope, or to themselves.
          </p>
        </Reveal>

        <div className="idn-chain-link">
          <span>grants within ceiling</span>
        </div>

        <Reveal dir="left" className="idn-role idn-role-team">
          <span className="idn-role-tag">Team Admin · delegated</span>
          <h3>Manager — team Payments</h3>
          <p>
            Grants and revokes MCP access for their own developers, within the ceiling. Every
            action lands in the audit trail with the delegation chain attached.
          </p>
        </Reveal>
      </div>

      <div className="idn-outcomes">
        <Reveal dir="left" className="idn-person" delay={0}>
          <span className="idn-person-tag">Developer</span>
          <h3>Dev A</h3>
          <span className="idn-person-cap ok">orders_db · READ</span>
          <p>Agent can SELECT. Any write is denied server-side with a reason.</p>
        </Reveal>
        <Reveal dir="up" className="idn-person" delay={80}>
          <span className="idn-person-tag">Developer</span>
          <h3>Dev B</h3>
          <span className="idn-person-cap none">orders_db · NONE</span>
          <p>Sees a discoverable stub only — the agent offers a one-click access request.</p>
        </Reveal>
        <Reveal dir="right" className="idn-person" delay={160}>
          <span className="idn-person-tag">Auditor</span>
          <h3>Compliance / Security</h3>
          <span className="idn-person-cap read">every event · read-only</span>
          <p>Reads every event, timeline, and policy change. Can modify nothing.</p>
        </Reveal>
      </div>
    </div>
  );
}

/* ── The atomic unit — a Grant, assembled term by term ── */
function GrantFormula() {
  const terms: { label: string; dir: RevealDir }[] = [
    { label: "principal", dir: "left" },
    { label: "resource", dir: "right" },
    { label: "capability", dir: "left" },
    { label: "scope", dir: "right" },
    { label: "conditions", dir: "left" },
  ];
  return (
    <div className="idn-block">
      <p className="idn-block-label">The atomic unit — a Grant</p>
      <div className="idn-formula">
        {terms.map((t, i) => (
          <Fragment key={t.label}>
            <Reveal dir={t.dir} delay={i * 80} className="idn-term">
              {t.label}
            </Reveal>
            {i < terms.length - 1 && <span className="idn-times">×</span>}
          </Fragment>
        ))}
      </div>
      <Reveal dir="up" delay={terms.length * 80} className="idn-formula-example">
        <code>
          (group: eng-payments) × (orders_db.query) × (READ) × (team/payments) × (weekdays only)
        </code>
        <p>Groups preferred over individuals — everything else in the system is just grants.</p>
      </Reveal>
    </div>
  );
}

/* ── Capability ladder ── */
function CapabilityLadder() {
  const levels = [
    { k: "NONE", d: "discoverable stub only" },
    { k: "READ", d: "read-class ops · SELECT" },
    { k: "WRITE", d: "+ INSERT / UPDATE" },
    { k: "EXECUTE / ADMIN", d: "+ DDL · DELETE · destructive" },
  ];
  return (
    <div className="idn-block">
      <p className="idn-block-label">Capability ladder</p>
      <div className="idn-ladder">
        {levels.map((l, i) => (
          <Fragment key={l.k}>
            <Reveal dir="up" delay={i * 90} className="idn-rung">
              <span className="idn-rung-k">{l.k}</span>
              <span className="idn-rung-d">{l.d}</span>
            </Reveal>
            {i < levels.length - 1 && <span className="idn-rung-arrow">→</span>}
          </Fragment>
        ))}
      </div>
      <Reveal dir="up" delay={levels.length * 90} className="idn-modifier">
        <span className="idn-modifier-tag">APPROVE-FIRST</span>
        <span>a modifier on any level — a human approves each call before it runs</span>
      </Reveal>
    </div>
  );
}

/* ── Policy resolution — deterministic and explainable ── */
function PolicyRules() {
  const rules = [
    { dir: "left" as RevealDir, t: "Explicit deny wins", d: "explicit DENY > APPROVE-FIRST > ALLOW" },
    { dir: "right" as RevealDir, t: "Most specific wins", d: "the most-specific matching scope fires" },
    { dir: "left" as RevealDir, t: "No grant, no access", d: "no matching grant = DENY, by default" },
    { dir: "right" as RevealDir, t: "Always explainable", d: "every decision returns the grant that fired" },
  ];
  return (
    <div className="idn-block">
      <p className="idn-block-label">Policy resolution — deterministic and explainable</p>
      <div className="idn-rules">
        {rules.map((r, i) => (
          <Reveal dir={r.dir} delay={i * 70} className="idn-rule" key={r.t}>
            <I.Check className="ico ico-sm" />
            <div>
              <h4>{r.t}</h4>
              <p>{r.d}</p>
            </div>
          </Reveal>
        ))}
      </div>
    </div>
  );
}
