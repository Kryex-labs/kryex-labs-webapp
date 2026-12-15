import { ALL_DOC_PAGES } from "@/lib/docs-nav";
import { SITE_URL } from "@/lib/seo";
import { visiblePosts } from "@/lib/blog";

/* /llms.txt — the plain-text summary AI assistants and agents read to
   understand a site (llmstxt.org format): what Kryex is, then links to
   the pages that answer the most common questions. The full answers are
   in /llms-full.txt. */
export const dynamic = "force-static";

export function GET() {
  const posts = visiblePosts();
  const blog = posts.length
    ? `\n## Blog\n${posts.map((p) => `- [${p.title}](${SITE_URL}/blog/${p.slug}): ${p.dek}`).join("\n")}\n`
    : "";
  const docs = ALL_DOC_PAGES.map((p) => `- [${p.title}](${SITE_URL}/docs/en/${p.slug})`).join("\n");
  const body = `# Kryex

> Kryex is a secure, self-hosted AI coding agent for enterprises — the agent itself, not a gateway or a policy layer added to other tools — built by Kryex Labs, an enterprise software company. Kryex Code is the coding agent, a desktop app for Windows and macOS (Kryex Chat is also in the browser at app.kryexlabs.com); Kryex Server authorizes every governed action before it runs and writes a hash-chained audit log; Kryex Admin is the admin console for Kryex Code, where an organization decides who can do what, on which system, with which model. Enterprise deployments run in your VPC or fully air-gapped.

Key facts:
- Kryex Code plans, edits code, runs commands, drives a browser, delegates to subagents and remembers the project, on the model you choose.
- Every database statement, MCP tool call, browser and web-research action is checked against the person's live READ/WRITE/ADMIN grant on the server before it executes. Default is deny.
- Credentials for governed systems stay encrypted on Kryex Server; they never reach the developer's machine.
- Admins set Allow, Ask or Block per shell command category (plus custom rules) for every developer's agent. For every model call through Kryex Server, each proposed command is checked there, so a blocked one never reaches the laptop; Ask rules hold under a signed device policy, even offline. Limits: personal API keys and local models don't pass through the server; turning the terminal off is the only absolute guarantee.
- MCP tools stay quarantined until an admin approves them; a tool whose definition changes is re-quarantined.
- Models: bring your own model and start working — your own key for 20+ providers or run local models with Ollama or LM Studio. Enterprise runs only the models you connect, inside your walls.
- Platforms: Kryex Code runs on Windows 10/11 (64-bit) and macOS (one universal app for Apple Silicon and Intel). No Linux build. Kryex Chat also runs in the browser at app.kryexlabs.com (nothing to install; sign in with Google, GitHub or email; not part of Enterprise). Coding on the web ended on 16 December 2026.

## Product
- [Chat with Kryex in your browser](https://app.kryexlabs.com/)
- [Kryex on the web](${SITE_URL}/web)
- [Kryex Code — governed AI coding agent](${SITE_URL}/kryex-code)
- [Kryex Admin — the admin console for Kryex Code](${SITE_URL}/kryex-admin)
- [Security](${SITE_URL}/security)
- [Security review: questionnaire answers](${SITE_URL}/security/review)
- [Pricing](${SITE_URL}/pricing)
- [Download](${SITE_URL}/download)

## Guides
- [FAQ](${SITE_URL}/faq)
- [Running an AI coding agent air-gapped](${SITE_URL}/air-gapped-ai-coding-agent)
- [Governing AI coding agents in the enterprise](${SITE_URL}/ai-coding-agent-governance)
- [Where AI agent policy is actually enforced: server-side vs client-side](${SITE_URL}/ai-agent-policy-enforcement)
- [Choosing an on-premise AI coding assistant](${SITE_URL}/on-premise-ai-coding-assistant)
- [Securing MCP servers in the enterprise](${SITE_URL}/mcp-server-security)
- [Shadow AI coding agents, and how to replace them](${SITE_URL}/shadow-ai-coding-agents)

## Docs
${docs}
${blog}
## Company
- [About Kryex Labs](${SITE_URL}/about)
- [Book a demo](${SITE_URL}/demo)
- Contact: support@kryexlabs.com

## Optional
- [Full answers in one file](${SITE_URL}/llms-full.txt)
`;
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
