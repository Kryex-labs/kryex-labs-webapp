import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import Link from "next/link";
import * as I from "@/components/Icons";
import SystemDiagram from "@/components/SystemDiagram";
import DocsPageHead from "@/components/DocsPageHead";
import DocsCaseStudy from "@/components/DocsCaseStudy";

/* Product doc §5 — the three components, what each one owns. Kept as
   real sentences (what each component IS), not a keyword dump — the
   same mistake made once already on this site (see the SystemDiagram
   revision history) and fixed for good going forward. */
const COMPONENTS = [
  {
    icon: I.Terminal,
    name: "Kryex Code",
    role: "The client",
    body: "Where developers work. A native, autonomous coding agent — a standalone desktop app for Windows and macOS, with an integrated terminal and browser pane.",
  },
  {
    icon: I.Shield,
    name: "Kryex Server",
    role: "The fulcrum",
    body: "The backend and policy decision point. Owns identity-to-license exchange, the Model Gateway, the connection registry, the grants engine, and the hash-chained audit log. The only stateful, authoritative piece.",
  },
  {
    icon: I.BarChart,
    name: "Kryex Admin",
    role: "The control plane",
    body: "The governance console. An administrator defines the org structure, decides who can do what to which system, reviews access requests, and reads the audit trail here — but never enforces anything directly.",
  },
];

export const metadata: Metadata = pageMeta({
  title: "How Kryex Works: Architecture — Kryex Docs",
  description:
    "The Brain and the Hands — how Kryex Code, Kryex Server and Kryex Admin form one continuous chain of custody.",
  path: "/docs/en/how-kryex-works",
  kicker: "Docs",
});

export default function HowKryexWorks() {
  return (
    <>
      <DocsPageHead
        icon={I.Layers}
        kicker="Architecture"
        title="The Brain and the Hands."
        lede="Kryex's architecture is organized around one distinction: the brain is the model call, the hands are the execution. Everyone governs the brain, in the cloud. Almost nobody governs the hands, self-hosted. Kryex governs both — and it governs the hands where they actually run: inside your own infrastructure."
      />

      <h2 id="why-not-just-the-model">Why governing the model call isn&apos;t enough</h2>
      <p>
        Every serious model gateway on the market today — the hyperscaler-run ones included —
        inspects, rewrites, refuses, or logs a model interaction: the prompt going out,
        the completion coming back. That&apos;s real, useful governance, and Kryex does it too (see{" "}
        <Link href="/docs/en/model-gateway">Model Gateway</Link>). But it&apos;s categorically all
        happening in somebody else&apos;s cloud, applied to a stream of text. Governing the hands
        means physically stopping the action an agent is about to take — before it executes, not
        after the fact in a log review — and that requires owning the agent&apos;s actual execution
        loop, running where the execution happens. That&apos;s a fundamentally harder engineering
        problem, and it&apos;s the one Kryex was built to solve first.
      </p>

      <h2 id="two-chokepoints">Two chokepoints, not one</h2>
      <p>
        A <strong>model call</strong> — the brain — goes through the Model Gateway: every prompt
        and completion is policy-checked, quota-checked, and logged before it ever reaches an
        upstream provider. A <strong>tool call</strong> — a SQL query, a browser action, a shell
        command, the hands — goes through the Tool Proxy / Policy Decision Point, which asks
        before anything executes: is this exact user, in this exact scope, allowed to perform
        this exact class of action against this exact resource, right now? If the answer is no,
        the action never runs.
      </p>

      <h2 id="three-components">Three components, one system</h2>
      <p>
        Kryex Server is the fulcrum — the only component with a database, the only one that makes
        an authorization decision, the only one that writes the audit log. Kryex Code and Kryex Admin are
        both thin by design: neither enforces anything on its own, they only ask Server and render
        what it decides.
      </p>

      <div className="docs-embed">
        <SystemDiagram compact />
      </div>

      <div className="docs-role-grid" style={{ gridTemplateColumns: "1fr" }}>
        {COMPONENTS.map((c) => (
          <div className="docs-role" key={c.name}>
            <h3 style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <c.icon className="ico ico-sm" />
              {c.name}
              <span className="docs-badge role">{c.role}</span>
            </h3>
            <p>{c.body}</p>
          </div>
        ))}
      </div>

      <h2 id="what-gets-checked">What actually gets checked, on every call</h2>
      <ul>
        <li>
          <strong>Model calls</strong> — caller authenticated, account status re-checked live
          (not from a cached license claim), model access resolved, quota enforced, then proxied
          and logged.
        </li>
        <li>
          <strong>SQL calls</strong> — the actual statement is parsed and classified
          (comment-and-string-aware), not declared by the developer. An unrecognized statement
          type is treated as the highest-privilege class, never assumed safe.
        </li>
        <li>
          <strong>Browser actions</strong> — classified read or write exactly like SQL, plus an
          independent domain policy (blocked, allowlisted, or open) checked on every navigation.
        </li>
        <li>
          <strong>Shell and file-system calls</strong> — resolved against the active project&apos;s
          sandbox root on every call, a boundary that holds even in Bypass mode (see{" "}
          <Link href="/docs/en/tool-calling#sandbox-boundary">Tool Calling</Link>).
        </li>
      </ul>

      <DocsCaseStudy
        title="An administrator's change should reach a live session before the developer's next login"
        problem="In most tools, a permission change made in an admin panel only takes effect the next time the affected user's client re-authenticates — which could be hours away, or whenever their current session happens to end. A revoked grant that hasn't taken effect yet isn't really revoked."
        solution="Every mutation an administrator makes in the Admin panel does three things atomically: it writes the change, it writes an audit event recording exactly what changed and by whom, and it bumps the affected users' session state — so a live agent session picks the change up on its very next turn."
        example="An administrator revokes a developer's write access to a production database mid-afternoon, while that developer has an active agent session open. The very next tool call that agent attempts against that database is evaluated against the new, revoked grant — not the one that was true when the session started."
        impact="A policy change is enforced the moment it's made, not the moment a session happens to restart."
      />

      <div className="docs-callout">
        <I.Lock className="ico" />
        <p>
          In a self-hosted deployment, all three components — desktop clients, the admin console,
          and the Server backend with its database — run inside your own infrastructure. Nothing
          about the architecture requires Kryex Labs&apos; own servers to be reachable at all.
        </p>
      </div>

      <h2 id="go-deeper">Go deeper</h2>
      <div className="docs-role-grid">
        <Link className="docs-role" href="/docs/en/tool-calling">
          <h3>Tool Calling &amp; Governed Actions</h3>
          <p>The exact mechanics of the Tool Proxy classifying and intercepting a call.</p>
        </Link>
        <Link className="docs-role" href="/docs/en/model-gateway">
          <h3>Model Gateway</h3>
          <p>What happens on the brain side, on every single model call.</p>
        </Link>
      </div>
    </>
  );
}
