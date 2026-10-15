import type { Metadata } from "next";
import Link from "next/link";
import "../mcp-docs.css";
import "../product.css";
import Nav from "@/components/Nav";
import Footer from "@/components/Footer";
import AskAssistant from "@/components/AskAssistant";
import { CommandTester } from "@/components/product/ProductFigures";
import AdminConsole from "@/components/product/AdminConsole";
import { McpTierCanvas } from "@/components/mcp/McpFigures";
import * as I from "@/components/Icons";
import * as TI from "@/components/ToolIcons";

export const metadata: Metadata = {
  title: "Kryex Admin — the control plane for coding agents",
  description:
    "Kryex Admin is the console for Kryex: approvals inbox, people and roles, governed database and MCP connections, Kryex Code shell policy, model gateway and quotas, security findings and a hash-chained audit log.",
  alternates: { canonical: "https://www.kryexlabs.com/kryex-admin" },
  openGraph: { type: "website", url: "https://www.kryexlabs.com/kryex-admin" },
};

/* ═══════════════════════════════════════════════════════════════════════
   Kryex Admin — the console. Every page and label named here exists in
   the kryex-admin source (app/shell.jsx and its pages). Deliberately NOT
   claimed: SQL Server / Oracle connections and "Sign in when needed"
   (both marked coming soon in the console), billing, account deletion,
   audit history beyond what the page loads, or security findings as
   threat detection (the console itself frames them as things to check).
   ═══════════════════════════════════════════════════════════════════════ */

type Mark = (p: { className?: string }) => React.ReactElement;
const CONNECTIONS: { name: string; Mark?: Mark; soon?: boolean }[] = [
  { name: "PostgreSQL", Mark: TI.PostgreSQL },
  { name: "Supabase", Mark: TI.Supabase },
  { name: "MySQL", Mark: TI.MySQL },
  { name: "MongoDB", Mark: TI.MongoDB },
  { name: "TiDB" },
  { name: "MariaDB" },
  { name: "CockroachDB", Mark: TI.CockroachDB },
  { name: "Databricks", Mark: TI.Databricks },
  { name: "Datadog", Mark: TI.Datadog },
  { name: "Web Access · agent browser" },
  { name: "Web Research · SearXNG" },
  { name: "SQL Server", soon: true },
  { name: "Oracle", soon: true },
];

export default function KryexAdminPage() {
  return (
    <>
      <Nav />
      <main id="page-content">
        <header className="pd-hero">
          <div className="wrap">
            <div className="pd-hero-head">
              <span className="pd-kicker"><I.Shield className="ico" />Kryex Admin · console</span>
              <h1>
                The control plane for coding agents.{" "}
                <span className="pd-muted">Who can do what, on which system, with which model.</span>
              </h1>
              <p className="pd-lede">
                Kryex Admin is where your organization governs every coding agent. Approve requests,
                grant exactly the access each person needs, set what the agent may do on every device,
                choose the models, and keep a complete record of what happened.
              </p>
              <div className="pd-ctas">
                <Link className="btn btn-primary" href="/demo">Book a demo</Link>
                <Link className="btn btn-outline" href="/docs/en/connect-mcp">
                  Read the admin guide <I.ArrowRight className="ico" />
                </Link>
              </div>
            </div>
            <div className="pd-stage">
              <AdminConsole />
            </div>
          </div>
        </header>

        <section className="pd-sec" id="inbox">
          <div className="wrap pd-split">
            <div className="pd-head">
              <span className="pd-eyebrow">Inbox</span>
              <h2 className="pd-h2">Every decision that needs a human, <span className="pd-muted">in one place.</span></h2>
              <p className="pd-sub">
                Access requests, held tool calls, model requests and security notes land in one
                inbox, sorted into &ldquo;Needs your decision&rdquo;, &ldquo;Needs attention&rdquo; and
                &ldquo;For your information&rdquo;.
              </p>
            </div>
            <ul className="pd-bul" style={{ marginTop: 6 }}>
              <li><strong>Approve or Deny</strong> an access request, with the person&apos;s reason in front of you.</li>
              <li><strong>Approve and run once</strong> a held call — Kryex runs exactly the call that was held, nothing more.</li>
              <li><strong>Grant READ, WRITE or ADMIN</strong>, or grant a model, straight from the request.</li>
              <li>Find any request in seconds, by person, team, group, role, source, type or date.</li>
            </ul>
          </div>
        </section>

        <section className="pd-sec" id="people">
          <div className="wrap">
            <div className="pd-head">
              <span className="pd-eyebrow">People &amp; access</span>
              <h2 className="pd-h2">Least privilege, <span className="pd-muted">for every person and every team.</span></h2>
            </div>
            <div className="pd-grid">
              <div className="pd-cell">
                <I.Building className="ico pd-cell-ico" />
                <span className="pd-cell-t">Organization</span>
                <span className="pd-cell-d">Your organization as a directory or a live org chart. Invite engineers, form teams, and open anyone to review their access, Kryex Code policy, devices and activity.</span>
              </div>
              <div className="pd-cell">
                <I.Lock className="ico pd-cell-ico" />
                <span className="pd-cell-t">Roles</span>
                <span className="pd-cell-d">Five built-in roles — Developer, Team admin, Policy admin, Auditor and Org admin. Each sees and changes only what its role permits.</span>
              </div>
              <div className="pd-cell">
                <I.Layers className="ico pd-cell-ico" />
                <span className="pd-cell-t">Groups</span>
                <span className="pd-cell-d">Grant tools to an entire group in one step. When membership changes, access follows automatically.</span>
              </div>
            </div>
          </div>
        </section>

        <section className="pd-sec" id="connections">
          <div className="wrap pd-split">
            <div className="pd-head">
              <span className="pd-eyebrow">Connections</span>
              <h2 className="pd-h2">Register a system once. <span className="pd-muted">Decide exactly what the agent may do there.</span></h2>
              <p className="pd-sub">
                Every database, data platform and web tool the agent can reach is registered here.
                Give people READ, WRITE or ADMIN, set rules per table and per operation — Allow, Ask
                or Block — and hold every call for approval when you want a human in the loop.
              </p>
              <ul className="pd-bul">
                <li><strong>Test connection</strong> and <strong>Try a statement</strong> before anyone uses it.</li>
                <li>The browser gets its own levels — Observe, Interact, Full control — plus a domain policy.</li>
              </ul>
            </div>
            <div className="pd-chips" style={{ marginTop: 6 }}>
              {CONNECTIONS.map(({ name, Mark, soon }) => (
                <span className={`pd-chip ${soon ? "soon" : ""}`} key={name}>
                  {Mark && <Mark />}
                  {name}
                  {soon && <em>Coming soon</em>}
                </span>
              ))}
            </div>
          </div>
        </section>

        <section className="pd-sec" id="mcp">
          <div className="wrap">
            <div className="pd-head">
              <span className="pd-eyebrow">MCP servers &amp; connectors</span>
              <h2 className="pd-h2">Every tool approved by a person, <span className="pd-muted">before anyone can use it.</span></h2>
              <p className="pd-sub">
                Register an MCP server in three steps and Kryex discovers its tools, suggests a tier
                for each, and keeps them quarantined until you approve. For personal connectors like
                GitHub or Jira, turn one on or off for the whole organization, block single tools,
                and manage each person who signed in.
              </p>
            </div>
            <McpTierCanvas />
            <Link className="pd-link" href="/docs/en/connect-mcp">
              Set up MCP servers and connectors <I.ArrowRight className="ico" />
            </Link>
          </div>
        </section>

        <section className="pd-sec" id="code-policy">
          <div className="wrap pd-split">
            <div className="pd-head">
              <span className="pd-eyebrow">Kryex Code policy</span>
              <h2 className="pd-h2">One policy for every agent, <span className="pd-muted">enforced on every machine.</span></h2>
              <p className="pd-sub">
                Choose how far the agent may go on its own, and the furthest permission mode anyone
                can pick. Turn shell commands off entirely, or set Allow, Ask or Block for each
                command category. Changes reach running apps in seconds.
              </p>
              <ul className="pd-bul">
                <li><strong>Test a command</strong> to see exactly what would decide it.</li>
                <li><strong>Lock it on devices, even offline</strong> — the policy is written to each machine.</li>
                <li>See every device that&apos;s live, and revoke one in a click.</li>
              </ul>
            </div>
            <CommandTester />
          </div>
        </section>

        <section className="pd-sec" id="models">
          <div className="wrap">
            <div className="pd-head">
              <span className="pd-eyebrow">Model gateway</span>
              <h2 className="pd-h2">Every model, <span className="pd-muted">governed like any other system.</span></h2>
            </div>
            <div className="pd-grid">
              <div className="pd-cell">
                <I.Cpu className="ico pd-cell-ico" />
                <span className="pd-cell-t">LLM config</span>
                <span className="pd-cell-d">Connect a provider, verify it, and release each model to everyone or to named people, with a usage limit per user.</span>
              </div>
              <div className="pd-cell">
                <I.Clock className="ico pd-cell-ico" />
                <span className="pd-cell-t">Access &amp; quotas</span>
                <span className="pd-cell-d">Model grants and token budgets per person — daily from midnight UTC, or rolling from first use — with requests sent for review.</span>
              </div>
              <div className="pd-cell">
                <I.BarChart className="ico pd-cell-ico" />
                <span className="pd-cell-t">Usage</span>
                <span className="pd-cell-d">Tokens, requests, latency and error rate per model across 7, 14 or 30 days, measured against the prior period.</span>
              </div>
            </div>
          </div>
        </section>

        <section className="pd-sec" id="evidence">
          <div className="wrap">
            <div className="pd-head">
              <span className="pd-eyebrow">Security &amp; audit</span>
              <h2 className="pd-h2">Signals that need a human. <span className="pd-muted">Evidence for everything else.</span></h2>
            </div>
            <div className="pd-grid two">
              <div className="pd-cell">
                <I.Alert className="ico pd-cell-ico" />
                <span className="pd-cell-t">Security</span>
                <span className="pd-cell-d">Findings worth a human&apos;s eye — several devices at once, a device changing networks, a revoked device trying again, a spike in denials, license tampering — sorted into &ldquo;Worth checking now&rdquo; and &ldquo;Worth a look&rdquo;. Resolve, dismiss or reopen each one.</span>
              </div>
              <div className="pd-cell">
                <I.List className="ico pd-cell-ico" />
                <span className="pd-cell-t">Audit log</span>
                <span className="pd-cell-d">Hash-chained and immutable. Follow it live, filter by kind, actor, outcome, team, user or date, and export to CSV.</span>
              </div>
            </div>
          </div>
        </section>

        <section className="pd-sec" id="platform">
          <div className="wrap pd-split">
            <div className="pd-head">
              <span className="pd-eyebrow">Self-hosted</span>
              <h2 className="pd-h2">Your infrastructure. <span className="pd-muted">Your administrators. Your rules.</span></h2>
              <p className="pd-sub">
                On Kryex Cloud, Kryex Labs operates the platform. Self-hosted or air-gapped, your
                own administrators run all of it.
              </p>
            </div>
            <ul className="pd-bul" style={{ marginTop: 6 }}>
              <li><strong>Sign-ups.</strong> Who joined and how far they got, with account actions from Suspend to Delete permanently, and a block list.</li>
              <li><strong>Model health.</strong> Failure rate, prompt-cache hit rate, and open problems like a rejected key or a retired model.</li>
              <li><strong>OAuth Apps and the connector catalog.</strong> Register provider apps and publish the connectors your people can use.</li>
            </ul>
          </div>
        </section>

        <section className="pd-close">
          <div className="wrap">
            <h2 className="pd-h2">See Kryex Admin running on your own stack.</h2>
            <div className="pd-ctas">
              <Link className="btn btn-primary" href="/demo">Book a demo</Link>
              <Link className="btn btn-outline" href="/kryex-code">
                Meet Kryex Code <I.ArrowRight className="ico" />
              </Link>
            </div>
          </div>
        </section>
      </main>
      <Footer />
      <AskAssistant pageLabel="Kryex Admin" />
    </>
  );
}
