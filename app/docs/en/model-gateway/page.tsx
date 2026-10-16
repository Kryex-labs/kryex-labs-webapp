import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import Link from "next/link";
import * as I from "@/components/Icons";
import DocsPageHead from "@/components/DocsPageHead";
import DocsCaseStudy from "@/components/DocsCaseStudy";
import JsonLd from "@/components/JsonLd";
import { faqSchema } from "@/components/FaqList";
import type { Faq } from "@/lib/faq";

export const metadata: Metadata = pageMeta({
  title: "Model Gateway for AI Coding Agents — Kryex Docs",
  description:
    "The Kryex Model Gateway: one OpenAI-compatible API in front of 20+ model providers, with per-user model access, token quotas, prompt caching, usage tracking and no prompt storage.",
  path: "/docs/en/model-gateway",
  kicker: "Docs",
});

/* Every fact on this page is traced to Kryex Server (gateway.py,
   quota.py, model_config.py) and the admin console's LLM config, Access
   & quotas and Usage pages — checked 16 Oct 2026. Deliberately NOT
   claimed: native AWS Bedrock (SigV4) or local models in the gateway
   (those run through the desktop's own keys), automatic failover between
   providers, caller rate limiting, or a stated retention period. */

const CHECKS = [
  { title: "Authenticate", body: "The caller presents a short-lived Kryex license — an RS256-signed token — never a raw provider API key. Clients never see or hold the upstream credentials for gateway models." },
  { title: "Check live account status", body: "Every call re-checks the account, the device and the block list in the database. A suspension in the admin console takes effect on the very next call, not when the license expires up to 24 hours later." },
  { title: "Resolve model access", body: "Is the model enabled, and is this person either granted it directly or covered by \"Everyone in this organization\"? If not, the call is refused with a clear model-access error." },
  { title: "Enforce quota", body: "The most specific limit wins: a per-person override for that model, then the model's default limit, then the person's shared token pool or their tier's default. Only one layer is charged per call." },
  { title: "Proxy the call", body: "The request is translated to the provider's own format where needed — Anthropic Messages or Gemini — and streamed back in the shape the client expects." },
  { title: "Record usage", body: "Tokens in and out, cached tokens, latency and outcome are recorded against the person and the model. Accounting is built so it can never break a completion." },
];

const NATIVE = ["Anthropic", "Google Gemini", "Azure OpenAI"];
const COMPATIBLE = [
  "OpenAI", "OpenRouter", "Mistral", "DeepSeek", "Groq", "Together", "Fireworks", "Cohere", "xAI",
  "Perplexity", "Cerebras", "DeepInfra", "NVIDIA", "AWS Bedrock (API key)", "any OpenAI-compatible endpoint, including your own",
];

const FAQS: Faq[] = [
  {
    q: "What is an AI gateway for coding agents?",
    a: "An AI gateway sits between developers' tools and model providers. It authenticates every call, decides who may use which model and how much, holds the provider keys, and records usage. In Kryex this is the Model Gateway, part of Kryex Server.",
  },
  {
    q: "Does the Kryex Model Gateway store prompts or completions?",
    a: "No. The gateway records usage metadata — token counts, latency and outcome — not the content of prompts or completions, and it keeps no conversation state between requests.",
  },
  {
    q: "Which model providers does the Kryex Model Gateway support?",
    a: "OpenAI, Anthropic, Google Gemini, Azure OpenAI, OpenRouter, Mistral, DeepSeek, Groq, Together, Fireworks, Cohere, xAI, Perplexity, Cerebras, DeepInfra, NVIDIA, AWS Bedrock through its API key, and any OpenAI-compatible endpoint, including your company's own.",
  },
  {
    q: "What happens when a developer runs out of tokens?",
    a: "The gateway answers with a clear quota error that says when the limit resets and lists up to five other models the person can still use. They can request more from inside the app; granting it resolves the request automatically.",
  },
];

export default function ModelGateway() {
  return (
    <>
      <DocsPageHead
        icon={I.Brain}
        kicker="Model Gateway"
        title="Every model call, checked before it ever leaves."
        lede="The Model Gateway is Kryex's governance layer for the brain. Every model call, from every developer, passes through it before reaching a provider: one API for your tools, your provider keys kept on the server, and per-person access, quotas and usage."
      />

      <h2 id="on-every-call">What happens on every call</h2>
      <div className="docs-steps">
        {CHECKS.map((c, i) => (
          <div className="docs-step" key={c.title}>
            <span className="docs-step-n">{i + 1}</span>
            <div className="docs-step-body">
              <h3>{c.title}</h3>
              <p>{c.body}</p>
            </div>
          </div>
        ))}
      </div>

      <h2 id="providers">One API, many providers</h2>
      <p>
        Clients talk to the gateway in one format — the OpenAI-compatible chat completions API —
        whichever provider serves the model. The gateway translates to Anthropic&apos;s Messages
        API (including tools, images and PDFs) and to Gemini&apos;s native API, and streams
        responses back as server-sent events. Admins add a provider once in{" "}
        <strong>LLM config</strong>, test the connection, and the provider key is stored encrypted
        with the organization&apos;s own key.
      </p>
      <div className="docs-table-wrap">
        <table className="docs-table">
          <thead><tr><th>How it connects</th><th>Providers</th></tr></thead>
          <tbody>
            <tr><td>Native APIs</td><td>{NATIVE.join(", ")}</td></tr>
            <tr><td>OpenAI-compatible</td><td>{COMPATIBLE.join(", ")}</td></tr>
          </tbody>
        </table>
      </div>
      <p>
        Local models (Ollama, LM Studio) and AWS Bedrock with AWS credentials run on the
        developer&apos;s machine through Kryex Code&apos;s own keys, not through the gateway — see{" "}
        <Link href="/docs/en/bring-your-own-model">Bring Your Own Model</Link>.
      </p>

      <h2 id="access">Who can use which model</h2>
      <p>
        A model is usable only when it&apos;s <strong>enabled</strong> and the person is covered —
        either everyone in the organization, or only selected people. New models start disabled, so
        adding one never exposes it by accident. Grants are managed per person in{" "}
        <strong>Access &amp; quotas</strong>.
      </p>

      <h2 id="quotas">Quotas that explain themselves</h2>
      <div className="docs-table-wrap">
        <table className="docs-table">
          <thead><tr><th>Layer</th><th>What it limits</th></tr></thead>
          <tbody>
            <tr><td>Per-person override</td><td>One person&apos;s tokens on one model, over a rolling window of hours.</td></tr>
            <tr><td>Model default</td><td>Every person&apos;s tokens on that model, over a rolling window.</td></tr>
            <tr><td>Shared pool</td><td>A person&apos;s total across models — their own pool, or their tier&apos;s default for the organization.</td></tr>
          </tbody>
        </table>
      </div>
      <p>
        Limits reset either <strong>daily at midnight UTC</strong> or on a <strong>rolling</strong>{" "}
        window that starts from first use. When someone reaches a limit, the gateway says exactly
        when it resets and which other models they can still use. Successful responses carry the
        person&apos;s current usage, so the client can show it before they reach the limit.
      </p>

      <h2 id="requesting-more">Requesting more access, without friction</h2>
      <p>
        When a developer hits a quota or access wall, they can request more directly from the
        client. The request lands in the administrator&apos;s inbox; granting the model or raising
        the limit unblocks the person immediately and resolves the request automatically, and the
        person is told by email. Only one request per person and model can be pending at a time.
      </p>

      <h2 id="caching">Prompt caching on Anthropic models</h2>
      <p>
        For Anthropic models, the gateway marks the stable parts of each request — the tool list,
        the system prompt and the conversation so far — for the provider&apos;s prompt cache, so a
        long agent session doesn&apos;t pay full price for the same context on every turn. Cached
        tokens are recorded per call and shown in usage.
      </p>

      <h2 id="data">What the gateway keeps</h2>
      <p>
        Usage metadata only: who called which model, tokens in and out, cached tokens, latency and
        whether it succeeded. The gateway does not store prompt or completion content and holds no
        conversation state between requests. Admins read usage by model and by person over a day,
        7, 14 or 30 days, or a custom range, and export it to CSV.
      </p>

      <div className="docs-callout">
        <I.Shield className="ico" />
        <p>
          The Model Gateway governs the <strong>brain</strong> — the prompt and completion. What
          the model&apos;s output is then used to do is the Tool Proxy&apos;s job, covered in{" "}
          <Link href="/docs/en/tool-calling">Tool Calling &amp; Governed Actions</Link>. Together
          they&apos;re the two chokepoints described in{" "}
          <Link href="/docs/en/how-kryex-works">How Kryex Works</Link>.
        </p>
      </div>

      <h2 id="case-study">Why the live check, specifically</h2>
      <DocsCaseStudy
        title="Suspending someone should mean something immediately"
        problem="Most token-based auth trusts a claim baked into the token at issuance — a license or session token can be valid for hours after an administrator decides someone shouldn't have access anymore. That gap between 'admin clicked suspend' and 'access actually stops' is exactly where damage happens."
        solution="The Model Gateway re-checks account status live, on the actual request — never from a cached claim inside the license. A suspension takes effect on the very next call, not after a token expires up to 24 hours later."
        example="An administrator suspends a departing contractor at 2:00 PM. Under a cached-claim approach, their still-valid license keeps working until it naturally expires — potentially the next day. Under Kryex, their very next model call is denied at 2:00 PM."
        impact="Administrative control is immediate, not eventual — the gap between a decision and its effect is one request, not up to a day."
      />

      <h2 id="faq">Questions</h2>
      {FAQS.map((f) => (
        <div key={f.q}>
          <h3>{f.q}</h3>
          <p>{f.a}</p>
        </div>
      ))}

      <div className="docs-callout">
        <I.Server className="ico" />
        <p>
          The Model Gateway is Kryex&apos;s equivalent of what the industry calls an{" "}
          <strong>AI gateway</strong> — a distinct layer from a traditional API Management (APIM)
          gateway. If your organization already runs one, see{" "}
          <Link href="/docs/en/api-management">Kryex &amp; API Management (APIM)</Link>{" "}
          for how the two fit together.
        </p>
      </div>

      <JsonLd data={faqSchema(FAQS)} />
    </>
  );
}
