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
1. Install Kryex Code. Kryex is the coding agent, not a policy layer bolted onto one you already run — there's no separate client to configure and no other path in. Every read, write, and execute already runs through Kryex's own Tool Proxy/PDP before it happens.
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
Three components, one system: Kryex Desktop (the client — a Visual Studio extension today, migrating to a standalone Electron app "Kryex Code" with an integrated terminal and browser pane), Kryex Server (the fulcrum — the only component with a database, the only one that makes an authorization decision, the only one that writes the audit log; owns identity-to-license exchange, the Model Gateway, the connection registry, the grants engine), Kryex Admin (the control plane — an administrator defines org structure, decides who can do what, reviews access requests, reads the audit trail, but never enforces anything directly).
What gets checked on every call: model calls (auth, live account-status re-check, model access, quota, then proxy+log); SQL calls (parsed and classified, comment-and-string-aware, never declared by the developer; an unrecognized statement type is treated as the highest-privilege class); browser actions (classified read or write like SQL, plus an independent domain policy — blocked, allowlisted, or open — checked on every navigation); shell and file-system calls (resolved against the active project's sandbox root on every call, a boundary that holds even in Bypass mode).
In a self-hosted deployment, all three components run inside the customer's own infrastructure. Nothing requires Kryex Labs' own servers to be reachable at all.`,
  },
  {
    slug: "tool-calling",
    title: "Tool Calling & Governed Actions",
    aiText: `Tool Calling & Governed Actions — the agent proposes an action, the Tool Proxy classifies and authorizes it before anything executes.
What the agent can do: read/write code (sandboxed to the workspace), run commands including long-running background processes with live output streaming, manage its own task list inline, ask clarifying questions mid-task, drive a browser (governed like a database call), query governed databases, manage the full PR lifecycle (Git, and for enterprise customers Azure DevOps and Jira — stage/commit, branches, PR descriptions, reviewers, push), generate commit messages from the actual diff, research the web (a governed web_research tool — search, fetch, and extract across multiple pages in parallel, same connection/grant/audit path as a database or browser, with its own domain policy and SSRF guard), save and reuse skills (a named, reusable skill, global or scoped to one repo, that later sessions find and load via search rather than being re-explained), and follow standing project instructions (KRYEX.md / AGENTS.md, read automatically every turn, nested per-directory with the closest one winning, edits gated by the same approval path as any other file write).
SQL classification: Kryex parses and classifies the actual SQL on every call, comment-and-string-aware so a comment or string literal can't fool it. Deliberately conservative — an unrecognized statement type is treated as the highest-privilege class (admin), never assumed safe. A multi-statement call is classified by its single most privileged statement.
Browser governance: classified read or write exactly like SQL, plus an independent domain policy (blocked, allowlisted, or open) checked on every navigation, independent of capability.
Background jobs report back on their own: a long-running command runs detached and survives an app restart; when it finishes or is stopped, the agent wakes automatically, reads the result with read-only tools, and reports back inline in the same thread that started it.
The sandbox boundary never turns off: every file and shell action is checked against the active project's sandbox root, and that check still runs in Bypass mode (which only skips approval prompts, never containment). With no real project attached, there is no implicit fallback location to explore.
Drift quarantine: if a registered connection's tools change shape unexpectedly (schema drift, upstream definition change), the changed/new tool is automatically quarantined to zero capability for everyone until an administrator re-approves it.
Inline approvals: when a grant requires human sign-off, the approval happens inline in the conversation ("Allow once," "Allow for this session," "Deny"), never a disruptive modal.`,
  },
  {
    slug: "skills",
    title: "Skills",
    aiText: `Skills — a small, named, reusable piece of knowledge the agent saves and later finds and follows on its own. Not a plugin or executable code — plain text, written like briefing a colleague.
Four fields: name (short identifier), trigger (one sentence describing when it applies, matched by search, never shown to the model as an instruction), content (the real procedure, up to 6,000 characters), scope (global = every repo, or repo = this one only; a repo-scoped skill overrides a global one of the same name). Up to 60 skills per scope; hitting the cap evicts the least-recently-updated one, not a hard rejection.
Four always-available tools: save_skill (create/update, fires only on an explicit user request, never the agent's own initiative), search_skills (fuzzy-matches a task-shaped query against name+trigger, returns a short list not full content), load_skill (loads one skill's full content by exact name), list_skills (browses every saved skill with no query needed).
Four ways to create one: ask the agent mid-conversation ("remember this as a skill"), fill out a manual form (with file-attach extraction for PDF/Word/text), upload a portable SKILL.md file (the same convention other agent tools use), or ask Kryex to design and save one from a plain-language description.
Attaching a skill to one message sends only its NAME — the server re-resolves the real, current, enabled content itself, the same lookup load_skill uses, so a stale or tampered client can never make the agent follow fake content as if it were a real saved skill.
A fresh install seeds one example skill so the list isn't empty on day one, explicitly meant to be edited or deleted.`,
  },
  {
    slug: "memory",
    title: "Memory & Project Instructions",
    aiText: `Memory & Project Instructions — two separate systems: standing rules for HOW the agent behaves (loaded automatically every turn), and what it has actually learned from working in a given project (carried forward across every future session against that project, not just remembered for today's conversation).
Standing project instructions: a KRYEX.md, AGENTS.md, or .kryexrules file (checked in that order, first match wins — a repo already using another tool's convention is picked up with zero setup), capped at 8,000 characters. Three scopes, all loaded additively: global (machine-wide, every repo), root (the active repo's own file, every turn), nested (a subdirectory's own file, applied only when a change touches that subtree, closest file wins). Editing the file — by hand or via the agent — goes through the same approval gate as any other file write.
Remembered corrections: every real denial paired with feedback on a gated action becomes a durable, per-project rule, re-applied on every future turn against that project, in every session, not just the one it happened in. Short non-generalizable feedback ("no", "cancel") isn't stored; a repeated correction reinforces one entry rather than duplicating. Capped at 30 rules per project, least-reinforced evicted first.
Cross-session failed-attempt memory: when the same failure genuinely recurs enough times to be a confirmed dead end, it's recorded per project — a brand-new, unrelated session against that same project starts already aware of it, rather than rediscovering the same dead end from scratch. Capped at 20 per project.
Checkpoints: before a risky action, the agent snapshots what it was about to do and why; if it gets stuck, recovery reinjects the original goal into a clean context alongside that checkpoint's own reason, instead of continuing from an already-polluted, stuck trajectory.
Stated honestly: these are real, structural mechanisms for two specific, documented recurring-failure classes, not a claim the agent can never repeat any mistake under any circumstance.`,
  },
  {
    slug: "governed-web-research",
    title: "Governed Web Research",
    aiText: `Governed Web Research — a dedicated web_research tool that searches, fetches, and extracts across multiple pages in parallel and hands the model cited sources — the real search-fetch-extract-synthesize loop, governed through the identical connection/grant/audit architecture as a database or the Browser tool (a second instantiation of one system, not a separate one).
Different from the Browser pane on purpose: the Browser tool drives one visible tab for local dev work, assuming a human is watching; web research is headless, fetching many pages in parallel with nobody watching any of them.
Governance: capability labels collapse to NO ACCESS (explicit deny), OBSERVE (search and read — the level almost every grant is), and FULL CONTROL (reserved — there's no write capability for this read-only tool, so no fake distinction is invented). Domain policy (blocked / allowlist / full) is the identical mechanism the Browser tool already uses, checked per fetched URL.
Search backends, swappable per connection, zero code change: the built-in option (DuckDuckGo/Google/Bing via one library, zero cost/signup), a self-hosted SearXNG instance, or a fully custom internal endpoint — a regulated customer who can't allow public search scraping swaps a config value, not a deploy.
Network safety: every fetch passes a resolved-IP check (not hostname string matching, so a DNS rebind to a private address is still caught) blocking loopback/private/link-local ranges and the cloud metadata address, independent of domain policy. robots.txt is respected; per-page size/time caps and a per-turn page cap bound cost and blast radius. Kryex's own allowlist is enforced regardless of what a customer's own network egress controls already block.
Per-URL re-gating: policy is checked fresh immediately before each individual page fetch, never once for a whole multi-page call — a policy change mid-call only affects fetches that happen after it, never retroactively invalidating pages already fetched.
Prompt injection: every fetched piece of content (full page text AND search snippets) is labeled as data distinct from instructions, plus text resembling an injection pattern is stripped before it reaches the model — defense in depth, not one layer alone.
Audit: one event per URL touched (the search call, and each individual fetch), with the query/URL and search backend used, into the same hash-chained log as everything else.
Stated honestly: every free search backend carries a real per-source-IP rate limit — true of every provider in the industry, not a Kryex gap. Mitigated by automatic retry, multi-engine querying, and the option to point at a self-hosted or paid backend for guaranteed capacity.`,
  },
  {
    slug: "subagents",
    title: "Subagents & Parallel Delegation",
    aiText: `Subagents & Parallel Delegation — delegate_task always described itself as parallel-friendly, but multiple calls in one turn used to run one after another on a single thread, zero wall-clock benefit. Fixed: 2+ delegate_task calls in the same turn are now collected up front and run genuinely concurrently, each on its own worker thread, results attributed back to the correct call once every thread finishes. Every other tool (edits, approvals, run_command) keeps its exact existing one-at-a-time order — only delegate_task calls run together, and only when there are 2 or more. A single delegate_task call is completely unaffected.
Two roles, identical read-only tool set (read_file, list_files, search_code, directory_tree), different deliverable: explorer reports back findings; planner investigates enough to design a concrete plan — a one-line summary, ordered steps naming real files, and open risks — and cannot edit, run commands, delegate further, or ask the user anything.
A planner's plan doesn't stay buried as tool-result text: the lead agent is instructed to turn it directly into a real submit_plan call as its very next action, and a mechanical backstop forces one more turn to fix it if that doesn't happen, so a real plan never silently renders as plain chat text.
Making concurrency safe required three locks, each a no-op cost for the common single-subagent case: one serializes the actual conversation-stream writes so two subagents finishing at once can't corrupt the event stream; one makes the per-turn spawn-cap check atomic so two threads can't both slip past it at the same instant; one ensures two subagents that both need human approval in the same turn take turns rather than overwriting each other's pending request.
Caps raised now that concurrency is real: the per-turn subagent spawn cap went from 3 to 5 (matching published multi-agent research systems' observed useful range), and the per-subagent tool-call limit was raised after confirming the old limit wasn't enough for a real repo-scale investigation. The lead agent is actively steered to split independent research into separate delegate_task calls in the same turn, and to prefer planner over explorer when the ask is for a plan, not just findings.`,
  },
  {
    slug: "bring-your-own-model",
    title: "Bring Your Own Model",
    aiText: `Bring Your Own Model — BYOM is the foundation the whole gateway and context system is designed around, not a feature toggle.
Supported providers today: Anthropic (native API or Azure AI Foundry, API key), OpenAI (API key), Azure OpenAI (API key), Mistral (API key), Google Gemini (API key), Amazon Bedrock (AWS access/secret credentials + region, for AWS-standardized customers), Ollama (fully local, no key needed), LM Studio (fully local, no key needed).
Fully local inference (Ollama/LM Studio) is the concrete form of "data never leaves your walls" for the most security-conscious customers — zero network egress required for inference at all, which is what makes full air-gap operation possible.
Credentials are never displayed once saved — masked to a trailing few characters even to an administrator. A model can be edited (endpoint, label, settings) without re-exposing the secret already on file.
Switching a model between providers requires no code change — the agent's tool-calling format is translated live between the OpenAI-style wire format the client always speaks and whatever the upstream provider needs, including full translation between OpenAI's and Anthropic's incompatible tool-calling and streaming formats.
A fully self-hosted, BYOM-only deployment is first-class, not a degraded fallback. Kryex Server's own hosted Model Gateway (a curated model pool) is additive, never mandatory.`,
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
Where Kryex sits: Kryex Code's own Model Gateway runs inside the customer's own infrastructure, the same footprint an APIM layer already occupies — not a separate perimeter to reconcile against it. This is stated as an architectural fact about how Kryex's own Model Gateway works, NOT a certified/pre-built integration with any specific APIM vendor — always described with that caveat, never oversold as a tested plugin.
MCP gateways: the API Management industry is independently converging on the same problem Kryex already solves for MCP — most API gateway vendors are adding MCP features because, without governance, organizations get unaudited tool access, credential sprawl, and no visibility into agent-to-tool traffic. Kryex governs every MCP server it connects to the same way, using the same grant model and audit trail as every other connection type — see the Tool Calling guide.`,
  },
  {
    slug: "deployment-modes",
    title: "How It Deploys",
    aiText: `How It Deploys — Kryex is the agent. There's no separate client to trust and no other path in.
There's nothing to configure — Kryex already is the client. Every read, write, and execute already runs through Kryex's own Tool Proxy, then the Policy Decision Point (PDP), which resolves it against the developer's live grant before it executes. This is structural, not agent-mediated: there's no separate route a prompt or a tool call could take instead, so there's nothing for a user or a model to talk its way around.
MCP servers are a connection type, not a deployment path — a separate concept covered in Tool Calling & Governed Actions. Kryex connects to and governs MCP servers the same way it governs a database or a browser: same grant model, same audit trail.
Bring your own model still applies: Kryex's own Model Gateway governs whichever provider a customer already pays for — being the agent doesn't mean picking the model for them.`,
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
Adaptive tool loading: tool schemas compete for the same context window as the conversation, so Kryex loads them adaptively instead of sending the whole catalog up front — always (kept loaded), on_demand (loaded only when the agent reaches for it), or auto (decided per tool from the model's own calibrated window). A local semantic search (search_tools) still finds the right tool from a paraphrased request even when its full definition isn't currently loaded.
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
