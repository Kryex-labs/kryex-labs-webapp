import type { Metadata } from "next";
import Link from "next/link";
import "../product.css";
import "../guide.css";
import GuidePage from "@/components/GuidePage";
import * as I from "@/components/Icons";
import { pageMeta } from "@/lib/seo";

const PATH = "/shadow-ai-coding-agents";
const DESC =
  "Developers are already using AI coding agents, often without security knowing. How to replace shadow AI with a sanctioned coding agent that's governed by default and easier to use than going around it.";

export const metadata: Metadata = pageMeta({
  title: "Shadow AI Coding Agents: How to Replace Them with a Governed Agent | Kryex",
  description: DESC,
  path: PATH,
  card: "Shadow AI coding agents, and how to replace them.",
  kicker: "Guide",
  type: "article",
});

/* Framed around offering a sanctioned path — Kryex does not claim to
   discover or block other vendors' agents. Product facts only. */
export default function Page() {
  return (
    <GuidePage
      path={PATH}
      crumb="Shadow AI coding agents"
      description={DESC}
      icon={I.Alert}
      h1="Shadow AI coding agents."
      h1Muted="Why bans fail, and what to give developers instead."
      lede="Developers adopt coding agents because they make them faster. When the approved option is slower or missing, they use personal accounts and local tools security can't see. The durable fix is a sanctioned agent that's governed by default — and good enough that nobody needs to go around it."
      updated="2026-10-16"
      why={{
        eyebrow: "The problem",
        h2: "Banning coding agents creates more shadow AI, not less.",
        body: (
          <>
            <p>
              Coding agents run on the desktop and in the terminal, outside the browser where most
              shadow-IT controls look. They connect to databases and MCP servers with tokens kept in
              local files, and they can run commands with the developer&apos;s own permissions.
            </p>
            <p>
              Blocking them pushes the same work onto personal accounts. The approach that holds is to
              make the governed path the easiest one. These are the six things a sanctioned coding agent
              needs to win developers over without giving up control — and how{" "}
              <Link href="/kryex-code">Kryex Code</Link> and <Link href="/kryex-admin">Kryex Admin</Link> provide them.
            </p>
          </>
        ),
      }}
      steps={{
        eyebrow: "The sanctioned path",
        h2: "Six things a sanctioned coding agent needs.",
        items: [
          {
            t: "As capable as what developers would pick themselves",
            need: "If the approved agent can't do real work, developers will find one that can.",
            how: "Kryex Code plans, edits code, runs commands, drives a browser, delegates to subagents and remembers the project, on the model the developer chooses.",
          },
          {
            t: "Models people actually want, approved by you",
            need: "Model choice is the first reason developers reach for unsanctioned tools.",
            how: "Admins choose which models each person can use, with per-person limits. Developers can request a model from inside the app instead of going elsewhere.",
          },
          {
            t: "Access requested in the flow of work",
            need: "When getting access takes a ticket and a week, people copy credentials instead.",
            how: "When the agent needs more access, it asks in the conversation with a reason. The request lands in one admin inbox, where it can be approved in a click.",
          },
          {
            t: "No credentials on the laptop",
            need: "Shared tokens in local files are the most common shadow-AI leak.",
            how: "Credentials for databases and MCP servers stay encrypted on Kryex Server. The desktop only sends which tool and which arguments.",
          },
          {
            t: "Rolled out and enforced by IT",
            need: "Security needs to know which machines run the agent and under which policy.",
            how: "IT can deploy Kryex Code through MDM — Intune, Jamf or Group Policy — point it at your own Kryex Server, and lock the command policy on devices, even offline.",
          },
          {
            t: "Evidence for every action",
            need: "Visibility is the reason to bring agents in from the shadows.",
            how: "Every governed decision is written to a hash-chained, append-only audit log that admins can follow live and export.",
          },
        ],
      }}
      faqs={[
        {
          q: "What is shadow AI in software development?",
          a: "Shadow AI in software development is the use of AI coding assistants and agents that the security team hasn't approved or can't see — often through personal accounts, with credentials kept in local files.",
        },
        {
          q: "Should companies ban AI coding agents?",
          a: "Bans tend to push the same usage onto personal accounts and unapproved tools, with less visibility. A more durable approach is to provide a sanctioned coding agent that's governed by default and easy enough that developers prefer it.",
        },
        {
          q: "How do you give developers an AI coding agent safely?",
          a: "Choose one that enforces access on a server rather than on the laptop, keeps credentials off developer machines, lets IT control models and command policy, and records every governed action. Kryex is built for this.",
        },
        {
          q: "Does Kryex detect other AI coding tools on a developer's machine?",
          a: "No. Kryex gives your organization a sanctioned, governed coding agent and a console to control it; it doesn't scan machines for other tools.",
        },
      ]}
      close={{ h2: "Give developers an agent security can approve.", secondary: { href: "/kryex-code", label: "Meet Kryex Code" } }}
    />
  );
}
