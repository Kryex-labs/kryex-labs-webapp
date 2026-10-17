import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import Link from "next/link";
import * as I from "@/components/Icons";
import DocsPageHead from "@/components/DocsPageHead";
import DocsCaseStudy from "@/components/DocsCaseStudy";

export const metadata: Metadata = pageMeta({
  title: "Kryex & API Management (APIM) — Kryex Docs",
  description:
    "Kryex is a coding agent, not an API Management layer. It works alongside your APIM and governs what the agent actually does — the part APIM was never built to see.",
  path: "/docs/en/api-management",
  kicker: "Docs",
});

export default function ApiManagement() {
  return (
    <>
      <DocsPageHead
        icon={I.Server}
        kicker="Models"
        title="Kryex isn't an API Management layer. It works alongside yours."
        lede="Most enterprises already run an API Management (APIM) gateway. Kryex is a coding agent, so it doesn't replace APIM: it governs what its own agent does — the part a general-purpose APIM layer was never built to see — and sits alongside whichever one you already run."
      />

      <h2 id="what-apim-is">What API Management actually is</h2>
      <p>
        API Management is the enterprise discipline of governing an organization&apos;s entire API
        surface — REST, GraphQL, SOAP, gRPC — from one control plane: authentication, rate
        limiting, request routing, a developer portal, centralized observability, and lifecycle
        management across every API the company exposes, internally or externally. Most
        enterprises with more than a handful of services already run one, often for years before
        AI entered the picture.
      </p>

      <h2 id="the-gap">Why a general-purpose APIM layer isn&apos;t enough for AI</h2>
      <p>
        API Management platforms were built for a traffic shape that doesn&apos;t match how LLMs
        actually behave. They have no native concept of token-based cost, no way to meaningfully
        rate-limit a streaming response, no per-model routing logic, and no visibility into what a
        prompt or completion actually contains. This is a real, industry-recognized gap, not a
        Kryex opinion — API Management vendors broadly have been adding AI-specific extensions to
        their platforms precisely because the base product didn&apos;t originally cover AI
        workloads at all. The industry term for this newer, AI-specific layer is an{" "}
        <strong>AI gateway</strong> — a distinct category from a traditional API gateway, even when
        the same vendor ships both.
      </p>

      <DocsCaseStudy
        title="Model traffic vs. tool-call traffic — two different governance problems"
        problem="An APIM layer (or even a bolt-on AI gateway) can inspect and rate-limit the model call — the prompt going out, the completion coming back. But it has no concept of what that model's output then goes on to DO. A completion that results in an agent running a SQL DELETE looks, to an API gateway, identical to one that results in a code comment."
        solution="Kryex governs both halves explicitly and separately: the Model Gateway covers exactly the AI-gateway problem (auth, live quota, model access, wire-format translation — see the Model Gateway guide), and the Tool Proxy covers the execution itself — classifying and authorizing the actual action an agent is about to take, before it runs."
        impact="An organization gets the traffic-shaping an AI gateway provides AND the execution-boundary enforcement no API or AI gateway on the market provides today, without standing up two unrelated systems that don't share a grant model or an audit trail."
      />

      <h2 id="where-kryex-sits">Where Kryex actually sits in your stack</h2>
      <p>
        Kryex Code&apos;s own Model Gateway is the chokepoint every model call it makes runs
        through — authentication, live quota, model access, and wire-format translation (see the{" "}
        <Link href="/docs/en/model-gateway">Model Gateway</Link> guide). It runs inside your own
        infrastructure, the same footprint your APIM layer already occupies, not a separate
        perimeter you have to reconcile against it. Your APIM layer keeps doing what it&apos;s
        good at: network-edge policy across your whole API estate. Kryex handles what sits
        underneath, specifically for AI: per-user model access, live quota, and — the part no APIM
        product covers — authorizing the tool call itself.
      </p>
      <div className="docs-callout">
        <I.Alert className="ico" />
        <p>
          <strong>Stated precisely, not oversold:</strong> this describes how Kryex Code&apos;s own
          Model Gateway is architected, not a certified or pre-built plugin for a specific APIM
          vendor. Talk to the team about your exact topology before assuming a specific APIM
          product&apos;s policies compose cleanly with Kryex&apos;s.
        </p>
      </div>

      <h2 id="mcp-gateways">MCP servers and the &ldquo;MCP gateway&rdquo; category</h2>
      <p>
        The API Management industry is independently converging on the same problem Kryex already
        solves for MCP: a growing share of API gateway vendors are shipping MCP-specific features,
        and dedicated &ldquo;MCP gateway&rdquo; products already exist, precisely because without
        one, organizations get unaudited tool access, credential sprawl, and zero visibility into
        agent-to-server traffic. Kryex governs every MCP server it connects to the same way — see{" "}
        <Link href="/docs/en/tool-calling">Tool Calling &amp; Governed Actions</Link> — with the
        same grant model and audit trail as every other connection type, not a separate system.
      </p>
    </>
  );
}
