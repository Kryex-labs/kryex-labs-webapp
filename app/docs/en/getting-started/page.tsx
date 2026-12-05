import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import Link from "next/link";
import * as I from "@/components/Icons";
import ComponentFlow from "@/components/ComponentFlow";
import DocsPageHead from "@/components/DocsPageHead";
import DocsCaseStudy from "@/components/DocsCaseStudy";

export const metadata: Metadata = pageMeta({
  title: "Getting Started with Kryex Code — Kryex Docs",
  description:
    "Set up Kryex Code in five steps: pick a permission mode and a model, connect a database or tool, grant access, and see every action checked before it runs.",
  path: "/docs/en/getting-started",
  kicker: "Docs",
});

/* Real providers only (product doc §9) — BYOM configuration, not a
   feature toggle. Ollama/LM Studio need no key at all, run fully local. */
const PROVIDERS = [
  "Anthropic",
  "OpenAI",
  "Azure OpenAI",
  "Mistral",
  "Google Gemini",
  "Amazon Bedrock",
  "Ollama · local",
  "LM Studio · local",
];

/* §12.1 — natively supported connection families today; MSSQL/Oracle are
   reported "not yet supported" at registration, not silently accepted. */
const SUPPORTED_DBS = ["Postgres", "Supabase", "CockroachDB", "MySQL", "TiDB", "MariaDB"];
const UNSUPPORTED_DBS = ["MSSQL", "Oracle"];

export default function GettingStarted() {
  return (
    <>
      <DocsPageHead
        icon={I.Spark}
        kicker="Getting Started"
        title="Your first governed session."
        lede="Five real steps, in the order they actually happen — from picking how Kryex sits in your stack to watching a blocked call show up in the audit log."
      />

      <h2 id="what-kryex-is">What Kryex actually is</h2>
      <p>
        Kryex is a secure, self-hosted AI coding agent for the enterprise. Kryex Code actually
        executes — run commands, edit files, query
        databases, open pull requests — without your source code, your data, or your
        infrastructure credentials ever leaving your own walls. Most &ldquo;AI governance&rdquo;
        products on the market today govern the <strong>model call</strong>: the prompt going out,
        the completion coming back — real, useful work, but only half the problem. The moment an
        agent stops suggesting and starts <em>executing</em>, the real risk moves to the action
        itself: an <code>ALTER TABLE</code>, an <code>rm -rf</code>, a production deploy. Almost
        nobody governs that, self-hosted, before the action runs. Kryex does — see{" "}
        <Link href="/docs/en/how-kryex-works">How Kryex Works</Link> for the full brain/hands
        breakdown.
      </p>

      <h2 id="three-pieces">Three pieces, one system</h2>
      <p>Every deployment runs the same three components, working together.</p>
      <ComponentFlow />

      <h2 id="five-steps">The five steps</h2>
      <div className="docs-steps">
        <div className="docs-step">
          <span className="docs-step-n">1</span>
          <div className="docs-step-body">
            <h3>Install Kryex Code</h3>
            <p>
              Kryex is the coding agent — not a policy layer you bolt onto one you already run.
              There&apos;s no separate client to configure. Governed systems are reachable only
              through Kryex Server, as long as their credentials live only there: database, MCP and
              browser actions pass through Kryex&apos;s own Tool Proxy →&nbsp;PDP before they run, and
              proposed commands are checked against your command rules. See{" "}
              <Link href="/docs/en/deployment-modes">how it deploys</Link> for the exact mechanics.
            </p>
          </div>
        </div>

        <div className="docs-step">
          <span className="docs-step-n">2</span>
          <div className="docs-step-body">
            <h3>Connect a model — BYOM, no lock-in</h3>
            <p>
              Kryex doesn&apos;t sell a model; it governs whichever one you already pay for. Add a
              provider key (or nothing at all, for a fully local model) and the gateway handles
              wire-format translation transparently from there.
            </p>
            <div className="docs-step-tags">
              {PROVIDERS.map((p) => (
                <span className="docs-step-tag" key={p}>{p}</span>
              ))}
            </div>
          </div>
        </div>

        <div className="docs-step">
          <span className="docs-step-n">3</span>
          <div className="docs-step-body">
            <h3>Register a connection</h3>
            <p>
              Every external system an agent might touch — a database, a browser, a governed
              tool — is explicitly registered by an administrator, never discovered implicitly.
              Database connections are live-tested before they&apos;re ever saved, so a broken
              connection never sits in the registry surfacing as confusing failures later. If a
              registered system&apos;s tools change shape unexpectedly — a schema drift, an
              upstream definition changing — the changed tool is automatically quarantined to
              zero capability for everyone until an administrator re-approves it.
            </p>
            <div className="docs-step-tags">
              {SUPPORTED_DBS.map((d) => (
                <span className="docs-step-tag" key={d}>{d}</span>
              ))}
              {UNSUPPORTED_DBS.map((d) => (
                <span className="docs-step-tag unsupported" key={d} title="Reported as not yet supported at registration">
                  {d}
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="docs-step">
          <span className="docs-step-n">4</span>
          <div className="docs-step-body">
            <h3>Create your first grant</h3>
            <p>
              A grant is the atomic unit of policy: a principal, a resource, a capability level,
              and an optional scope. Default is deny — no grant on file means no access, full
              stop. See <Link href="/docs/en/grants-identity">Grants &amp; Identity</Link> for the
              full capability ladder and resolution rules.
            </p>
          </div>
        </div>

        <div className="docs-step">
          <span className="docs-step-n">5</span>
          <div className="docs-step-body">
            <h3>Watch it get enforced</h3>
            <p>
              Every tool call — SQL, shell, browser, infrastructure — resolves through the same
              policy engine before it runs, and writes exactly one event to the append-only,
              hash-chained audit log. The canonical example: a junior developer with read-only
              access asks the agent to fix a bad price; the agent writes the <code>UPDATE</code>,
              and it&apos;s blocked before it runs — not because the agent was told to behave, but
              because there&apos;s no grant on file that permits the write. See{" "}
              <Link href="/docs/en/tool-calling">Tool Calling &amp; Governed Actions</Link> for
              exactly how a call gets classified and intercepted, or{" "}
              <Link href="/enterprise#architecture">the live walkthrough</Link> on the Enterprise page.
            </p>
          </div>
        </div>
      </div>

      <DocsCaseStudy
        title="A broken connection shouldn't surface as a confusing failure three steps later"
        problem="In most tools, a misconfigured database connection or a stale credential doesn't fail until an agent actually tries to use it mid-task — by which point the failure looks like a bug in the agent, not what it actually is: bad registry data nobody caught."
        solution="Database connections are live-tested at the moment they're registered, before they're ever saved — and if a registered system's tools change shape unexpectedly after that (a schema drift, an upstream definition changing), the changed tool is automatically quarantined to zero capability for everyone until an administrator re-approves it."
        example="An administrator registers a Postgres connection with a typo'd password. Kryex catches it immediately at registration, not three weeks later when a developer's agent mysteriously can't query orders_db mid-task."
        impact="Registry problems get caught by the person best equipped to fix them (the administrator, at setup time) instead of surfacing as a mystery to whichever developer hits it first."
      />

      <h2 id="whats-next">Where to go next</h2>
      <div className="docs-role-grid">
        <Link className="docs-role" href="/docs/en/tool-calling">
          <h3>Tool Calling &amp; Governed Actions</h3>
          <p>How a SQL query, a shell command, or a browser action actually gets classified and intercepted.</p>
        </Link>
        <Link className="docs-role" href="/docs/en/bring-your-own-model">
          <h3>Bring Your Own Model</h3>
          <p>Every supported provider, credential handling, and how local inference works.</p>
        </Link>
        <Link className="docs-role" href="/docs/en/model-gateway">
          <h3>Model Gateway</h3>
          <p>What happens to every single model call before it reaches a provider.</p>
        </Link>
        <Link className="docs-role" href="/docs/en/context-intelligence">
          <h3>Context Intelligence</h3>
          <p>Auto-compression, editable working memory, and swapping models mid-session.</p>
        </Link>
      </div>

      <div className="docs-callout">
        <I.Alert className="ico" />
        <p>
          <strong>Enterprise identity (SSO/SAML/OIDC, SCIM sync) is roadmap, not shipped yet</strong> —
          see the status badges on the <Link href="/docs/en/grants-identity">Grants &amp; Identity</Link> guide.
          Local users and groups work today; federated identity is next.
        </p>
      </div>
    </>
  );
}
