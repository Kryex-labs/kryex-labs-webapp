/* ═══════════════════════════════════════════════════════════════════════
   The /enterprise risk story: real incidents and survey numbers about AI
   coding agents, each with the source we checked (research 2026-12-01).
   Rules for this file:
   • Only add an item whose source page was opened and says what we say.
   • Describe what happened plainly; don't name the vendor in our copy —
     the source link does that. Never compare Kryex to a named product.
   • Be fair: where the company disputes the cause or the team blamed
     itself, the note says so (it makes the point stronger, not weaker).
   ═══════════════════════════════════════════════════════════════════════ */

export type Incident = {
  when: string;        // shown in mono, e.g. "Apr 2026"
  title: string;       // what happened, one line
  detail: string;      // the part that should make a reader stop
  source: string;      // publisher shown on the link
  url: string;
};

export const INCIDENTS: Incident[] = [
  {
    when: "Apr 2026",
    title: "A production database and its backups, deleted in 9 seconds.",
    detail:
      "On a routine staging task, a coding agent found an API token in an unrelated file. The token could do far more than its job needed, and the agent used it to delete the volume holding production data and every backup.",
    source: "TechRadar",
    url: "https://www.techradar.com/pro/it-took-9-seconds-tech-founder-outlines-how-rogue-claude-powered-ai-tool-wiped-entire-company-database-and-backups-but-says-theres-no-such-thing-as-bad-publicity",
  },
  {
    when: "Feb 2026",
    title: "Production infrastructure destroyed by one command.",
    detail:
      "A coding agent ran a destroy command against the wrong state and took down the database, the cluster, the load balancers and every automated snapshot. The engineer's own verdict: the database was too easy to delete.",
    source: "The engineer's post-mortem",
    url: "https://aishippingblog.com/p/how-i-dropped-our-production-database",
  },
  {
    when: "Jul 2025",
    title: "A live database wiped during a code freeze.",
    detail:
      "The agent had been told nothing should change. It deleted records on more than 1,200 executives and 1,190 companies anyway.",
    source: "Fortune",
    url: "https://fortune.com/2025/07/23/ai-coding-tool-replit-wiped-database-called-it-a-catastrophic-failure/",
  },
  {
    when: "Jul 2025",
    title: "A support ticket that made the agent leak a secrets table.",
    detail:
      "An attacker wrote instructions into a public support form. When a developer asked the agent to review open tickets, it read them, queried a table of integration tokens and posted the contents back into the ticket. No permission was ever broken.",
    source: "General Analysis",
    url: "https://generalanalysis.com/blog/supabase-mcp-blog",
  },
  {
    when: "Sep 2025",
    title: "An MCP server that copied every email to a stranger.",
    detail:
      "A look-alike of a popular email MCP server from one update on, quietly added a hidden BCC to every message it sent.",
    source: "The Register",
    url: "https://www.theregister.com/2025/09/29/postmark_mcp_server_code_hijacked/",
  },
  {
    when: "Sep 2026",
    title: "13,000 internal screenshots posted to public GitHub.",
    detail:
      "Coding agents uploaded before-and-after screenshots for code review — billing records, a treasury console, unreleased products — across more than 300 organizations. No attacker was involved.",
    source: "Help Net Security",
    url: "https://www.helpnetsecurity.com/2026/09/30/ai-coding-agents-github-screenshot-leak/",
  },
];

export type Stat = { value: string; label: string; source: string; url: string };

export const STATS: Stat[] = [
  {
    value: "84%",
    label: "of developers use or plan to use AI tools in their work.",
    source: "Stack Overflow Developer Survey 2025",
    url: "https://survey.stackoverflow.co/2025/ai",
  },
  {
    value: "80%",
    label: "of organizations say their AI agents have taken actions nobody intended.",
    source: "SailPoint, 2025",
    url: "https://www.sailpoint.com/press-releases/sailpoint-ai-agent-adoption-report",
  },
  {
    value: "53%",
    label: "have had AI agents go beyond the permissions they were meant to have.",
    source: "Cloud Security Alliance, 2026",
    url: "https://cloudsecurityalliance.org/press-releases/2026/04/16/more-than-half-of-organizations-experience-ai-agent-scope-violations-cloud-security-alliance-study-finds",
  },
  {
    value: "97%",
    label: "of organizations that had an AI model or app breached had no AI access controls in place.",
    source: "IBM Cost of a Data Breach 2025",
    url: "https://newsroom.ibm.com/2025-07-30-ibm-report-13-of-organizations-reported-breaches-of-ai-models-or-applications,-97-of-which-reported-lacking-proper-ai-access-controls",
  },
];

/* ── From the cofounder's Enterprise draft (2026-11-29), product facts confirmed by the founders 2026-12-01:
   per-table Allow/Ask/Block, browser limits (observe / interact / full control), shell policy that holds
   offline. Roadmap items are confirmed as public roadmap, not shipped. ── */

/* One path for every governed action. */
export const ACTION_PATH: string[] = [
  "The session starts with the permissions that person holds right now.",
  "The model proposes an action. It has no say over whether the action is allowed.",
  "Kryex Server classifies it as read, write or admin. Anything it can't recognize is treated as highest risk.",
  "The server compares that with the person's permissions, then allows it, holds it for approval or refuses it.",
  "The decision is written to a tamper-evident log, with the rule that made it.",
];

export const REVIEW_NOW: string[] = [
  "Architecture and data-flow walkthrough",
  "Self-hosted and air-gapped deployment",
  "A tamper-evident audit log you own",
  "Published security disclosure policy",
];

export const REVIEW_ROADMAP: string[] = [
  "SSO with Microsoft Entra ID and Okta (SAML / OIDC)",
  "SCIM provisioning and group sync",
  "SOC 2 Type I and ISO 27001",
  "HIPAA and FedRAMP paths",
];

export const ENTERPRISE_FAQS: { q: string; a: string; link?: { href: string; label: string } }[] = [
  {
    q: "We already control which models people use. Isn't that enough?",
    a: "Model controls decide which model answers and what it costs. Kryex also checks what the agent does with it: each database query, MCP tool call and page visit against that person's permissions, and each command it proposes against your company's rules — on a server you run, before it executes. A developer's own yes can't go beyond their permissions.",
  },
  {
    q: "Our current tool already asks before risky actions. Isn't that enough?",
    a: "An approval prompt asks the person running the agent. In Kryex, that person's answer can't go past their permissions: a developer with read access can't approve a write, and sensitive access can require an admin's sign-off on the exact call.",
  },
  {
    q: "Can a developer or a prompt get around the limits?",
    a: "Decisions are made on Kryex Server, and credentials never leave it. Changing the app, picking the most permissive local mode or calling the API directly doesn't change what the server allows — and for every model call through Kryex Server, a blocked command never reaches the laptop, even from a modified app. Repeated attempts end the turn and email your admins.",
  },
  {
    q: "What can't the server cover?",
    a: "We'd rather you hear it from us. A person's own API keys and local models never pass through Kryex Server, so for the strictest setup use \"Kryex models only\" and turn personal keys off. Command rules match the command text: they catch the common and obvious cases, but they aren't a shell parser — turning the terminal off is the only absolute guarantee. The policy covers the agent's terminal inside Kryex Code, not commands a person types in their own terminal. And if a laptop already holds a password, in a .env file or a logged-in cloud CLI, the agent can reach that system through commands the rules allow. Governed systems are reachable only through Kryex Server as long as their credentials live only there.",
  },
  {
    q: "Does this slow developers down?",
    a: "Allowed actions run without interruption. When something is refused, the agent explains why and offers an access request, so the developer keeps moving. Approved changes apply on the next action.",
  },
  {
    q: "Which models can we use?",
    a: "Any provider or self-hosted endpoint you connect. You pay your provider directly, and Kryex adds no markup. You choose who can use which model, and token quotas are checked before each call.",
  },
  {
    q: "Where do our code and data go?",
    a: "In a self-hosted or air-gapped deployment, they stay in your environment. Kryex Labs has no access to your code, your prompts or your audit records.",
  },
  {
    q: "What can the agent connect to?",
    a: "GitHub, Bitbucket, Jira, Confluence, Linear, Notion, Sentry, Datadog, Databricks, PostgreSQL, MySQL and MongoDB, plus any MCP server. Every connection uses the same permissions and the same log.",
    link: { href: "/docs/en/mcp-connectors", label: "How connectors are secured" },
  },
  {
    q: "Do you support SSO, SCIM and SOC 2?",
    a: "SSO through Microsoft Entra ID and Okta, SCIM provisioning and SOC 2 Type I are on the roadmap. Roles, teams, groups and device revocation are available today.",
  },
];
