import type { Metadata } from "next";
import Link from "next/link";
import "../product.css";
import "../guide.css";
import GuidePage from "@/components/GuidePage";
import * as I from "@/components/Icons";
import { pageMeta } from "@/lib/seo";

const PATH = "/ai-agent-policy-enforcement";
const DESC =
  "Where an AI coding agent's rules are enforced decides whether they hold. Server-side vs client-side enforcement explained, what each can protect, and six questions to ask any vendor.";

export const metadata: Metadata = pageMeta({
  title: "AI Agent Policy Enforcement: Server-Side vs Client-Side | Kryex",
  description: DESC,
  path: PATH,
  card: "Where AI agent policy is actually enforced.",
  kicker: "Guide",
  type: "article",
});

/* Category guide — names no vendor. Precise about Kryex itself: actions
   that reach shared systems through Kryex Server (databases, MCP tools,
   browser, web research, model calls) are authorized server-side; shell
   commands and file edits run on the developer's machine and are governed
   by the device-side command policy. Facts: docs/en/mcp-connectors,
   docs/en/model-gateway, Kryex Admin code policy. */
export default function Page() {
  return (
    <GuidePage
      path={PATH}
      crumb="AI agent policy enforcement"
      description={DESC}
      icon={I.Shield}
      h1="Where AI agent policy is actually enforced."
      h1Muted="Server-side, on the device — and why it decides whether rules hold."
      lede="Every AI coding agent now ships admin controls. The question that separates them is where those controls are enforced. A rule in a settings file on a developer's laptop can be edited or bypassed on that laptop. A rule checked on a server before the action runs can't."
      updated="2026-10-16"
      why={{
        eyebrow: "The difference",
        h2: "A setting on the laptop is a preference. A check on the server is a control.",
        body: (
          <>
            <p>
              <strong>Client-side enforcement</strong> means the agent reads its rules from
              configuration on the developer&apos;s machine and applies them to itself. It&apos;s
              useful — it stops honest mistakes — but whoever controls the machine controls the rules.
              Several vendors describe their own client-side allowlists as a convenience rather than a
              security boundary.
            </p>
            <p>
              <strong>Server-side enforcement</strong> means the action has to pass through a server
              that holds the credentials and decides, before anything runs, whether this person may do
              this. Edit the laptop all you like: without the server&apos;s yes, the database or tool
              never sees the call.
            </p>
            <p>
              Not everything can be enforced on a server. A shell command runs on the developer&apos;s
              own machine, so it can only be governed there. The practical design is both: put every
              shared system — databases, internal tools, MCP servers, models — behind a server that
              decides, and lock the device policy for what happens locally. That&apos;s how{" "}
              <Link href="/kryex-admin">Kryex</Link> is built.
            </p>
          </>
        ),
      }}
      steps={{
        eyebrow: "What to require",
        h2: "Six requirements for enforcement that holds.",
        items: [
          {
            t: "Keep credentials off the laptop",
            need: "If the developer's machine holds the database password or API token, the agent can always reach the system directly — whatever the policy says.",
            how: "Credentials for governed systems stay encrypted on Kryex Server. The desktop only sends which tool and which arguments, so every call has to go through the server.",
          },
          {
            t: "Decide on the server, before the action runs",
            need: "Logging an action after it ran is evidence, not control.",
            how: "Each database statement, MCP tool call, browser and web action is checked against the person's live grant on Kryex Server first. Default is deny, and calls fail closed if the server can't be reached.",
          },
          {
            t: "Grant per person, per system, per level",
            need: "One switch per tool is too coarse — the same tool can read a record or delete a project.",
            how: "People get READ, WRITE or ADMIN independently on each database and each MCP tool. The agent asks for more in the conversation, and an admin decides.",
          },
          {
            t: "Lock what can only run on the device",
            need: "Shell commands and file edits happen on the developer's machine, so their policy has to be enforced there and kept from drifting.",
            how: "Admins set Allow, Ask or Block per command category — or block shell commands entirely. Ask and Block apply in every mode, Bypass included, and IT can lock the policy on each device, even offline.",
          },
          {
            t: "Re-check when anything changes",
            need: "A decision made yesterday shouldn't hold after access is revoked or a tool changes.",
            how: "A suspension takes effect on the next model call. A tool whose definition changes goes back to quarantine, and tier changes are re-checked on the agent's next turn.",
          },
          {
            t: "Record the decision where it's made",
            need: "The audit trail should come from the component that decided, not from the client that asked.",
            how: "Kryex Server writes every governed decision to a hash-chained, append-only audit log, with arguments stored only as a hash.",
          },
        ],
      }}
      faqs={[
        {
          q: "What is the difference between client-side and server-side policy enforcement for AI agents?",
          a: "Client-side enforcement applies rules from configuration on the developer's machine, so whoever controls that machine can change them. Server-side enforcement routes each action through a server that holds the credentials and decides before the action runs, so editing the laptop can't bypass it.",
        },
        {
          q: "Is a managed settings file enough to govern an AI coding agent?",
          a: "It helps — it stops accidental misuse and sets sensible defaults — but it lives on the device it governs. For databases, internal tools and MCP servers, keep credentials on a server and authorize each call there; use managed device settings for what can only run locally.",
        },
        {
          q: "Can shell commands be enforced on a server?",
          a: "Not directly — a shell command runs on the developer's own machine. They're governed by a device policy, such as Kryex's Allow, Ask or Block per command category, locked on each device. What a server protects is the shared systems those commands might try to reach, by keeping their credentials off the machine.",
        },
        {
          q: "What happens in Kryex if the policy server is unreachable?",
          a: "Governed calls fail closed: with no answer from Kryex Server, the database, MCP tool or browser action doesn't run.",
        },
      ]}
      close={{ h2: "Put the decision where it can't be edited away.", secondary: { href: "/security", label: "How Kryex enforces it" } }}
    />
  );
}
