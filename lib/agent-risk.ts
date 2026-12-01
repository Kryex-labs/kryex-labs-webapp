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
