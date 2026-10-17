import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import * as I from "@/components/Icons";
import CapabilityLadder from "@/components/CapabilityLadder";
import DocsPageHead from "@/components/DocsPageHead";
import DocsCaseStudy from "@/components/DocsCaseStudy";

export const metadata: Metadata = pageMeta({
  title: "Access Grants and Identity in Kryex — Kryex Docs",
  description:
    "The capability ladder, the grant formula, delegation, and the identity-federation roadmap.",
  path: "/docs/en/grants-identity",
  kicker: "Docs",
});

/* Five built-in roles, product doc §11.2 — permission bundles stored as
   structured data, not hardcoded checks. */
const ROLES = [
  { name: "Organization admin", body: "Full authority across the entire org chart — the only role with no ceiling." },
  { name: "Policy admin", body: "Configures grants and connections, without full org-structure authority." },
  { name: "Team admin", body: "Bounded admin authority, scoped to one team — usually via delegation." },
  { name: "Developer", body: "The default role — works inside whatever grants apply to them." },
  { name: "Auditor", body: "Read-only across the audit log and org structure — never a grant it can act on." },
];

export default function GrantsIdentity() {
  return (
    <>
      <DocsPageHead
        icon={I.Lock}
        kicker="Grants & Identity"
        title="Every permission is one position on one ladder."
        lede="Kryex's governance model is built to mirror how a real enterprise is actually structured — an org chart, roles as data not code, and one capability ladder every grant resolves to, in strict order."
      />

      <h2 id="capability-ladder">The capability ladder</h2>
      <p>
        Every permission in Kryex resolves to one of four levels, and there is no way to grant
        something outside this order.
      </p>
      <CapabilityLadder />

      <h2 id="grant-formula">The grant formula</h2>
      <p>
        A grant is the atomic unit of policy — five parts, and an optional{" "}
        <code>approve-first</code> modifier that turns an otherwise-allowed action into one that
        waits for a human sign-off before it executes.
      </p>
      <div className="docs-formula">
        <span className="docs-formula-term">principal</span>
        <span className="docs-formula-op">×</span>
        <span className="docs-formula-term">resource</span>
        <span className="docs-formula-op">×</span>
        <span className="docs-formula-term">capability</span>
        <span className="docs-formula-op">×</span>
        <span className="docs-formula-term">scope</span>
        <span className="docs-formula-op">×</span>
        <span className="docs-formula-term">conditions</span>
      </div>

      <h3>How ties resolve</h3>
      <ul>
        <li><strong>Default deny</strong> — no grant on file means no access, full stop.</li>
        <li><strong>Explicit deny beats everything</strong> — a grant set to <code>none</code> overrides any broader grant from a group.</li>
        <li><strong>Most specific resource wins</strong> — a grant on one exact tool beats a grant on the whole connection.</li>
        <li><strong>One active grant per user per connection</strong> — a new grant soft-revokes the prior one, so history stays queryable.</li>
      </ul>

      <h2 id="org-chart">The org chart is real, not decorative</h2>
      <p>
        Every deployment has an organization as its tenant root, and inside it a hierarchy of
        scopes — organization → department → team → project — that mirrors the company&apos;s
        real structure. The Admin panel renders it as an actual interactive org chart: pan, zoom,
        collapse any team&apos;s subtree, click anyone to see their role, their team, and exactly
        which models and systems they can touch. Groups sit alongside individuals as first-class
        grantable principals, the same mechanism identity federation will plug straight into (see{" "}
        <a href="#identity-federation">below</a>).
      </p>

      <h2 id="roles">Roles are permission bundles</h2>
      <p>Five built-in roles ship today, each a bundle of permissions stored as data, not hardcoded logic.</p>
      <div className="docs-role-grid">
        {ROLES.map((r) => (
          <div className="docs-role" key={r.name}>
            <h3>{r.name}</h3>
            <p>{r.body}</p>
          </div>
        ))}
      </div>

      <h2 id="delegation">Delegation — bounded admin authority</h2>
      <p>
        A full organization admin shouldn&apos;t be the only person who can grant access — but
        letting every manager grant unlimited access anywhere is its own risk. An administrator
        can hand a manager a bounded slice of admin authority: grant access, but only inside that
        manager&apos;s own team, and never above a defined capability ceiling. Delegations can be
        re-delegable one level further and can expire automatically. Every grant made under a
        delegation carries a reference back to it — the audit trail always shows not just what
        was granted, but under whose delegated authority.
      </p>

      <DocsCaseStudy
        title="Letting a manager grant access without handing them the keys to everything"
        problem="A single organization admin approving every access request doesn't scale past a small team — but the obvious fix, letting every team manager grant access freely, turns dozens of managers into dozens of uncontrolled paths to sensitive systems."
        solution="Delegation hands a manager a bounded slice of admin authority: they can grant access, but only inside their own team's scope, and never above a defined capability ceiling. Delegations can be re-delegable one level further and can expire automatically, and every grant made under one carries a reference back to it in the audit trail."
        example="A payments team lead is delegated authority to grant WRITE (never ADMIN) on the team's own database connections, scoped to the payments team only. They can unblock their own developers without ever being able to touch a different team's systems or escalate anyone to admin."
        impact="Access requests get resolved by the person closest to the context (the team's own manager) without that authority ever being unbounded — the audit trail shows not just what was granted, but under whose delegated authority."
      />

      <h2 id="approvals">Approvals — human-in-the-loop, not a dead end</h2>
      <p>
        When a grant carries the <code>approve-first</code> flag, an otherwise-permitted action
        doesn&apos;t execute immediately — it&apos;s held, a notification lands in the
        administrator&apos;s approvals inbox with full context (who, what system, what exact
        action), and the agent is told to wait or move on to something else. On approval, Kryex
        executes the held action right then and stores the result, so the agent&apos;s next retry
        picks up the real, already-computed result instead of re-triggering another pending
        approval. A denial is just as final — the retry is told plainly the call was denied, and
        it stops asking. The same mechanism covers access requests: a developer asking for
        standing access they don&apos;t currently have, with an optional business justification
        captured for the approver.
      </p>

      <h2 id="identity-federation">Identity federation</h2>
      <p>
        Groups already sit alongside individuals as first-class, grantable principals today —
        built from day one to become live mirrors of your real identity-provider groups the
        moment federation lands.
      </p>
      <div className="docs-role-grid">
        <div className="docs-role">
          <h3 style={{ display: "flex", alignItems: "center", gap: 8 }}>
            SSO — SAML / OIDC
            <span className="docs-badge planned">Planned</span>
          </h3>
          <p>Microsoft Entra ID, Okta, and equivalent standards-based providers.</p>
        </div>
        <div className="docs-role">
          <h3 style={{ display: "flex", alignItems: "center", gap: 8 }}>
            SCIM directory sync
            <span className="docs-badge planned">Planned</span>
          </h3>
          <p>Provisioning, de-provisioning, and group sync from your own directory.</p>
        </div>
      </div>

      <div className="docs-callout">
        <I.Alert className="ico" />
        <p>
          <strong>Stated honestly, not rounded up:</strong> SSO/SAML/OIDC and SCIM sync are
          near-term roadmap items, not shipped today. Local users and groups are fully functional
          in the meantime — the underlying data model was built from the start to receive
          federation without a redesign.
        </p>
      </div>
    </>
  );
}
