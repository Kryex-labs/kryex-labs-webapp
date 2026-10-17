import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import Link from "next/link";
import * as I from "@/components/Icons";
import DocsPageHead from "@/components/DocsPageHead";
import DocsCaseStudy from "@/components/DocsCaseStudy";

export const metadata: Metadata = pageMeta({
  title: "Tool Calling and Governed Actions in Kryex Code — Kryex Docs",
  description:
    "How a SQL query, a shell command, or a browser action gets classified and intercepted before it ever executes.",
  path: "/docs/en/tool-calling",
  kicker: "Docs",
});

/* Product doc §7.2 — what the agent can actually do. Real capabilities,
   not a marketing list. */
const CAPABILITIES = [
  { title: "Read and write code", body: "Read files, list directories, search code, produce and apply precise diffs, write new files — sandboxed to the selected workspace root." },
  { title: "Run commands", body: "Including long-running background processes (dev servers, watch builds), with live output streaming, port detection, and process management." },
  { title: "Manage its own task list", body: "Inline in the conversation, so multi-step work stays visible and resumable." },
  { title: "Ask clarifying questions", body: "Mid-task, when a decision genuinely needs the developer's input, rather than guessing." },
  { title: "Drive a browser", body: "Navigate, click, type, read the page, inspect console and network activity — governed exactly like a database call." },
  { title: "Query governed databases", body: "Subject to the same live authorization check on every single call." },
  { title: "Manage the full PR lifecycle", body: "Stage and commit, create branches, generate PR descriptions, search and assign reviewers, and push — integrated with Git, and for enterprise customers, Azure DevOps and Jira." },
  { title: "Research the web", body: "A dedicated web_research tool searches, fetches, and extracts across multiple pages in parallel — governed through the same connection, grant, and audit path as a database or browser, with its own domain policy and SSRF guard." },
  { title: "Save and reuse skills", body: "Turn a proven approach into a named, reusable skill — global or scoped to one repo — that later sessions can find and load on their own via search, not by re-explaining it every time." },
  { title: "Follow standing project instructions", body: "Reads a project's KRYEX.md / AGENTS.md automatically every turn — nested per-directory, with the closest one taking precedence — and any edit to it goes through the same approval gate as any other file write." },
];

export default function ToolCalling() {
  return (
    <>
      <DocsPageHead
        icon={I.Code}
        kicker="Tool Calling"
        title="Every action is a governed call."
        lede="The agent doesn't decide what it's allowed to do — it proposes an action, and the Tool Proxy classifies and authorizes it before anything actually executes. This is what the model call being 'allowed' has nothing to do with whether the resulting action is allowed."
      />

      <h2 id="what-the-agent-can-do">What the agent can actually do</h2>
      <p>
        The agent&apos;s tool loop covers full autonomous engineering work, not a narrow
        code-suggestion surface — every one of these passes through the same governance boundary
        described below.
      </p>
      <div className="docs-role-grid">
        {CAPABILITIES.map((c) => (
          <div className="docs-role" key={c.title}>
            <h3>{c.title}</h3>
            <p>{c.body}</p>
          </div>
        ))}
      </div>

      <h2 id="sql-classification">SQL is classified, not declared</h2>
      <p>
        Kryex doesn&apos;t ask a developer to declare whether a query is a read or a write — it{" "}
        <strong>parses and classifies the actual SQL</strong> on every single call,
        comment-and-string-aware so a comment or a string literal containing the word
        &ldquo;delete&rdquo; can&apos;t fool the classifier. The classification is deliberately
        conservative: any statement type the classifier doesn&apos;t recognize is treated as the
        highest-privilege class (<code>admin</code>), never assumed safe. A multi-statement call
        is classified by its single most privileged statement — one governed call can never
        smuggle a destructive statement in behind an innocuous one.
      </p>

      <DocsCaseStudy
        title="Approving an action and being authorized to take it are two different things"
        problem="In most agentic tools, the only check before a risky action runs is the user's own confirmation click — but a user clicking 'approve' is not the same thing as that user actually being allowed to do it. A junior developer with read-only access can still click 'yes' on a write."
        solution="Kryex checks the classified action against the user's actual grant, not their consent. A developer with READ-only capability on a connection can approve a write all they want — the Tool Proxy still blocks it, because the grant, not the approval, is what's authoritative."
        example="A developer with read-only access on orders_db asks the agent to fix a bad price. The agent writes the UPDATE and asks for confirmation. The developer approves it. Kryex still blocks the write, because the developer's grant caps out at READ — the approval never entered into the decision."
        impact="Server-side authorization can never be talked around by convincing the person in front of the keyboard — including by that person convincing themselves."
      />

      <h2 id="browser-governance">The browser is governed the same way</h2>
      <p>
        An agent&apos;s browser actions — navigate, click, type, read the page, inspect the
        console — are classified read or write exactly like SQL, and a browser connection
        additionally carries a <strong>domain policy</strong> (blocked entirely, an explicit
        allowlist, or fully open) checked independently of capability on every navigation. An
        administrator can grant a team write capability on the browser tool generally while still
        restricting exactly which domains that browser can reach.
      </p>

      <h2 id="background-jobs">Background jobs report back on their own</h2>
      <p>
        Starting a long-running command — a build, a test suite, a dev server — doesn&apos;t mean
        babysitting it. The job runs detached and survives an app restart; when it finishes or is
        stopped, the agent is woken automatically, reads the result with a read-only tool set, and
        reports back inline in the same conversation thread that started it — even if nobody has
        been watching since.
      </p>

      <h2 id="sandbox-boundary">The sandbox boundary never turns off</h2>
      <p>
        Every file and shell action is sandboxed to the active project&apos;s root, and that check
        is independent of the policy engine above it — it still runs in{" "}
        <strong>Bypass mode</strong>, the setting that otherwise skips approval prompts for a fast,
        trusted local loop. Bypass mode can turn off asking; it cannot turn off containment. And
        with no real project attached, the agent has nothing to explore at all — there&apos;s no
        implicit &ldquo;wherever the terminal happens to be&rdquo; fallback.
      </p>

      <h2 id="drift-quarantine">Drift quarantine</h2>
      <p>
        If the tools a registered connection exposes change unexpectedly — a schema drift, an
        upstream tool definition changing shape — the changed or new tool is automatically{" "}
        <strong>quarantined</strong>: it resolves to zero capability for everyone until an
        administrator explicitly re-approves it. A connection approved yesterday can&apos;t
        silently start exposing new capability today without a human looking at it first.
      </p>

      <h2 id="inline-approvals">Inline approvals</h2>
      <p>
        When an action needs a human decision — because the policy engine says so, not because
        the agent decided to ask — the approval happens inline in the conversation stream, never
        as a disruptive modal: &ldquo;Allow once,&rdquo; &ldquo;Allow for this session,&rdquo; or
        &ldquo;Deny,&rdquo; with the session remembering what was already granted. See{" "}
        <Link href="/docs/en/grants-identity#approvals">the full approvals mechanics</Link> for
        what happens server-side when that decision is made.
      </p>

      <div className="docs-callout">
        <I.Lock className="ico" />
        <p>
          Every one of these checks — SQL classification, browser domain policy, drift quarantine
          — runs inside the Tool Proxy / Policy Decision Point described in{" "}
          <Link href="/docs/en/how-kryex-works">How Kryex Works</Link>, entirely inside your own
          infrastructure in a self-hosted deployment.
        </p>
      </div>

      <h2 id="go-deeper">Go deeper</h2>
      <div className="docs-role-grid">
        <Link className="docs-role" href="/docs/en/skills">
          <h3>Skills</h3>
          <p>Every field, every tool, every way a skill gets created and attached.</p>
        </Link>
        <Link className="docs-role" href="/docs/en/memory">
          <h3>Memory &amp; Project Instructions</h3>
          <p>Standing rules, remembered corrections, and cross-session failed-attempt memory.</p>
        </Link>
        <Link className="docs-role" href="/docs/en/governed-web-research">
          <h3>Governed Web Research</h3>
          <p>Search backends, SSRF protection, per-URL re-gating, and prompt-injection defense.</p>
        </Link>
        <Link className="docs-role" href="/docs/en/subagents">
          <h3>Subagents &amp; Parallel Delegation</h3>
          <p>Genuinely concurrent delegate_task calls, the explorer/planner roles, and the locking that makes it safe.</p>
        </Link>
      </div>
    </>
  );
}
