import type { Metadata } from "next";
import Link from "next/link";
import "../product.css";
import "../guide.css";
import GuidePage from "@/components/GuidePage";
import * as I from "@/components/Icons";
import { pageMeta } from "@/lib/seo";

const PATH = "/mcp-server-security";
const DESC =
  "How to secure MCP servers in the enterprise: keep credentials off laptops, approve every tool before use, grant access per person and per tool, catch tools that change, and audit every call.";

export const metadata: Metadata = pageMeta({
  title: "MCP Server Security: How to Govern MCP Tools in the Enterprise | Kryex",
  description: DESC,
  path: PATH,
  card: "Securing MCP servers in the enterprise.",
  kicker: "Guide",
  type: "article",
});

/* Product facts only — from the MCP connectors architecture doc
   (docs/en/mcp-connectors) and the console's MCP Servers / Connectors
   pages. */
export default function Page() {
  return (
    <GuidePage
      path={PATH}
      crumb="MCP server security"
      description={DESC}
      icon={I.Shield}
      h1="Securing MCP servers in the enterprise."
      h1Muted="Six controls, and how Kryex applies them."
      lede="The Model Context Protocol lets coding agents reach issue trackers, code hosts, wikis and internal services. Each MCP server is a new path into your systems — so it needs an owner, scoped access, approval before use and an audit trail."
      updated="2026-10-16"
      why={{
        eyebrow: "The risk",
        h2: "MCP servers are usually governed by no one.",
        body: (
          <>
            <p>
              In most setups, a developer adds an MCP server to a local config file, pastes in a token,
              and the agent can call every tool that server exposes — with that person&apos;s full
              permissions, and without security ever seeing it. Tools can also change upstream after
              they were first reviewed.
            </p>
            <p>
              Securing MCP means moving that decision from each laptop to one governed place. Here are
              the six controls that matter, with how <Link href="/kryex-admin">Kryex Admin</Link> applies
              each one. The full design is in the <Link href="/docs/en/mcp-connectors">MCP connectors architecture</Link>.
            </p>
          </>
        ),
      }}
      steps={{
        eyebrow: "Controls",
        h2: "Six controls for securing MCP servers.",
        items: [
          {
            t: "Register servers centrally, not on laptops",
            need: "Every MCP server should have an owner and live in one registry, so security knows what exists and can revoke it in one place.",
            how: "Admins register organization MCP servers once in Kryex Admin. Every MCP call runs from Kryex Server; the desktop only sends which tool and which arguments.",
          },
          {
            t: "Keep credentials off developer machines",
            need: "Tokens in local config files leak, outlive the person who created them and can't be rotated centrally.",
            how: "Credentials are encrypted per organization on Kryex Server, bound to the organization's ID, and no API ever returns a stored secret.",
          },
          {
            t: "Approve every tool before anyone can use it",
            need: "A server can expose dozens of tools, from reading an issue to deleting a repository. Each needs a risk decision.",
            how: "Discovered tools start quarantined. An AI suggests a READ, WRITE or ADMIN tier, a keyword-based floor stops it understating risk, and an admin approves.",
          },
          {
            t: "Grant access per person, per tool",
            need: "Access to a server shouldn't mean access to every tool on it.",
            how: "READ, WRITE and ADMIN are granted independently per user and per tool. Default is deny, and \"Requires approval\" holds a call until an admin approves exactly that call.",
          },
          {
            t: "Catch tools that change after approval",
            need: "An approved tool whose definition changes upstream is no longer the tool that was reviewed.",
            how: "Kryex stores a hash of each tool's input schema. If it changes, the tool goes back to quarantine until it's re-approved.",
          },
          {
            t: "Audit every call",
            need: "Incident response needs to know who called which tool, when, and what was decided.",
            how: "Every decision is written to a hash-chained, append-only audit log, with arguments stored only as a hash.",
          },
        ],
      }}
      faqs={[
        {
          q: "What are the main security risks of MCP servers?",
          a: "The main risks are servers added without review, credentials stored on developer machines, tools with broader permissions than the task needs, tools whose behaviour changes after they were approved, and calls nobody can audit afterwards.",
        },
        {
          q: "How do you govern MCP tools in an enterprise?",
          a: "Register servers centrally, keep their credentials on a server rather than laptops, approve each tool with a risk tier before use, grant access per person and per tool, re-review tools that change, and log every call. Kryex Admin does all six.",
        },
        {
          q: "Can I block a single tool on an MCP server?",
          a: "Yes. In Kryex, access is granted per tool, so a person can use some tools on a server and not others. For personal connectors, admins can turn a connector off for the organization or block individual tools.",
        },
        {
          q: "What happens if an MCP tool changes after it was approved?",
          a: "In Kryex, each tool's input schema is hashed at discovery. When a later discovery finds a different hash, the tool is quarantined again and can't be used until an admin re-approves it.",
        },
      ]}
      close={{ h2: "Bring every MCP server under one policy.", secondary: { href: "/docs/en/connect-mcp", label: "How to connect an MCP server" } }}
    />
  );
}
