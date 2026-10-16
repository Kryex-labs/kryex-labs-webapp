import Link from "next/link";

/* Facts: docs/en/mcp-connectors (discovery, SHA-256 schema hash, AI tier
   suggestion + keyword floor, quarantine, re-quarantine on hash change,
   per-person per-tool grants, audit with argument hashes). No invented
   incidents or numbers. */
export default function Post() {
  return (
    <>
      <p className="bl-lead">
        An MCP server is a list of tools an AI agent can call — read an issue, open a pull request,
        query a table, delete a branch. When an admin approves one of those tools, they&apos;re
        approving what that tool does <em>today</em>. The awkward question is what happens to that
        approval tomorrow, when the server&apos;s maintainer ships a new version.
      </p>

      <h2 id="the-gap">The gap nobody reviews</h2>
      <p>
        MCP servers change the way any dependency changes: new parameters, renamed tools, broader
        behaviour behind the same name. A tool that once took a single issue ID might start accepting a
        query that touches every issue in a project. Nothing about the tool&apos;s name tells you that
        happened.
      </p>
      <p>
        In most setups the agent simply sees the new definition on its next connection and carries on.
        The security review happened once, against a definition that no longer exists. That&apos;s not a
        hypothetical failure of any one product — it&apos;s what &ldquo;approve once&rdquo; means when
        the thing you approved can change underneath you.
      </p>

      <h2 id="what-approval-means">What an approval actually covers</h2>
      <p>
        We treat an approval as a decision about a specific definition: this tool, with this input
        schema, at this risk tier, for these people. If any of that changes, the decision should be made
        again by a person — not inherited silently. That principle drives three pieces of how Kryex
        handles MCP.
      </p>

      <h2 id="fingerprinting">Fingerprinting every tool</h2>
      <p>
        When an admin registers an MCP server in Kryex Admin, Kryex reads the server&apos;s tool list
        and stores a SHA-256 hash of each tool&apos;s input schema alongside it. Nothing is usable yet:
        every discovered tool starts in quarantine. The hash is the fingerprint of exactly what the admin
        is about to review.
      </p>

      <h2 id="tiers">Tiers, and a floor the AI can&apos;t lower</h2>
      <p>
        A server can expose dozens of tools, so Kryex helps sort them. An AI suggests a tier for each
        tool — READ, WRITE or ADMIN. On its own, that would be a weak control: a model can be wrong,
        and a tool can be described to sound more harmless than it is.
      </p>
      <p>
        So the suggestion sits on top of a deterministic floor. Keywords set a minimum: a tool that signals
        deleting, executing, running or SQL starts at ADMIN; one that creates, updates, adds or
        sends starts at WRITE. The final tier is the higher of the two. The AI can raise a tool&apos;s risk;
        it can never lower it below the floor. Then an admin decides, and only approved tools become
        callable — granted per person, per tool, at READ, WRITE or ADMIN.
      </p>

      <h2 id="when-it-changes">When the fingerprint changes</h2>
      <p>
        Every later discovery compares each tool&apos;s schema hash with the one that was approved. If
        it differs, the tool goes straight back to quarantine, for everyone, until an admin looks at the
        new definition and approves it again. Unchanged tools keep working; only the changed one stops.
      </p>
      <p>
        The agent doesn&apos;t need to know any of this. Calls go through Kryex Server, which holds the
        server&apos;s credentials and checks the person&apos;s grant before each call — so a quarantined
        tool simply isn&apos;t available, whatever the agent tries. Each decision is written to the
        hash-chained audit log, with the call&apos;s arguments stored only as a hash.
      </p>

      <h2 id="takeaways">What to ask of any MCP setup</h2>
      <ul>
        <li><strong>Is an approval tied to a specific tool definition</strong>, or just to a name?</li>
        <li><strong>What happens when that definition changes</strong> — does the tool keep working, or come back for review?</li>
        <li><strong>Can automated risk scoring only raise risk</strong>, or can it talk a dangerous tool down?</li>
        <li><strong>Where are the server&apos;s credentials</strong> — on the laptop, or behind something that decides?</li>
      </ul>
      <p>
        We wrote up the full design in{" "}
        <Link href="/docs/en/mcp-connectors">MCP Connectors: Architecture, Security &amp; Governance</Link>,
        and the controls checklist in <Link href="/mcp-server-security">Securing MCP servers in the enterprise</Link>.
      </p>
    </>
  );
}
