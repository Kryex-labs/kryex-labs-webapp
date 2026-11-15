/* ═══════════════════════════════════════════════════════════════════════
   The questions people (and AI assistants) ask about Kryex, answered once.
   Feeds the /faq page, its FAQPage schema, and /llms-full.txt, so every
   surface says the same thing. Each answer leads with the direct answer
   in its first sentence — that's the line search snippets and AI answers
   quote. Facts only from the shipping product and the user-approved
   positioning (free models: families only, no limits or data claims;
   Enterprise runs only the models you connect).
   ═══════════════════════════════════════════════════════════════════════ */

export type Faq = { q: string; a: string; link?: { href: string; label: string } };
export type FaqGroup = { id: string; title: string; items: Faq[] };

export const WEB_FAQS: Faq[] = [
  {
    q: "Can I use Kryex Code in my browser?",
    a: "Yes. Open app.kryexlabs.com, sign in with Google, GitHub or email, and start — there's nothing to install. It's the same Kryex Code as the desktop app, with Chat and Code in one place.",
    link: { href: "https://app.kryexlabs.com/", label: "Try Kryex Code" },
  },
  {
    q: "Is Kryex Code on the web free?",
    a: "Yes. Claude Opus 5.5, Sonnet 5.5 and Haiku 5.5 are included free, plus GPT, Gemini, Qwen Coder, Mistral and more, with no API key needed.",
  },
  {
    q: "Where does my work run when I use Kryex Code in the browser?",
    a: "On your own private cloud machine, run by Kryex Labs — one per person, never shared. Your sessions and files stay on it until you delete them.",
  },
  {
    q: "Should I use the browser version or the desktop app?",
    a: "Use the browser when you can't or don't want to install anything — a work laptop, a borrowed computer, a Chromebook. Use the desktop app when you want Kryex Code working directly on the files on your own computer, with the terminal and browser right beside the conversation.",
    link: { href: "/download", label: "Download for Windows or Mac" },
  },
  {
    q: "Is Kryex Code on the web part of Kryex Enterprise?",
    a: "No. Kryex Enterprise runs Kryex Code inside your own infrastructure — self-hosted or air-gapped — so the browser version is turned off for Enterprise organizations.",
    link: { href: "/enterprise", label: "Kryex Enterprise" },
  },
];

export const FAQ_GROUPS: FaqGroup[] = [
  {
    id: "product",
    title: "The product",
    items: [
      {
        q: "What is Kryex?",
        a: "Kryex is a governed AI coding agent for enterprises. It has three parts: Kryex Code, the desktop coding agent developers use; Kryex Server, which authorizes every governed action and writes the audit log; and Kryex Admin, the console where your organization decides who can do what, on which system, with which model.",
        link: { href: "/docs/en/how-kryex-works", label: "How Kryex works" },
      },
      {
        q: "What is Kryex Code?",
        a: "Kryex Code is an AI coding agent you can use in your browser at app.kryexlabs.com or as a desktop app for Windows and macOS. It plans the work, edits code, runs commands, drives a browser, delegates to subagents and remembers your project, on the model you choose. Anything that touches a governed system — a database, an MCP tool, the browser or web research — is checked on the server before it runs.",
        link: { href: "/kryex-code", label: "Kryex Code" },
      },
      {
        q: "What is Kryex Admin?",
        a: "Kryex Admin is the admin console for Kryex Code. Admins approve access requests from one inbox, grant people READ, WRITE or ADMIN on each database and tool, set the command policy for every developer's agent, choose which models people can use and how much, and read a hash-chained audit log of every decision.",
        link: { href: "/kryex-admin", label: "Kryex Admin" },
      },
      {
        q: "How is a governed coding agent different from a regular AI coding assistant?",
        a: "A governed coding agent can't grant itself access. In Kryex, every action on a governed system is authorized by Kryex Server against the person's live grants before it executes, not reviewed after. If the agent needs more access, it asks for it in the conversation and waits for an admin; credentials stay on the server, and every decision is written to an append-only audit log.",
        link: { href: "/ai-coding-agent-governance", label: "AI coding agent governance guide" },
      },
      {
        q: "Who is Kryex for?",
        a: "Kryex is built for engineering organizations that need an AI coding agent their security team can approve — especially regulated enterprises and teams that can't send code, data or credentials to someone else's cloud.",
      },
    ],
  },
  { id: "web", title: "Kryex Code on the web", items: WEB_FAQS },
  {
    id: "deployment",
    title: "Deployment and models",
    items: [
      {
        q: "Can Kryex run self-hosted, on-premise or fully air-gapped?",
        a: "Yes. In an Enterprise deployment, Kryex Code, Kryex Server and Kryex Admin all run in your own infrastructure — on-premise, in your VPC or fully air-gapped — and nothing requires Kryex Labs' servers to be reachable. Enterprise runs only the models you connect, inside your walls.",
        link: { href: "/air-gapped-ai-coding-agent", label: "Running an AI coding agent air-gapped" },
      },
      {
        q: "Which AI models does Kryex Code work with?",
        a: "Kryex Code works with the model you choose. The free plan includes Claude Opus 5.5, Sonnet 5.5 and Haiku 5.5, plus GPT, Gemini, Qwen Coder, Mistral and more — with no API key needed. You can bring your own key for 20+ providers, point it at your company's OpenAI-compatible endpoint, or run fully local models with Ollama or LM Studio. Kryex never marks up your provider's bill.",
        link: { href: "/docs/en/bring-your-own-model", label: "Bring your own model" },
      },
      {
        q: "Is Kryex Code free?",
        a: "Yes, Kryex Code is free to start, with Claude Opus 5.5, Sonnet 5.5 and Haiku 5.5 included and no API key needed. Enterprise — self-hosted or air-gapped deployment, Read/Write/Admin control and a customer-owned audit trail — is priced for your organization.",
        link: { href: "/pricing", label: "Pricing" },
      },
      {
        q: "Which operating systems does Kryex Code support?",
        a: "Kryex Code runs on Windows 10 and 11 (64-bit) and on macOS as one universal app for Apple Silicon and Intel Macs. There is no Linux build.",
        link: { href: "/download", label: "Download Kryex Code" },
      },
      {
        q: "Can IT roll Kryex Code out across the company?",
        a: "Yes. In an Enterprise deployment, IT can point every machine at your own Kryex Server through MDM — Intune, Jamf or Group Policy — and lock the agent's command policy on each device, even offline.",
      },
    ],
  },
  {
    id: "governance",
    title: "Security and governance",
    items: [
      {
        q: "How does Kryex stop an AI agent from running dangerous commands?",
        a: "Admins set one command policy for every developer's agent. Command categories such as destructive file deletes, Git history rewrites, and disk and system commands can each be set to Allow, Ask or Block, and Ask and Block apply in every permission mode, Bypass included. Admins can also turn shell commands off entirely, cap the furthest permission mode anyone may pick, and lock the policy on devices, even offline.",
        link: { href: "/kryex-admin#code-policy", label: "Kryex Code policy" },
      },
      {
        q: "How does Kryex control what the agent can do in a database?",
        a: "Every database is registered once by an admin, and people get READ, WRITE or ADMIN on it. Each statement the agent runs is classified and checked against the person's live grant before it executes, so a write by someone with read-only access is blocked before it reaches the database. The agent can request more access, with a reason, and an admin decides.",
        link: { href: "/docs/en/tool-calling", label: "Tool calling and governed actions" },
      },
      {
        q: "Does the agent or the developer's laptop ever hold database or tool credentials?",
        a: "No. Credentials for governed systems stay encrypted on Kryex Server, sealed per organization. Kryex Code only sends which tool to call and with which arguments, so revoking someone's access never means touching their machine.",
      },
      {
        q: "How does Kryex govern MCP servers and tools?",
        a: "When an admin registers an MCP server, Kryex discovers its tools and keeps every one quarantined until an admin approves it. An AI suggests a READ, WRITE or ADMIN tier for each tool, a keyword-based floor stops it understating risk, and grants are per person, per tool. If a tool's definition changes later, it goes back to quarantine until it's re-approved.",
        link: { href: "/docs/en/mcp-connectors", label: "MCP connectors" },
      },
      {
        q: "What does Kryex record for audit and compliance?",
        a: "Every governed decision — access requests, grants, connections and agent tool calls — is written to a hash-chained, append-only audit log. Admins can follow it live, filter it by kind, actor, outcome, team, user or date, and export it to CSV.",
      },
    ],
  },
  {
    id: "connect",
    title: "Connections",
    items: [
      {
        q: "Which tools and services can Kryex Code connect to?",
        a: "People can connect GitHub, Bitbucket, Jira and Confluence, Linear, Sentry, Notion, Supabase, Asana, monday.com, HubSpot and Vercel with their own account. Admins can register PostgreSQL, MySQL, MongoDB, CockroachDB, Supabase, TiDB and MariaDB databases, Databricks and Datadog, governed web research and the agent's browser — and any other MCP server, with your own sign-in.",
        link: { href: "/docs/en/connect-mcp", label: "How to connect an MCP server" },
      },
    ],
  },
  {
    id: "company",
    title: "Company",
    items: [
      {
        q: "Who makes Kryex?",
        a: "Kryex is built by Kryex Labs, an enterprise software company founded in 2026 by Deepak Khimavath (Founder & Co-CEO, CTO) and Pranav Anurag (Founder & Co-CEO, CSO). Kryex Labs builds governance for AI coding agents.",
        link: { href: "/about", label: "About Kryex Labs" },
      },
      {
        q: "How do I get started?",
        a: "Download Kryex Code for Windows or Mac and start on the included models — no API key needed. To run Kryex for your organization, self-hosted or air-gapped, book a demo with the team.",
        link: { href: "/download", label: "Download Kryex Code" },
      },
    ],
  },
];

export const ALL_FAQS: Faq[] = FAQ_GROUPS.flatMap((g) => g.items);
