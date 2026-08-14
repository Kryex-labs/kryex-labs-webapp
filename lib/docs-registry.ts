/* Server-side ground truth for the Ask Assistant's cross-page tool
   (`read_doc_page`, see app/api/assistant/route.ts). Deliberately a
   plain-text companion to each guide's real JSX, not a second content
   system — every sentence here restates a fact already written into the
   corresponding page component, sourced from KRYEX_PRODUCT_DOCUMENTATION.md.
   The assistant can only ever get text that lives here: it cannot read
   an arbitrary URL or invent a slug, because the tool call is resolved
   against this fixed whitelist server-side, never against anything the
   client sends. This is what keeps "read another page" from becoming a
   hallucination surface. */

export type DocRegistryEntry = { slug: string; title: string; aiText: string };

export const DOCS_REGISTRY: DocRegistryEntry[] = [
  {
    slug: "getting-started",
    title: "Getting Started",
    aiText: `Getting Started — your first governed session, five steps.
1. Pick a deployment mode: Native (Kryex is the coding agent, full execution-boundary enforcement — the strongest mode), Gateway (keep your current editor, point its model config at Kryex instead — governs the model traffic only, zero workflow change), or MCP (for agents that can't point at a custom endpoint at all, like Claude Code or Codex — Kryex ships as an MCP server; the honest gap is the agent itself decides whether to call it, not a structural wall).
2. Connect a model — BYOM, no lock-in. Supported providers today: Anthropic, OpenAI, Azure OpenAI, Mistral, Google Gemini, Amazon Bedrock, and fully local inference via Ollama and LM Studio (no API key needed for those two).
3. Register a connection. Every external system an agent might touch is explicitly registered by an administrator, never discovered implicitly. Databases are live-tested before saving. Natively supported today: the Postgres family (Postgres, Supabase, CockroachDB) and the MySQL family (MySQL, TiDB, MariaDB). MSSQL and Oracle are reported "not yet supported" at registration, not silently accepted.
4. Create your first grant. A grant is the atomic unit of policy: a principal, a resource, a capability level, and an optional scope. Default is deny — no grant on file means no access.
5. Watch it get enforced. Every tool call resolves through the same policy engine before it runs and writes exactly one event to the append-only audit log. The canonical scenario: a junior developer with read-only access asks the agent to fix a bad price, the agent writes the UPDATE, and it's blocked before it runs because there's no grant on file that permits the write.
What Kryex actually is: a self-hosted execution and governance platform. Most "AI governance" products only govern the model call (the brain) — Kryex also governs the execution itself (the hands), before it runs, self-hosted.
Enterprise identity (SSO/SAML/OIDC, SCIM sync) is roadmap, not shipped yet — local users and groups work today.`,
  },
  {
    slug: "how-kryex-works",
    title: "Architecture",
    aiText: `Architecture — The Brain and the Hands. Kryex's architecture is organized around one distinction: the brain is the model call, the hands are the execution. Everyone governs the brain, in the cloud. Almost nobody governs the hands, self-hosted. Kryex governs both, and governs the hands where they actually run: inside the customer's own infrastructure.
Why the model call alone isn't enough: every serious model gateway (AWS, Microsoft, Google) inspects/logs the prompt and completion, but that's all happening in someone else's cloud, applied to text. Governing the hands means physically stopping the action itself — an ALTER TABLE, an rm -rf, a production deploy — before it executes, which requires owning the agent's actual execution loop.
Two chokepoints: a model call goes through the Model Gateway (policy-checked, quota-checked, logged before reaching an upstream provider). A tool call — SQL, browser action, shell command — goes through the Tool Proxy / Policy Decision Point, which asks before anything executes whether this exact user, in this exact scope, is allowed to perform this exact class of action against this exact resource, right now.
Three components, one system: Kryex Desktop (the client — a Visual Studio extension today, migrating to a standalone Electron app "Kryex Code" with an integrated terminal and browser pane), Kryex Cloud (the fulcrum — the only component with a database, the only one that makes an authorization decision, the only one that writes the audit log; owns identity-to-license exchange, the Model Gateway, the connection registry, the grants engine), Kryex Admin (the control plane — an administrator defines org structure, decides who can do what, reviews access requests, reads the audit trail, but never enforces anything directly).
What gets checked on every call: model calls (auth, live account-status re-check, model access, quota, then proxy+log); SQL calls (parsed and classified, comment-and-string-aware, never declared by the developer; an unrecognized statement type is treated as the highest-privilege class); browser actions (classified read or write like SQL, plus an independent domain policy — blocked, allowlisted, or open — checked on every navigation).
In a self-hosted deployment, all three components run inside the customer's own infrastructure. Nothing requires Kryex Labs' own servers to be reachable at all.`,
  },
  {
    slug: "tool-calling",
    title: "Tool Calling & Governed Actions",
    aiText: `Tool Calling & Governed Actions — the agent proposes an action, the Tool Proxy classifies and authorizes it before anything executes.
What the agent can do: read/write code (sandboxed to the workspace), run commands including long-running background processes with live output streaming, manage its own task list inline, ask clarifying questions mid-task, drive a browser (governed like a database call), query governed databases, manage the full PR lifecycle (Git, and for enterprise customers Azure DevOps and Jira — stage/commit, branches, PR descriptions, reviewers, push), generate commit messages from the actual diff.
SQL classification: Kryex parses and classifies the actual SQL on every call, comment-and-string-aware so a comment or string literal can't fool it. Deliberately conservative — an unrecognized statement type is treated as the highest-privilege class (admin), never assumed safe. A multi-statement call is classified by its single most privileged statement.
Browser governance: classified read or write exactly like SQL, plus an independent domain policy (blocked, allowlisted, or open) checked on every navigation, independent of capability.
Drift quarantine: if a registered connection's tools change shape unexpectedly (schema drift, upstream definition change), the changed/new tool is automatically quarantined to zero capability for everyone until an administrator re-approves it.
Inline approvals: when a grant requires human sign-off, the approval happens inline in the conversation ("Allow once," "Allow for this session," "Deny"), never a disruptive modal.`,
  },
  {
    slug: "bring-your-own-model",
    title: "Bring Your Own Model",
    aiText: `Bring Your Own Model — BYOM is the foundation the whole gateway and context system is designed around, not a feature toggle.
Supported providers today: Anthropic (native API or Azure AI Foundry, API key), OpenAI (API key), Azure OpenAI (API key), Mistral (API key), Google Gemini (API key), Amazon Bedrock (AWS access/secret credentials + region, for AWS-standardized customers), Ollama (fully local, no key needed), LM Studio (fully local, no key needed).
Fully local inference (Ollama/LM Studio) is the concrete form of "data never leaves your walls" for the most security-conscious customers — zero network egress required for inference at all, which is what makes full air-gap operation possible.
Credentials are never displayed once saved — masked to a trailing few characters even to an administrator. A model can be edited (endpoint, label, settings) without re-exposing the secret already on file.
Switching a model between providers requires no code change — the agent's tool-calling format is translated live between the OpenAI-style wire format the client always speaks and whatever the upstream provider needs, including full translation between OpenAI's and Anthropic's incompatible tool-calling and streaming formats.
A fully self-hosted, BYOM-only deployment is first-class, not a degraded fallback. Kryex Cloud's own hosted Model Gateway (a curated model pool) is additive, never mandatory.`,
  },
  {
    slug: "model-gateway",
    title: "Model Gateway",
    aiText: `Model Gateway — Kryex's governance layer for the brain. Every model call, from every developer, passes through it before reaching an upstream provider. Six things happen on every call, in order:
1. Authenticate — via a short-lived Kryex license, not a raw provider API key; clients never see or hold upstream credentials for gateway-routed models.
2. Check live account status — a suspension takes effect immediately on the next call, not after a license expires up to 24 hours later.
3. Resolve model access — is this model enabled, and is this user granted access directly or covered by an "open to all" policy.
4. Enforce quota — a per-user-per-model override first, falling back to the tier-based daily allowance; a user over budget gets a clear response with exactly when it resets.
5. Proxy the call — translating wire formats transparently, streaming the response back exactly as the client expects.
6. Record usage — tokens in/out, latency, outcome, for both admin dashboards and the user's own quota accounting, without blocking the completion.
Requesting more access: a one-click "request more access" affordance in the client lands in the admin's approvals inbox; granting it both unblocks the user and automatically resolves the pending request.`,
  },
  {
    slug: "api-management",
    title: "Kryex & API Management (APIM)",
    aiText: `Kryex & API Management (APIM) — Kryex does not replace an enterprise's existing API Management layer; it covers what those platforms were never built to do for AI.
API Management governs an org's whole API surface (REST/GraphQL/SOAP/gRPC): auth, rate limiting, routing, developer portal, observability. It has no native concept of token-based cost, can't meaningfully rate-limit streaming responses, no per-model routing, no visibility into prompt/completion content. This is a real, industry-recognized gap — API Management vendors broadly have been adding AI-specific "AI gateway" capabilities because the base product didn't originally cover AI workloads. AI gateway is a distinct category from a traditional API gateway.
Even an AI gateway only covers the model call (the brain) — it has no concept of what the model's output then goes on to DO (the hands). Kryex governs both: the Model Gateway covers the AI-gateway problem (auth, quota, model access, wire translation), and the Tool Proxy covers execution itself — classifying and authorizing the actual action before it runs.
Where Kryex sits: in Gateway mode, Kryex exposes a standard OpenAI-compatible HTTP endpoint — architecturally compatible with sitting behind an existing APIM layer for network-level concerns (WAF, mTLS, edge rate limiting), while Kryex handles the AI-specific governance underneath. This is stated as an architectural compatibility fact, NOT a certified/pre-built integration with any specific APIM vendor — always described with that caveat, never oversold as a tested plugin.
MCP gateways: the API Management industry is independently converging on the same problem Kryex's MCP mode solves — most API gateway vendors are adding MCP features because, without governance, organizations get unaudited tool access, credential sprawl, and no visibility into agent-to-tool traffic. Kryex's MCP mode and Tool Calling guide are Kryex's answer, using the same grant model and audit trail as every other deployment mode.`,
  },
  {
    slug: "deployment-modes",
    title: "Deployment Modes",
    aiText: `Deployment Modes — three ways in, one gate every call still has to pass. In increasing order of enforcement strength and decreasing order of migration effort: most teams land in Gateway first, then expand into Native as trust deepens.
Native (strongest): Kryex is the agent itself. Every action already runs through Kryex's own Tool Proxy/PDP before it happens — no separate client, so structurally no path around the gate. Recommended, fully protected.
Gateway (frictionless): keep your current editor (Cursor, Cline, OpenCode); point its model config at Kryex instead of the raw provider. Kryex exposes an OpenAI-compatible endpoint and holds the real key server-side — every prompt is now governed with zero workflow change. Governs the brain only, but still structurally enforced (there's no other path to a model).
MCP (compatibility bridge): for agents that don't allow a third-party endpoint at all (Claude Code, Codex) — Kryex ships as an MCP server they can call. The honest gap: the agent decides whether to call it. This is agent-mediated, not structural — a user who insists can talk the agent into skipping the check. This is the one mode where enforcement is weaker, stated plainly rather than glossed over.
Typical path: most enterprises start in Gateway to prove value fast, then expand into Native as trust deepens. MCP stays a compatibility bridge used alongside the other two, not a replacement.`,
  },
  {
    slug: "grants-identity",
    title: "Grants & Identity",
    aiText: `Grants & Identity — every permission resolves to one position on one capability ladder: none < read < write < admin, in strict order.
A grant is the atomic unit of policy: principal × resource × capability × scope × conditions, plus an optional approve-first modifier that holds an otherwise-allowed action for human sign-off.
Resolution rules: default deny (no grant on file means no access); explicit deny beats everything (a grant set to none overrides a broader group grant); most specific resource wins (a grant on one exact tool beats a grant on the whole connection); one active grant per user per connection (a new grant soft-revokes the prior one, so history stays queryable).
The org chart is real, not decorative: organization → department → team → project scopes, rendered as an actual interactive org chart in the Admin panel (pan, zoom, collapse subtrees, click anyone to see their access). Groups are first-class grantable principals alongside individuals.
Five built-in roles, stored as data not hardcoded logic: organization admin (full authority, no ceiling), policy admin (configures grants/connections, no full org-structure authority), team admin (bounded authority, scoped to one team, usually via delegation), developer (default role, works inside whatever grants apply), auditor (read-only across the audit log and org structure).
Delegation: an org admin can hand a manager a bounded slice of admin authority — grant access, but only inside that manager's own team, never above a defined capability ceiling. Delegations can be re-delegable one level further and can expire automatically; every grant made under a delegation carries a reference back to it in the audit trail.
Approvals: when a grant carries approve-first, the action is held, lands in the admin's approvals inbox, and on approval Kryex executes it right then and stores the result. A denial is final — the agent's retry is told plainly and stops asking. The same mechanism covers access requests with an optional business justification.
Identity federation: groups already sit alongside individuals as first-class grantable principals today. SSO (SAML/OIDC, Microsoft Entra ID and Okta) and SCIM directory sync are PLANNED — near-term roadmap, not shipped today. Local users and groups are fully functional in the meantime.`,
  },
  {
    slug: "context-intelligence",
    title: "Context Intelligence",
    aiText: `Context Intelligence (What's New) — Kryex's context-management engine, built so a long agentic session running out of context window is a structurally rare, transparent, user-correctable event rather than a silent failure.
Context Finder: most AI coding agents apply one generic hardcoded context limit (e.g. 200K) to every model regardless of what that model actually supports — wasteful if the model supports more (300K, 350K), broken if it supports less. Kryex never sets an arbitrary fixed ceiling. It resolves each model's EFFECTIVE context window through a layered strategy: an explicit admin/user override first, then real data calibrated from actually observed failures for that specific model (Discovery mode), then a conservative static default only if neither exists. The ceiling is discovered per model, never assumed or hardcoded.
Three compression modes: Discovery (for an uncalibrated model, lets the conversation grow until a real token-limit error occurs, then calibrates from that observed failure), Calibrated (once a real ceiling is known, compresses pre-emptively at roughly 70% of the model's effective window), Force (emergency recovery if a call fails anyway, escalating aggressiveness on repeated failures — half, then a quarter, then a tenth of recent conversation kept verbatim). A kill switch (KRYEX_DISABLE_COMPRESSION) exists. Compression never cuts mid-tool-cycle and auto-pins the developer's most recent instruction before compressing.
Editable working memory: the compressed summary is stored, versioned per round, and editable by the developer — if the agent's summary drifted from what matters, the developer corrects it and every later step runs against the correction. Directly answers agents silently misremembering their own earlier work.
Cross-model context migration: a developer can swap the active model mid-session (e.g. 200K-context to 32K-context) and the session survives — compression resizes to the new window, pinned content stays intact. Called out in the product's own competitive positioning as existing nowhere else in the market today.
Context window resolution: an explicit admin/user override first, then real calibrated data for that model, then a conservative static default.`,
  },
  {
    slug: "reference",
    title: "Reference",
    aiText: `Reference — not built yet. Three things are planned here: an API Reference (Tool Proxy and Model Gateway endpoints), Audit & Compliance (exporting the hash-chained evidence trail to a customer's own S3 bucket or SIEM), and an FAQ (common questions from security reviews). None of these exist as real documentation yet — this is stated honestly rather than stubbed with placeholder content.`,
  },
];

export function findDocPage(slug: string): DocRegistryEntry | undefined {
  return DOCS_REGISTRY.find((p) => p.slug === slug);
}
