import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import Link from "next/link";
import "../../../mcp-docs.css";
import * as I from "@/components/Icons";
import DocsPageHead from "@/components/DocsPageHead";
import { McpRegisterWizard, McpPeoplePanel, McpAccountActions } from "@/components/mcp/McpFigures";

export const metadata: Metadata = pageMeta({
  title: "How to Connect an MCP Server — Kryex Docs",
  description:
    "Step-by-step setup for MCP in Kryex: register an organization MCP server, grant access per tool, publish and allow personal connectors, connect in Kryex Code, provider recipes for GitHub and Atlassian, and troubleshooting.",
  path: "/docs/en/connect-mcp",
  kicker: "Docs",
});

/* Source: Kryex MCP Connectors — Admin Configuration Guide (13 Oct 2026).
   Screen names, buttons and field labels are the console's own, so a
   reader can follow along screen by screen. "Platform admin" steps are
   included on purpose: on the hosted service Kryex Labs does them, but in
   a self-hosted or air-gapped deployment the customer's own
   administrator registers the OAuth apps and runs the connector catalog. */

function Path({ parts }: { parts: string[] }) {
  return (
    <span className="mx-path">
      {parts.map((p, i) => (
        <span key={p} style={{ display: "contents" }}>
          {i > 0 && <i>→</i>}
          <span>{p}</span>
        </span>
      ))}
    </span>
  );
}

export default function ConnectMcp() {
  return (
    <>
      <DocsPageHead
        icon={I.Server}
        kicker="Connectors"
        title="Connect an MCP server."
        lede="Everything you need to set MCP up in Kryex, screen by screen: what to enter in each field, recipes for the common providers, and how to fix failures. For how it works and why it's safe, see MCP Connectors: Architecture, Security & Governance."
      />

      <h2 id="who-does-what">Who does what</h2>
      <div className="mx-roles">
        <div className="mx-role">
          <span className="mx-role-k">Platform admin</span>
          <span className="mx-role-t">Runs the connector catalog</span>
          <span className="mx-role-w">Admin console → Kryex Labs</span>
          <span className="mx-role-d">Registers provider OAuth apps, publishes personal connectors, and maintains their tool tiers, help text and health. Kryex Labs on the hosted service; your own administrator when you self-host or run air-gapped.</span>
        </div>
        <div className="mx-role">
          <span className="mx-role-k">Org admin</span>
          <span className="mx-role-t">Governs your organization</span>
          <span className="mx-role-w">Admin console → Governance</span>
          <span className="mx-role-d">Registers organization MCP servers and grants access, allows or blocks personal connectors, does provider-side setup, and reviews the audit log.</span>
        </div>
        <div className="mx-role">
          <span className="mx-role-k">Developer</span>
          <span className="mx-role-t">Uses the tools</span>
          <span className="mx-role-w">Kryex Code → Settings → Connectors</span>
          <span className="mx-role-d">Connects their own accounts for personal connectors. Uses organization MCP servers automatically, with no sign-in.</span>
        </div>
      </div>

      <h2 id="which-kind">Which kind of connection?</h2>
      <div className="docs-table-wrap">
        <table className="docs-table mx-wrap">
          <thead><tr><th>Choose an organization MCP server when…</th><th>Choose a personal connector when…</th></tr></thead>
          <tbody>
            <tr><td>One organization-owned credential (service account or API key) should be used for everyone</td><td>Each person should act as themselves, with their own permissions at the service</td></tr>
            <tr><td>You want per-person, per-tool READ / WRITE / ADMIN grants and approval holds in Kryex</td><td>The service already governs per-person permissions (GitHub, Atlassian…) and you want accountability per person</td></tr>
            <tr><td>The server is internal, or isn&apos;t in the catalog</td><td>The service is in the connector catalog</td></tr>
          </tbody>
        </table>
      </div>
      <p>Both can exist for the same service at the same time. They&apos;re independent.</p>

      {/* ── Part A ─────────────────────────────────────────────── */}
      <h2 id="org-server">Register an organization MCP server</h2>
      <Path parts={["Admin console", "Governance", "MCP Servers", "Register server"]} />
      <p>
        The wizard has three steps. Nothing is saved until you register, except with{" "}
        <strong>Sign in now</strong>, which saves the server as soon as sign-in completes so the token
        has somewhere to live.
      </p>
      <McpRegisterWizard />

      <h3>Step 1 · Connect</h3>
      <div className="docs-table-wrap">
        <table className="docs-table mx-wrap">
          <thead><tr><th>Field</th><th>What to enter</th></tr></thead>
          <tbody>
            <tr><td>Name</td><td>A short unique name the agent will use, e.g. <code>figma-internal-mcp</code>.</td></tr>
            <tr><td>Description</td><td>What the server is for, written for the agent (&ldquo;Read-only access to the design system&rdquo;). Agents see this.</td></tr>
            <tr><td>Endpoint URL</td><td>The server&apos;s MCP URL, e.g. <code>https://mcp.internal.example.com/mcp</code>. Must be <code>https://</code>.</td></tr>
            <tr><td>Allow plain http:// (no TLS)</td><td>Leave <strong>off</strong>. Turn on only for a server on a real public address with no TLS. It never unblocks private, loopback or cloud-metadata addresses.</td></tr>
          </tbody>
        </table>
      </div>
      <p>Then pick how Kryex authenticates:</p>
      <div className="docs-steps">
        <div className="docs-step">
          <span className="docs-step-n">1</span>
          <div className="docs-step-body">
            <h3>No sign-in</h3>
            <p>
              For open servers, or servers that take an API key. Under <strong>Request headers</strong>{" "}
              add up to 4: a header name (usually <code>Authorization</code>, or e.g.{" "}
              <code>X-API-Key</code>), the full value (e.g. <code>Bearer abc123…</code> or the raw
              key), and tick <strong>Required</strong> if the server needs it. Values are encrypted on
              save and never shown again. Headers aren&apos;t permissions: who may call which tool is
              set in the Access tab.
            </p>
          </div>
        </div>
        <div className="docs-step">
          <span className="docs-step-n">2</span>
          <div className="docs-step-body">
            <h3>Sign in now (OAuth)</h3>
            <p>
              You sign in once and every granted person uses that one sign-in. Choose a provider:
            </p>
            <ul>
              <li><strong>Automatic — the server&apos;s own sign-in.</strong> For Atlassian, Linear, Sentry, Notion and other modern MCP servers. <strong>Register Kryex automatically</strong> (recommended) needs nothing. Use your own OAuth client only if the server doesn&apos;t allow apps to register themselves, and register the callback <code>https://auth.kryexlabs.com/connectors/mcp/callback</code> in it.</li>
              <li><strong>A built-in provider</strong> (GitHub, Atlassian, Google, Slack, Notion, Figma). Use the published identity where available, or create an OAuth app at the provider with the callback <code>https://auth.kryexlabs.com/connectors/&lt;provider&gt;/callback</code> and paste its client ID and secret.</li>
              <li><strong>Custom OAuth provider</strong> for self-hosted GitLab, Jira Data Center or in-house SSO. Fill the authorize and token URLs (both <code>https://</code>), choose client authentication (in the request body, or an HTTP Basic header), paste the client ID and secret, and register the <code>…/connectors/custom/callback</code> callback at your provider.</li>
            </ul>
            <p>
              Click <strong>Connect →</strong> and approve in the sign-in window. If your browser
              blocks it, a &ldquo;Click here to open the sign-in page →&rdquo; link appears. The wizard
              waits up to 5 minutes, and <strong>What&apos;s happening</strong> shows each step if
              anything goes wrong.
            </p>
          </div>
        </div>
        <div className="docs-step">
          <span className="docs-step-n">3</span>
          <div className="docs-step-body">
            <h3>Sign in when needed</h3>
            <p>Marked <em>coming soon</em> in the console and not available yet.</p>
          </div>
        </div>
      </div>
      <p>
        Finally choose a <strong>grouping model</strong> to suggest tool tiers (from Governance →
        Model gateway → LLM config), or <strong>No model — floor only</strong> to let the fixed
        keyword rule decide alone. Either way, you approve every tool. Click{" "}
        <strong>Discover tools →</strong>.
      </p>

      <h3>Step 2 · Discover tools</h3>
      <p>
        Kryex lists the server&apos;s tools (name and description). Nothing is saved yet. Click{" "}
        <strong>Classify tools →</strong>. With Sign in now, the server was saved when sign-in
        finished, but its tools stay quarantined until you activate them; if you close the wizard
        before sign-in finishes, the half-made server is removed automatically.
      </p>

      <h3>Step 3 · Review &amp; register</h3>
      <ul>
        <li>Three columns, <strong>READ</strong>, <strong>WRITE</strong> and <strong>ADMIN</strong>. Each tool card shows the AI&apos;s suggestion and reason.</li>
        <li>Drag cards between columns, tick several and use <strong>Move to</strong>, or use the per-card tier menu. <strong>↺ Re-classify</strong> re-runs suggestions with another model and never changes anything you&apos;ve already approved.</li>
        <li>The AI can&apos;t propose a tier below the safety floor (a tool named <code>delete_*</code> is at least ADMIN). You can still choose any tier, and you&apos;re accountable for it.</li>
        <li>Finish with <strong>Register &amp; activate tools →</strong> (normal wizard), <strong>Activate tools →</strong> (after sign-in), or <strong>Save (N changes)</strong> when regrouping later. Only the tools you register or activate become usable.</li>
      </ul>

      <h3>The server&apos;s page</h3>
      <ul>
        <li><strong>Discovered tools</strong> shows a badge counting quarantined tools. Approve them here, or use <strong>Review in canvas</strong> / <strong>Regroup in canvas</strong>. Moving an active tool to a higher tier asks for confirmation, and existing grants are re-checked on the agent&apos;s next turn.</li>
        <li><strong>Refresh discovery</strong> re-reads the server&apos;s tools. Any tool whose definition changed is re-quarantined until you re-approve it.</li>
        <li><strong>Reconnect sign-in</strong> (OAuth servers) signs in again with the same setup when the shared sign-in expired, was revoked or never finished. A banner appears automatically in those cases.</li>
        <li><strong>Disable / Enable</strong> turns the whole server off or on for everyone, immediately. <strong>Delete</strong> removes the server, its tools and stored credentials, and revokes every grant (revoked grants stay in the audit trail).</li>
      </ul>

      <h2 id="grant-access">Give people access</h2>
      <Path parts={["MCP Servers", "your server", "Access"]} />
      <div className="docs-steps">
        <div className="docs-step">
          <span className="docs-step-n">1</span>
          <div className="docs-step-body">
            <h3>Start from nothing</h3>
            <p>Nobody has access by default: &ldquo;No one has access yet — everyone is denied by default.&rdquo; Click <strong>+ Give someone access…</strong> and pick a person.</p>
          </div>
        </div>
        <div className="docs-step">
          <span className="docs-step-n">2</span>
          <div className="docs-step-body">
            <h3>Tick the tools they may use</h3>
            <p>Tools appear in READ, WRITE and ADMIN sections, with <strong>Select all / Clear</strong> per section. The tiers are independent: giving WRITE tools doesn&apos;t give READ tools.</p>
          </div>
        </div>
        <div className="docs-step">
          <span className="docs-step-n">3</span>
          <div className="docs-step-body">
            <h3>Choose Auto or Approval per tool</h3>
            <p><strong>Auto</strong> runs within the grant. <strong>Approval</strong> makes every call wait for an admin; the exact call runs on approval. An <strong>outdated · Fix</strong> chip means a grant no longer matches the tool&apos;s current tier; click <strong>Fix</strong> to align it.</p>
          </div>
        </div>
        <div className="docs-step">
          <span className="docs-step-n">4</span>
          <div className="docs-step-body">
            <h3>Apply</h3>
            <p><strong>Apply changes</strong> saves everything for that person at once; <strong>Remove all access</strong> revokes all their grants on this server. Changes reach the agent on its next turn.</p>
          </div>
        </div>
      </div>
      <p>
        Developers have nothing to do: granted tools appear to the agent automatically. In Auto mode
        READ tools run without a prompt, while WRITE and ADMIN tools ask first. Approval-held calls
        wait for an admin under <strong>Governance → Connections</strong>.
      </p>

      {/* ── Part B ─────────────────────────────────────────────── */}
      <h2 id="personal-connectors">Set up personal connectors</h2>
      <div className="docs-callout">
        <I.Info className="ico" />
        <p>
          The first two steps are for the <strong>platform admin</strong>. On the hosted service,
          Kryex Labs has already done them. In a self-hosted or air-gapped deployment, your own
          administrator does them, in the console section named <strong>Kryex Labs</strong>.
        </p>
      </div>

      <h3>1 · Register provider apps (built-in providers only)</h3>
      <Path parts={["Admin console", "Kryex Labs", "OAuth Apps"]} />
      <p>
        Pick the provider (e.g. GitHub, Atlassian), paste the client ID and secret from the app you
        registered at the provider, and optionally scopes (blank uses the provider default). At the
        provider, the app&apos;s callback must be{" "}
        <code>https://auth.kryexlabs.com/connectors/&lt;provider&gt;/callback</code>. Connectors that
        use Automatic or Custom OAuth don&apos;t need this page.
      </p>

      <h3>2 · Create and publish a connector</h3>
      <Path parts={["Admin console", "Kryex Labs", "Connector catalog", "New connector"]} />
      <p>
        Use <strong>Start from</strong>: GitHub, Atlassian, Linear, Sentry or Notion to pre-fill.
      </p>
      <ul>
        <li><strong>Identity.</strong> A square logo under 145 KB that fills its tile; a name and a slug (the agent calls the connector <code>@slug</code>; lowercase letters, digits and <code>-</code>); a tagline and description users see in Kryex Code.</li>
        <li><strong>Connection.</strong> The full MCP server URL including its path (e.g. <code>https://mcp.atlassian.com/v1/mcp</code>), and how people sign in. <strong>Automatic</strong> (recommended): click <strong>Check sign-in</strong> and expect &ldquo;Self-registration: Supported&rdquo;. <strong>Built-in provider</strong>: needs its app on OAuth Apps, plus an app install URL for GitHub Apps. <strong>Custom OAuth</strong>: authorize and token URLs, client ID and secret, client authentication, scopes, and an optional revocation URL used on disconnect.</li>
        <li><strong>Listing.</strong> Category, made by, and documentation, support and privacy policy URLs.</li>
        <li><strong>Help &amp; setup.</strong> Text shown when someone&apos;s sign-in stalls or fails, and the setup each organization&apos;s admin must do at the provider (shown to them as a checklist; wrap values in backticks to make them copyable).</li>
        <li><strong>Save, then Publish.</strong> For Automatic, saving registers Kryex with the provider (&ldquo;Kryex registered with …&rdquo;), or a red message says why it couldn&apos;t. Drafts are invisible to users. If people are already connected and you change how the connector signs in, they&apos;re asked to reconnect.</li>
        <li><strong>Tools and health.</strong> The tool list fills itself on the first connection (or use <strong>Refresh tools</strong>); set each tool&apos;s tier. <strong>Test connection</strong> checks reachability, sign-in setup and registration, and the health panel shows the 7-day sign-in funnel and open incidents.</li>
      </ul>

      <h3>3 · Allow, restrict and set up (org admin)</h3>
      <Path parts={["Admin console", "Governance", "Connectors", "a connector"]} />
      <div className="docs-steps">
        <div className="docs-step">
          <span className="docs-step-n">1</span>
          <div className="docs-step-body">
            <h3>Allowed for your organization</h3>
            <p>The switch at the top. Turning it off blocks every call immediately; connected people keep their sign-in but can&apos;t use the connector.</p>
          </div>
        </div>
        <div className="docs-step">
          <span className="docs-step-n">2</span>
          <div className="docs-step-body">
            <h3>Set up in the provider</h3>
            <p>If shown (&ldquo;Needed once&rdquo;), do the listed steps in the provider&apos;s own admin console, clicking a value to copy it, then <strong>Mark as done</strong>. That&apos;s a note for your admins and changes no access.</p>
          </div>
        </div>
        <div className="docs-step">
          <span className="docs-step-n">3</span>
          <div className="docs-step-body">
            <h3>Tools</h3>
            <p>Search and filter (All / Read / Write / Admin / Blocked), untick a tool to block it for everyone, or use <strong>Block all / Allow all</strong> per tier, then <strong>Save changes</strong>. Each person can still only do what their own account at the service allows.</p>
          </div>
        </div>
        <div className="docs-step">
          <span className="docs-step-n">4</span>
          <div className="docs-step-body">
            <h3>Sign-in app (optional)</h3>
            <p><strong>Use your own app</strong> to have your people sign in through your company&apos;s OAuth app: set its callback to the URL shown, enter the client ID and secret (plus optional scopes, and the app install page for GitHub Apps), and Save. Changing the client or secret later, or <strong>Switch back</strong>, asks people who signed in through it to reconnect.</p>
          </div>
        </div>
      </div>

      <h3>4 · Manage people on a connector (org admin)</h3>
      <Path parts={["Admin console", "Governance", "Connectors", "a connector", "People"]} />
      <p>
        The <strong>People</strong> panel lists everyone in your organization who signed in to that
        connector, the account they used (for example their GitHub username), and when they last
        used it. Everything here acts on one person only.
      </p>
      <McpPeoplePanel />
      <div className="docs-steps">
        <div className="docs-step">
          <span className="docs-step-n">1</span>
          <div className="docs-step-body">
            <h3>Revoke</h3>
            <p>Removes that one person&apos;s sign-in, and revokes it at GitHub, Atlassian or the other provider too. They can connect again afterwards.</p>
          </div>
        </div>
        <div className="docs-step">
          <span className="docs-step-n">2</span>
          <div className="docs-step-body">
            <h3>Turn off for them</h3>
            <p>That person can&apos;t use or reconnect this connector. Nobody else is affected.</p>
          </div>
        </div>
        <div className="docs-step">
          <span className="docs-step-n">3</span>
          <div className="docs-step-body">
            <h3>Block tools for one person</h3>
            <p>Block single tools for that person only. If the org-wide rules and the person&apos;s rules disagree, the stricter one wins, and the person is told an admin blocked the tool for their account.</p>
          </div>
        </div>
      </div>

      <h3>5 · Connect your account (developer)</h3>
      <Path parts={["Kryex Code", "Settings", "Connectors"]} />
      <ul>
        <li>Open the connector under <strong>Yours</strong> or <strong>Discover</strong> and click <strong>Connect</strong>. Your browser opens the provider&apos;s page; sign in and approve.</li>
        <li><strong>GitHub only:</strong> you&apos;ll continue to <strong>Install on GitHub</strong>. Pick the account and choose all repositories, or the ones you want.</li>
        <li>Kryex Code shows <strong>Connected</strong>. When the browser asks, allow it to open Kryex Code.</li>
        <li>If something goes wrong, Kryex Code shows why and what to do. After 90 seconds it explains what usually blocks a sign-in.</li>
        <li><strong>Reconnect</strong> to switch accounts or renew. <strong>Disconnect</strong> removes your sign-in and revokes it at the provider where supported.</li>
      </ul>

      <h2 id="account-actions">Offboard someone: account actions</h2>
      <div className="docs-callout">
        <I.Info className="ico" />
        <p>
          These actions are for the <strong>platform admin</strong>: Kryex Labs on the hosted
          service, or your own administrator in a self-hosted or air-gapped deployment. They act on
          a person&apos;s whole Kryex account, not on one connector.
        </p>
      </div>
      <Path parts={["Admin console", "Sign-ups", "a person", "Account actions"]} />
      <McpAccountActions />
      <ul>
        <li><strong>Suspend / Reactivate.</strong> Stops Kryex use and nothing else; they can be let back in later.</li>
        <li><strong>Revoke access.</strong> Suspends them, signs out every machine, and removes every connector sign-in. GitHub, Atlassian and the others are told to revoke the sign-in too, where they support it.</li>
        <li><strong>Block.</strong> Does everything Revoke access does, also blocks sign-in, and puts their email on a block list so a new account with the same email is refused. A tickbox also blocks the last IP they used. <strong>Unblock</strong> undoes it; they stay suspended until you reactivate them.</li>
        <li><strong>Delete permanently.</strong> You type their email to confirm. It removes their sign-in account and everything Kryex holds about them (machines, connector sign-ins, usage, grants). Feedback is kept without their name, and the audit history stays. There&apos;s an option to also block the email from signing up again.</li>
        <li><strong>Block list.</strong> A card at the bottom of Sign-ups lets you add or remove an email or IP by hand.</li>
      </ul>
      <div className="docs-callout">
        <I.Lock className="ico" />
        <p>
          Admins can&apos;t be blocked or deleted until their admin role is removed, and you can&apos;t
          act on your own account. That stops anyone locking out the people who run the console by
          mistake.
        </p>
      </div>

      {/* ── Part C ─────────────────────────────────────────────── */}
      <h2 id="recipes">Provider recipes</h2>
      <h3>GitHub — personal connector, GitHub App</h3>
      <div className="docs-steps">
        <div className="docs-step">
          <span className="docs-step-n">1</span>
          <div className="docs-step-body">
            <h3>Create a GitHub App (not an OAuth App)</h3>
            <p>Callback URL <code>https://auth.kryexlabs.com/connectors/github/callback</code>. Repository permissions as your tools need (e.g. Contents, Issues, Pull requests: Read &amp; write; Administration only if agents should create repositories). Installable on <strong>Any account</strong>.</p>
          </div>
        </div>
        <div className="docs-step">
          <span className="docs-step-n">2</span>
          <div className="docs-step-body">
            <h3>Register it on OAuth Apps</h3>
            <p>Provider GitHub, the app&apos;s client ID (starts <code>Iv23…</code>) and a client secret.</p>
          </div>
        </div>
        <div className="docs-step">
          <span className="docs-step-n">3</span>
          <div className="docs-step-body">
            <h3>Create the connector</h3>
            <p>Start from GitHub. MCP URL <code>https://api.githubcopilot.com/mcp/</code>, app install URL <code>https://github.com/apps/&lt;your-app-slug&gt;/installations/new</code>. Publish.</p>
          </div>
        </div>
        <div className="docs-step">
          <span className="docs-step-n">4</span>
          <div className="docs-step-body">
            <h3>People connect and install</h3>
            <p>Users connect, then install the app on their account and repositories. Without the install, calls are refused with &ldquo;finish setup&rdquo;.</p>
          </div>
        </div>
      </div>

      <h3>Atlassian — Jira &amp; Confluence, Automatic</h3>
      <div className="docs-steps">
        <div className="docs-step">
          <span className="docs-step-n">1</span>
          <div className="docs-step-body">
            <h3>Create the connector</h3>
            <p>Start from Atlassian, MCP URL <code>https://mcp.atlassian.com/v1/mcp</code> (the full path), sign-in <strong>Automatic</strong>. Run <strong>Check sign-in</strong>, Save, Publish. The template pre-fills both help texts.</p>
          </div>
        </div>
        <div className="docs-step">
          <span className="docs-step-n">2</span>
          <div className="docs-step-body">
            <h3>Each customer&apos;s Atlassian org admin, once</h3>
            <p>At <code>admin.atlassian.com</code> → your organization → Rovo → Rovo MCP server → Domains: keep <strong>Allow Atlassian supported domains</strong> on and <strong>Add domain</strong> <code>https://auth.kryexlabs.com/**</code>. Under Permissions keep Read, Write and Search allowed. Atlassian blocks Delete and Manage by default; those calls come back as refused by Atlassian&apos;s settings.</p>
          </div>
        </div>
        <div className="docs-step">
          <span className="docs-step-n">3</span>
          <div className="docs-step-body">
            <h3>Users connect</h3>
            <p>Atlassian first shows &ldquo;Kryex Code is requesting access&rdquo;. Tick only the products you use (Jira, Confluence, Compass), then Accept.</p>
          </div>
        </div>
      </div>

      <h3>Linear, Sentry, Notion — Automatic</h3>
      <p>Start from the template, run <strong>Check sign-in</strong>, Save, Publish. There&apos;s no app to create.</p>

      <h3>A self-hosted or in-house service</h3>
      <p>
        Register it as an organization MCP server with a <strong>Custom OAuth provider</strong>, or{" "}
        <strong>No sign-in</strong> plus an API-key header. On the shared hosted service,
        private-network addresses are blocked: use a public HTTPS address, or a self-hosted Kryex
        deployment.
      </p>

      {/* ── Part D ─────────────────────────────────────────────── */}
      <h2 id="troubleshooting">Troubleshooting</h2>
      <div className="docs-table-wrap">
        <table className="docs-table mx-wrap">
          <thead><tr><th>Symptom</th><th>Likely cause</th><th>Fix</th></tr></thead>
          <tbody>
            <tr><td>Atlassian: &ldquo;Your organization admin must authorize access from this redirect URL&rdquo;, Accept greyed out</td><td>The Atlassian org hasn&apos;t allowed Kryex&apos;s sign-in address</td><td>Add <code>https://auth.kryexlabs.com/**</code> under Rovo MCP server → Domains, then Connect again</td></tr>
            <tr><td>Atlassian: &ldquo;Something went wrong&rdquo; after Accept</td><td>A domain change still propagating, or mixed Atlassian sign-ins in one browser</td><td>Wait a few minutes; retry in a private window signed in only to the right account</td></tr>
            <tr><td>Atlassian: &ldquo;Access denied&rdquo; for one person</td><td>Their account has no site with the product they ticked</td><td>On the request-access page, tick only the products they have</td></tr>
            <tr><td>Agent: &ldquo;rejected a sign-in it issued moments ago… compatibility problem&rdquo;</td><td>A defect between Kryex and that provider; Kryex staff are already notified</td><td>Don&apos;t reconnect repeatedly. Check Health → Incidents</td></tr>
            <tr><td>Agent: &ldquo;rejected your saved sign-in — reconnect&rdquo;</td><td>The sign-in was revoked or can&apos;t be renewed</td><td>Settings → Connectors → Reconnect</td></tr>
            <tr><td>Agent: &ldquo;refused this action for the user&apos;s account (HTTP 403)&rdquo;</td><td>The person lacks permission at the service, or its admin blocks that action for AI tools</td><td>Grant it at the service, if appropriate</td></tr>
            <tr><td>Agent: &ldquo;isn&apos;t responding properly… temporary&rdquo;</td><td>The provider is down or erroring</td><td>Try later; repeated failures open an incident automatically</td></tr>
            <tr><td>Agent: &ldquo;the server redirected to … update the endpoint URL&rdquo;</td><td>The MCP URL moved</td><td>Personal connector: edit the MCP server URL in the catalog. Organization server: register it again with the new URL, then delete the old one</td></tr>
            <tr><td>Agent: &ldquo;rejected the shared sign-in… an admin needs to reconnect&rdquo;</td><td>The shared OAuth sign-in expired or was revoked</td><td>MCP Servers → server → Reconnect sign-in</td></tr>
            <tr><td>Agent: &ldquo;tool is quarantined pending admin re-approval&rdquo;</td><td>A new tool, or its definition changed</td><td>MCP Servers → server → approve it, or Review in canvas</td></tr>
            <tr><td>Agent: &ldquo;no grant&rdquo; / denied</td><td>No access to that tool or tier</td><td>Access tab → give the person that tool</td></tr>
            <tr><td>GitHub: &ldquo;isn&apos;t installed on your GitHub account&rdquo; / &ldquo;Resource not accessible by integration&rdquo;</td><td>The GitHub App isn&apos;t installed, or lacks a permission</td><td>Install on GitHub, or enable the permission in the app settings and have users accept it</td></tr>
            <tr><td>Connector card: &ldquo;Sign-in not set up&rdquo;</td><td>The provider app is missing, or Automatic registration failed</td><td>OAuth Apps page, Check sign-in, then Save again</td></tr>
            <tr><td>Health: &ldquo;Kryex isn&apos;t registered yet&rdquo;</td><td>The connector was saved while the provider was unreachable</td><td>Save the connector again</td></tr>
            <tr><td>Funnel: many started, none finished</td><td>Something at the provider blocks people, often an allowlist</td><td>Fill in the org-admin setup steps, and check the provider&apos;s admin settings</td></tr>
            <tr><td>&ldquo;Sign-in timed out&rdquo; in Kryex Code</td><td>The browser flow was abandoned or blocked</td><td>Reconnect, and follow the help shown on the connector page</td></tr>
          </tbody>
        </table>
      </div>
      <p>
        Evidence for any of the above is in <strong>Governance → Audit log</strong>, filtered to MCP
        servers, Connectors or Tool calls, and by user.
      </p>

      {/* ── Part E ─────────────────────────────────────────────── */}
      <h2 id="device-licenses">Device licenses (self-hosted)</h2>
      <h3>Pin your own Kryex Server</h3>
      <p>
        Kryex Code verifies every license signature on the device and, by default, trusts the Kryex
        Labs signing keys. A self-hosted deployment pins its own server&apos;s key in the machine
        policy file, which only an administrator can write: <code>%ProgramData%\Kryex\policy.json</code>{" "}
        on Windows, <code>/etc/kryex/policy.json</code> on macOS and Linux.
      </p>
      <pre className="mx-code">{`{
  "license_public_keys": [
    "-----BEGIN PUBLIC KEY-----\\n…\\n-----END PUBLIC KEY-----"
  ]
}`}</pre>
      <p>
        Get the key from your server&apos;s <code>/license/public-key</code>, and list both keys during
        a key rotation. Once pinned, a license from any other server is refused at sign-in with a
        message naming this setting.
      </p>
      <h3>Tamper alerts</h3>
      <p>
        If a license on a device is edited, forged or signed by an untrusted key, Kryex Code stops
        using it and reports it: an email to every active admin of the organization (at most one per
        device and kind per day), a high-severity <strong>License tampering</strong> finding on the
        Security page, and a <code>license.tamper_detected</code> audit event with the device, key id
        and app version. If it wasn&apos;t expected, revoke the device under{" "}
        <strong>Kryex Code → Devices</strong>; the person signs in again on a clean device.
      </p>

      <h2 id="next">Next</h2>
      <div className="docs-role-grid">
        <Link className="docs-role" href="/docs/en/mcp-connectors">
          <h3>Architecture, security &amp; governance</h3>
          <p>How a governed MCP call flows, how tools are tiered and quarantined, and how credentials are sealed per tenant.</p>
        </Link>
        <Link className="docs-role" href="/security">
          <h3>Security</h3>
          <p>The architectural properties behind every governed action, MCP included.</p>
        </Link>
      </div>
    </>
  );
}
