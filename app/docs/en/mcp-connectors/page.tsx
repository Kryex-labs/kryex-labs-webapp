import type { Metadata } from "next";
import Link from "next/link";
import "../../../mcp-docs.css";
import * as I from "@/components/Icons";
import DocsPageHead from "@/components/DocsPageHead";
import { McpCallFlow, McpTierCanvas, McpDrift, McpEnvelope } from "@/components/mcp/McpFigures";

export const metadata: Metadata = {
  title: "MCP Connectors: Architecture, Security & Governance — Kryex Docs",
  description:
    "How Kryex governs MCP: credentials held server-side, human-approved tool tiers with a safety floor, per-person per-tool grants, drift quarantine, tenant-sealed encryption, and a tamper-evident audit trail.",
  alternates: { canonical: "https://www.kryexlabs.com/docs/en/mcp-connectors" },
};

/* Source: Kryex MCP Connectors — Architecture, Security & Governance
   (13 Oct 2026). Every claim maps to shipped behaviour; known limits are
   listed at the end, as in the source. Two deliberate edits for a public
   page: the server side is called Kryex Server (the site-wide name), and
   implementation identifiers that only help map the system (database
   role names, lock mechanisms, internal endpoint paths) are summarized
   as the guarantee they provide. */

export default function McpConnectors() {
  return (
    <>
      <DocsPageHead
        icon={I.Server}
        kicker="Connectors"
        title="MCP, governed from the server."
        lede="Kryex Code reaches issue trackers, code hosts, wikis and internal services through the Model Context Protocol. Credentials stay on the server, no tool is usable until a human approves it, and every call is checked per person, per tool, and recorded."
      />

      <h2 id="summary">Why Kryex does MCP differently</h2>
      <p>
        An MCP server exposes <em>tools</em> (for example <code>searchJiraIssues</code> or{" "}
        <code>create_repository</code>) that an agent can call. The common way to use MCP is to put
        each server&apos;s URL and credentials into a config file on every developer&apos;s laptop.
        That puts tokens on endpoints, gives every tool to every user, and leaves no central record.
        Kryex is built the other way around.
      </p>
      <ul>
        <li><strong>Credentials never sit on developer machines.</strong> Every MCP call runs from Kryex Server. Credentials are encrypted per tenant and held server-side; the desktop agent only sends which tool and which arguments.</li>
        <li><strong>No tool is usable until a human approves it.</strong> Kryex discovers a server&apos;s tools, an AI proposes READ / WRITE / ADMIN tiers, and an admin confirms them. The AI can only propose a higher tier than a fixed safety floor, never a lower one. If a tool&apos;s definition changes later, it goes back to quarantine automatically.</li>
        <li><strong>Least privilege per person, per tool.</strong> Nobody has access by default. Admins grant READ, WRITE and ADMIN independently, per user and per tool. Any tool can be set to require approval, which holds every call until an admin approves it.</li>
        <li><strong>Two connection models, one governance plane.</strong> Shared organization servers use one service identity; personal connectors use each person&apos;s own account. Both are controlled from the same admin console and recorded in the same tamper-evident audit log.</li>
        <li><strong>Standards-based sign-in.</strong> For modern MCP servers (Atlassian, Linear, Sentry, Notion…), Kryex finds the server&apos;s own sign-in and registers itself automatically (OAuth 2.1 with RFC 9728, 8414 and 7591). Enterprises can also use their own OAuth apps or any custom OAuth provider.</li>
        <li><strong>Self-diagnosing.</strong> Kryex classifies failures, tells the right person the right fix, refreshes and retries before blaming a sign-in, and opens incidents for systemic problems.</li>
      </ul>
      <div className="docs-callout">
        <I.Server className="ico" />
        <p>
          <strong>Kryex Server</strong> is the server side of Kryex: it holds credentials, enforces
          policy, executes MCP calls and writes the audit log. It&apos;s hosted by Kryex Labs, or runs
          inside your own infrastructure in a self-hosted deployment.
        </p>
      </div>

      <h2 id="terms">Terms</h2>
      <div className="docs-table-wrap">
        <table className="docs-table mx-wrap">
          <thead><tr><th>Term</th><th>Meaning</th></tr></thead>
          <tbody>
            <tr><td>MCP server</td><td>A service that exposes tools over the Model Context Protocol (JSON-RPC 2.0 over Streamable HTTP, protocol 2025-06-18).</td></tr>
            <tr><td>Tool</td><td>One callable operation on an MCP server, with a name, description and input schema.</td></tr>
            <tr><td>Tier</td><td>A tool&apos;s risk class: <strong>READ</strong> (only reads), <strong>WRITE</strong> (creates or changes), <strong>ADMIN</strong> (deletes or high impact).</td></tr>
            <tr><td>Organization MCP server</td><td>A server an org admin registers once with an org-owned credential, shared by the people the admin grants.</td></tr>
            <tr><td>Personal connector</td><td>A catalog service each person connects with their own account. Calls run as that person.</td></tr>
            <tr><td>Admin console</td><td>The web console for org admins (Governance) and platform admins.</td></tr>
            <tr><td>Manifest</td><td>The per-user list of connections and tools the agent may use, built by Kryex Server.</td></tr>
          </tbody>
        </table>
      </div>

      <h2 id="two-models">Two connection models</h2>
      <p>
        Both can exist for the same service at the same time, and they&apos;re independent. Use an
        organization server when one shared credential should serve everyone under Kryex&apos;s
        per-tool grants; use a personal connector when actions should be attributable to each
        person.
      </p>
      <div className="mx-models">
        <div className="mx-model">
          <span className="mx-model-k">Organization MCP server</span>
          <span className="mx-model-t">One org credential, granted per tool</span>
          <dl>
            <div><dt>Set up by</dt><dd>An org admin, in Governance → MCP Servers</dd></div>
            <div><dt>Identity seen</dt><dd>One org-owned credential (API key or header, or one admin&apos;s OAuth sign-in)</dd></div>
            <div><dt>Who can use it</dt><dd>Only people the admin grants, per tool, per tier</dd></div>
            <div><dt>User sign-in</dt><dd>None. Users never see or hold the credential</dd></div>
            <div><dt>Limits a call</dt><dd>Kryex grant (tier), approval hold, and the credential&apos;s own rights</dd></div>
            <div><dt>Typical use</dt><dd>Internal services, shared service accounts, read-only data sources</dd></div>
          </dl>
        </div>
        <div className="mx-model">
          <span className="mx-model-k">Personal connector</span>
          <span className="mx-model-t">Each person, as themselves</span>
          <dl>
            <div><dt>Set up by</dt><dd>Published in the connector catalog; each person connects in Kryex Code</dd></div>
            <div><dt>Identity seen</dt><dd>Each person&apos;s own account</dd></div>
            <div><dt>Who can use it</dt><dd>Anyone in the org, unless the org turns it off or blocks tools</dd></div>
            <div><dt>User sign-in</dt><dd>Once, in their own browser</dd></div>
            <div><dt>Limits a call</dt><dd>The person&apos;s own permissions at the service, plus the org&apos;s tool block list</dd></div>
            <div><dt>Typical use</dt><dd>Code hosts, trackers and wikis where actions should be attributable to the person</dd></div>
          </dl>
        </div>
      </div>

      <h2 id="call-flow">How one call flows</h2>
      <p>
        For an <strong>organization server</strong>, the agent sends the connection, tool,
        arguments and session with the user&apos;s license token. Kryex Server finds the connection
        in the caller&apos;s own organization only, refuses quarantined tools, checks the grant
        (default deny; a grant below the tool&apos;s tier is denied; &ldquo;requires approval&rdquo;
        holds the call), then decrypts the org credential server-side, calls the tool, redacts
        credential values from the response and applies the size cap. A{" "}
        <code>tool.decision</code> audit event records the decision, tier, capability, an argument
        hash, latency and outcome.
      </p>
      <McpCallFlow />
      <p>
        For a <strong>personal connector</strong>, the connector must be published and not turned
        off by the org; the user must have connected it (their token is refreshed if it&apos;s about
        to expire); for GitHub Apps, Kryex checks the app is installed on their account; and the
        tool must exist and not be blocked by the org. The call then runs with the user&apos;s own
        token. If the provider rejects it, Kryex refreshes once and retries before deciding what
        went wrong. A <code>connector.call</code> event is written, allowed or denied.
      </p>

      <h2 id="tool-governance">Discovery, tiering and quarantine</h2>
      <p>
        When an admin registers a server, Kryex calls <code>tools/list</code> (following
        pagination) and records each tool&apos;s name, description and a{" "}
        <strong>SHA-256 hash of its input schema</strong>. Discovery can be dry-run first, which
        writes nothing, and re-run later with <strong>Refresh discovery</strong>.
      </p>
      <p>
        Servers can expose hundreds of tools, so Kryex proposes each tool&apos;s tier. Nothing is
        trusted blindly:
      </p>
      <div className="docs-steps">
        <div className="docs-step">
          <span className="docs-step-n">1</span>
          <div className="docs-step-body">
            <h3>A deterministic floor</h3>
            <p>
              A keyword rule assigns a minimum tier from the tool&apos;s name and description.
              ADMIN: delete, drop, remove, destroy, truncate, admin, exec, execute, run, eval, shell,
              command, grant, revoke, permission, sudo, query, sql. WRITE: create, update, write,
              edit, modify, set, add, insert, upload, publish, send, post, put, rename. Everything
              else: READ.
            </p>
          </div>
        </div>
        <div className="docs-step">
          <span className="docs-step-n">2</span>
          <div className="docs-step-body">
            <h3>An AI suggestion that can only raise risk</h3>
            <p>
              A model the admin chooses suggests a tier with a one-line reason. The final suggestion
              is the higher of the AI&apos;s tier and the floor. The tool definition is passed to the
              model as untrusted, length-capped data, so a malicious description can&apos;t instruct
              the classifier. With no model, or on any model error, the floor decides alone, and the
              console says so.
            </p>
          </div>
        </div>
        <div className="docs-step">
          <span className="docs-step-n">3</span>
          <div className="docs-step-body">
            <h3>An admin decision</h3>
            <p>
              Suggestions appear on a canvas with READ / WRITE / ADMIN columns, bulk moves and
              per-tool overrides. <strong>Every tool starts quarantined</strong> and becomes usable
              only when an admin registers or approves it at a tier.
            </p>
          </div>
        </div>
      </div>
      <McpTierCanvas />
      <p>
        Only <strong>active</strong> (approved) tools appear in any user&apos;s manifest, and the
        gateway refuses non-active tools on every call. If a later discovery finds that a tool&apos;s
        input schema changed, the tool is <strong>re-quarantined</strong> until an admin re-approves
        it. A server can&apos;t silently change what an approved tool does.
      </p>
      <McpDrift />

      <h2 id="access">Access: per person, per tool, per tier</h2>
      <ul>
        <li><strong>Default deny.</strong> With no grant, there is no access.</li>
        <li><strong>Per user, per tool.</strong> READ, WRITE and ADMIN are independent: WRITE does not include READ. Kryex Server derives the capability from the tool&apos;s current tier, never from the client.</li>
        <li><strong>No whole-connection grants.</strong> For MCP servers, access is always per tool, by design.</li>
        <li><strong>Requires approval.</strong> Per tool, per user: every call is held, an admin approves or declines it, and on approval Kryex runs the original call. Identical repeated requests are de-duplicated.</li>
        <li><strong>Changing a tier.</strong> Existing grants are re-checked against the new tier on the agent&apos;s next turn. A READ grant no longer covers a tool moved to WRITE.</li>
        <li><strong>Disable and delete.</strong> Disable turns the whole server off for everyone at once. Delete revokes every grant (kept, marked revoked, for the audit trail) and removes the server&apos;s tools and stored credentials.</li>
      </ul>
      <p>
        The shared credential itself is decrypted only inside Kryex Server at call time; no API
        returns it to a browser or to the desktop. OAuth sign-ins use authorization code + PKCE (S256)
        with a single-use, 15-minute state, are exchanged server-side and stored encrypted, and are
        refreshed only when close to expiry, one refresh at a time across servers. If refreshing
        fails, the server is marked <em>reauth required</em>: the admin sees{" "}
        <strong>Reconnect sign-in</strong>, and the agent tells the user an admin must reconnect it.
      </p>

      <h2 id="personal-connectors">Personal connectors</h2>
      <p>
        Personal connectors come from a curated <strong>connector catalog</strong>. A platform
        admin defines each one: name, logo and copy, the MCP endpoint, how people sign in, an
        optional install step (GitHub Apps), help text shown when sign-in fails, setup steps each
        org&apos;s admin must do at the provider, and tool tiers. Connectors are invisible drafts
        until published. On the hosted service the platform admin is Kryex Labs; in a self-hosted
        or air-gapped deployment it&apos;s your own administrator.
      </p>
      <p>
        Org admins (Governance → Connectors) can <strong>allow or turn off</strong> a connector for
        the whole org, <strong>block individual tools</strong> by tier, follow the provider-side
        setup checklist, and plug in a <strong>company sign-in app</strong> so their people sign in
        through the company&apos;s own OAuth app. The on/off switch and the block list are enforced
        server-side on every call.
      </p>
      <p>
        On top of the org-wide rules, each connector has a <strong>People</strong> panel: who
        signed in, which account they used (for example their GitHub username), and when they last
        used it. An org admin can <strong>revoke</strong> one person&apos;s sign-in (it&apos;s revoked
        at the provider too), <strong>turn the connector off</strong> for just that person, or{" "}
        <strong>block single tools</strong> for them. When the org&apos;s rules and the person&apos;s
        rules disagree, the stricter one wins, and the person is told an admin blocked the tool for
        their account. See{" "}
        <Link href="/docs/en/connect-mcp#personal-connectors">managing people on a connector</Link>.
      </p>
      <p>
        When someone leaves, the platform admin can act on their whole account: suspend it, revoke
        access (which signs out every machine and removes every connector sign-in, revoking it at
        the provider where supported), block it, or delete it permanently. See{" "}
        <Link href="/docs/en/connect-mcp#account-actions">account actions</Link>.
      </p>
      <p>
        Each person&apos;s token is encrypted with their organization&apos;s key, stored per person
        and connector, read only for that person&apos;s own calls, and <strong>never shared</strong>.
        Disconnect deletes the token and revokes it at the provider where the provider supports it.
        In Kryex Code, people connect from <strong>Settings → Connectors</strong>; their system
        browser opens the provider&apos;s own consent page, and the agent then sees the service as an{" "}
        <code>@slug</code> connection.
      </p>

      <h2 id="agent-side">Controls in Kryex Code</h2>
      <p>
        The agent gets three fixed tools (<code>list_governed_connections</code>,{" "}
        <code>call_mcp_tool</code>, <code>query_database</code>) however many servers exist;
        connections and tools are described to it from the server-built manifest. Whether it asks
        before a call depends on the permission mode:
      </p>
      <div className="docs-table-wrap">
        <table className="docs-table mx-wrap">
          <thead><tr><th>Mode</th><th>Behaviour for MCP tools</th></tr></thead>
          <tbody>
            <tr><td>Manual / Plan</td><td>Asks before every MCP call</td></tr>
            <tr><td>Accept edits</td><td>Asks before every MCP call</td></tr>
            <tr><td>Auto</td><td>READ tools run without asking. WRITE, ADMIN and unknown tiers always ask</td></tr>
            <tr><td>Bypass</td><td>Never asks (the user&apos;s explicit choice)</td></tr>
          </tbody>
        </table>
      </div>
      <p>
        The tier used for that decision comes from the server manifest, never from the model; the
        desktop overwrites any tier the model tries to supply. The prompt is a convenience layer
        only: Kryex Server enforces grants on every call regardless, so a modified client gains
        nothing. If Kryex Server is unreachable, calls fail closed.
      </p>

      <h2 id="sign-in">Sign-in methods</h2>
      <div className="docs-table-wrap">
        <table className="docs-table mx-wrap">
          <thead><tr><th>Method</th><th>How it works</th><th>When to use</th></tr></thead>
          <tbody>
            <tr><td>Automatic (MCP sign-in)</td><td>Kryex reads the server&apos;s Protected Resource Metadata (RFC 9728) and its authorization server&apos;s metadata (RFC 8414), registers itself once (RFC 7591), and signs in with PKCE S256 plus the RFC 8707 resource indicator when published.</td><td>Atlassian, Linear, Sentry, Notion and any modern MCP server with its own sign-in. Required when a server only accepts tokens it issued itself.</td></tr>
            <tr><td>Built-in provider</td><td>A registered app with GitHub, Atlassian, Google, Slack, Notion or Figma, or the org&apos;s own client.</td><td>Classic provider APIs, and GitHub (a GitHub App, with an install step).</td></tr>
            <tr><td>Custom OAuth</td><td>Any authorize URL and token URL (plus an optional revocation URL), client ID and secret. Token and revocation URLs are SSRF-checked.</td><td>Self-hosted GitLab, Jira Data Center, in-house SSO.</td></tr>
            <tr><td>Company app</td><td>The org&apos;s own client ID and secret, sealed with the org&apos;s key, used for its people.</td><td>Enterprises that want their own app on the consent screen.</td></tr>
            <tr><td>Static headers</td><td>An API key or bearer token entered once, encrypted.</td><td>Organization servers that use API keys.</td></tr>
          </tbody>
        </table>
      </div>

      <h2 id="security-controls">Security controls</h2>
      <h3>Credential custody</h3>
      <p>
        Envelope encryption with AES-GCM. Each organization has its own randomly generated 256-bit
        data key, wrapped by a master key held in the deployment&apos;s secret store. Every secret is
        encrypted with its organization&apos;s key, with the organization ID bound as associated data,
        so a ciphertext copied into another tenant cannot be decrypted. Platform-level secrets (the
        built-in provider apps, catalog clients, automatic registrations) use a separate platform
        key. No API returns a stored secret, and the database schema that holds them isn&apos;t
        readable by any public API role at all.
      </p>
      <McpEnvelope />
      <h3>Server-side execution and network safety</h3>
      <ul>
        <li><strong>Server-side only.</strong> MCP calls run only in Kryex Server. The desktop never receives credentials, and the manifest carries none.</li>
        <li><strong>SSRF guard.</strong> The hostname is resolved on every call and each address is checked: private, loopback, link-local, reserved, multicast and the cloud-metadata address are blocked, and failed lookups are refused. Re-resolving each time defeats DNS rebinding.</li>
        <li><strong>Redirects.</strong> Only method-preserving redirects (307/308) to the same origin are followed, each hop re-checked, at most three. Credentials never leave the registered origin.</li>
        <li><strong>HTTPS by default.</strong> Plain HTTP must be enabled per server and never unblocks private addresses on the shared cloud. Self-hosted deployments inside a customer network can opt in to private addresses with a deployment flag.</li>
        <li><strong>No shared cookies.</strong> Nothing carries over between tenants; authentication is attached per call.</li>
        <li><strong>Limits.</strong> At most 4 concurrent calls per server per process, and a 30-second call timeout.</li>
        <li><strong>Response handling.</strong> Every stored credential value is redacted (<code>[REDACTED]</code>) before a response reaches the agent or the audit log, and responses are capped at 200,000 characters.</li>
      </ul>
      <h3>OAuth hardening and tenant isolation</h3>
      <p>
        Authorization code + PKCE S256 with a single-use state that expires after 15 minutes;
        exchanges are server-side only with redirects refused; refreshes are serialized, which is
        safe for providers that rotate refresh tokens; and discovery refuses sign-in servers that
        don&apos;t support S256. Every admin action resolves the organization from the
        authenticated admin, never from client input, and agent calls resolve connections only
        within the caller&apos;s own organization.
      </p>
      <h3>License integrity</h3>
      <p>
        The license is an RS256 token signed by Kryex Server, bound to the user and device, valid
        for 24 hours, and re-checked live on every governed call. Kryex Code verifies the signature
        itself before trusting any claim locally, and keys carry an id so they can be rotated
        without signing anyone out. Self-hosted deployments pin their own server&apos;s key, after
        which the desktop accepts licenses from that server only. An edited, forged or untrusted
        license is refused and reported: to the audit log, the console&apos;s Security page, and the
        organization&apos;s admins by email. See{" "}
        <Link href="/docs/en/connect-mcp#device-licenses">pinning your server&apos;s key</Link>.
      </p>

      <h2 id="reliability">Reliability and self-diagnosis</h2>
      <p>
        Kryex classifies every failed connector call and gives the agent an exact instruction. The
        agent never handles credentials, and &ldquo;reconnect&rdquo; is advised only when it will
        actually help.
      </p>
      <div className="docs-table-wrap">
        <table className="docs-table mx-wrap">
          <thead><tr><th>What happens</th><th>What Kryex does</th></tr></thead>
          <tbody>
            <tr><td>The provider rejects a token that expired or was dropped early</td><td>Refreshes once and retries. The user never notices</td></tr>
            <tr><td>The refresh itself fails (access revoked)</td><td>Marks the sign-in for reconnect and tells the user to reconnect</td></tr>
            <tr><td>The provider rejects a sign-in it just issued</td><td>Tells the user it isn&apos;t their account and reconnecting won&apos;t help; keeps the sign-in and opens an incident for Kryex staff</td></tr>
            <tr><td>403 from the provider</td><td>Explains it&apos;s a provider-side permission, not Kryex, and not to retry</td></tr>
            <tr><td>429</td><td>Tells the agent to wait before retrying</td></tr>
            <tr><td>5xx or unreachable</td><td>Says it&apos;s temporary; opens an incident after repeated failures and resolves it on recovery</td></tr>
            <tr><td>404 at the MCP address</td><td>Says the connector may need updating, and opens an incident</td></tr>
            <tr><td>An organization server&apos;s shared sign-in fails</td><td>Tells the user an admin must reconnect it</td></tr>
          </tbody>
        </table>
      </div>
      <p>
        Every published connector is also checked automatically every 6 hours; a failed check opens
        an incident that resolves itself when the check passes. A 7-day sign-in funnel (started vs
        finished) shows when people are blocked at the provider.
      </p>

      <h2 id="audit">Audit and evidence</h2>
      <p>
        Each event stores a hash of the previous event&apos;s hash plus its own kind, actor and
        payload, chained per agent session (or per organization for admin events). The table is
        append-only, enforced by the database itself, which refuses every update, delete and
        truncate. Tool arguments are never stored in clear: decisions record an argument hash, plus
        tool, tier, capability, decision, reason, outcome and latency.
      </p>
      <p>
        Every event is recorded under its organization and visible on that org&apos;s{" "}
        <strong>Audit log</strong> page, filterable by tool calls, grants, connections, approvals, MCP
        servers and connectors; by actor (agent, admin, user); by outcome, team and user. Events
        include server lifecycle (<code>mcp_connection.created</code>,{" "}
        <code>.discovery_run</code>, <code>.tiers_finalized</code>, <code>.deleted</code>), tool
        approvals and grants (<code>mcp_tool.approved</code>, <code>grant.created</code>,{" "}
        <code>grant.revoked</code>, <code>approval.decided</code>), agent decisions (
        <code>tool.decision</code>), personal connectors (<code>connector.connected</code>,{" "}
        <code>connector.call</code>, <code>connector.policy_updated</code>), groups and tool policy,
        and sign-in and device events including <code>license.tamper_detected</code>.
      </p>

      <h2 id="different">What makes Kryex different</h2>
      <div className="docs-role-grid">
        <div className="docs-role"><h3>Central custody, not laptop configs</h3><p>MCP credentials live encrypted in Kryex Server, separated per tenant. Revoking access never means touching a machine.</p></div>
        <div className="docs-role"><h3>Human-approved, AI-assisted governance</h3><p>AI sorts hundreds of tools; a deterministic floor stops it understating risk; nothing runs until an admin approves.</p></div>
        <div className="docs-role"><h3>Drift protection</h3><p>A tool whose definition changes is pulled from use until it&apos;s re-approved.</p></div>
        <div className="docs-role"><h3>Least privilege at tool granularity</h3><p>READ / WRITE / ADMIN per person per tool, default deny, and approval holds that replay the exact call.</p></div>
        <div className="docs-role"><h3>Both identity models, one control plane</h3><p>Shared org credentials where that fits, personal identity where accountability matters, one console and one audit trail.</p></div>
        <div className="docs-role"><h3>Defence in depth on the agent</h3><p>The desktop asks before WRITE and ADMIN actions from server-assigned tiers, and the server enforces grants independently.</p></div>
      </div>

      <h2 id="known-limits">Known limits</h2>
      <p>As of 13 October 2026:</p>
      <div className="docs-table-wrap">
        <table className="docs-table mx-wrap">
          <thead><tr><th>Area</th><th>Current state</th></tr></thead>
          <tbody>
            <tr><td>Master key</td><td>Held in the deployment&apos;s secret store. A pluggable key-provider interface exists; a cloud KMS/HSM provider isn&apos;t implemented yet.</td></tr>
            <tr><td>Rotating static header credentials</td><td>Headers can&apos;t be edited in place. Re-register the server to rotate them.</td></tr>
            <tr><td>Tools removed upstream</td><td>Tools that disappear from a server&apos;s tool list aren&apos;t automatically retired.</td></tr>
            <tr><td>Personal-connector tiers</td><td>Tiers drive the agent&apos;s approval prompts; they aren&apos;t a server-side permission. Access is the person&apos;s own provider permissions, plus the org&apos;s tool block list and any tools an admin blocked for that person.</td></tr>
            <tr><td>Audit verification</td><td>Hashes are stored and shown, but the console has no one-click chain-verification tool yet.</td></tr>
            <tr><td>Audit retention on tenant deletion</td><td>Audit history can&apos;t be deleted, so deleting an organization with audit history is refused. Offboarding a tenant is a deliberate, recorded operation.</td></tr>
            <tr><td>Private-network servers on the shared cloud</td><td>Blocked by design. Available in self-hosted deployments via a deployment flag.</td></tr>
            <tr><td>Provider-side allowlists</td><td>Some providers (e.g. Atlassian) require each customer org to allow Kryex&apos;s sign-in address once. Kryex shows this to org admins as a checklist.</td></tr>
          </tbody>
        </table>
      </div>

      <h2 id="standards">Standards used</h2>
      <ul>
        <li>Model Context Protocol, Streamable HTTP transport, protocol version 2025-06-18 (JSON-RPC 2.0)</li>
        <li>OAuth 2.1 authorization code with PKCE (S256)</li>
        <li>RFC 9728 (Protected Resource Metadata), RFC 8414 (Authorization Server Metadata) and OpenID discovery</li>
        <li>RFC 7591 (Dynamic Client Registration), RFC 8707 (Resource Indicators), RFC 7009 (Token Revocation), RFC 6750 (Bearer tokens)</li>
        <li>AES-GCM envelope encryption with per-tenant data keys and associated data</li>
      </ul>

      <h2 id="next">Next</h2>
      <div className="docs-role-grid">
        <Link className="docs-role" href="/docs/en/connect-mcp">
          <h3>How to connect an MCP server</h3>
          <p>Step-by-step setup for org admins, platform admins and developers, with provider recipes and troubleshooting.</p>
        </Link>
        <Link className="docs-role" href="/docs/en/grants-identity">
          <h3>Grants &amp; Identity</h3>
          <p>The grant model every connection, MCP included, is built on.</p>
        </Link>
      </div>
    </>
  );
}
