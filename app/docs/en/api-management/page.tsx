import type { Metadata } from "next";
import Link from "next/link";
import * as I from "@/components/Icons";
import DocsPageHead from "@/components/DocsPageHead";
import DocsCaseStudy from "@/components/DocsCaseStudy";

export const metadata: Metadata = {
  title: "Kryex & API Management (APIM) — Kryex Docs",
  description: "Kryex doesn't replace your API Management layer — it's the AI-native governance layer your existing APIM was never built to provide.",
};

export default function ApiManagement() {
  return (
    <>
      <DocsPageHead
        icon={I.Server}
        kicker="Models"
        title="Kryex isn't your API Management layer. It's what APIM is missing."
        lede="Most enterprises already run an API Management (APIM) gateway. Kryex doesn't replace it. It covers the part of AI governance a general-purpose APIM layer was never built to do, and can sit alongside whichever one you already run."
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
        In Gateway deployment mode, Kryex exposes a standard OpenAI-compatible HTTP endpoint (see{" "}
        <Link href="/docs/en/deployment-modes">Deployment Modes</Link>). Architecturally, that
        endpoint is just an HTTP service — it can sit behind whatever APIM layer your organization
        already runs for network-level concerns (WAF, mTLS, multi-region routing, edge rate
        limiting), the same way any other internal service does. Your APIM layer keeps doing what
        it&apos;s good at: network-edge policy across your whole API estate. Kryex handles what sits
        underneath, specifically for AI: per-user model access, live quota, and — the part no APIM
        product covers — authorizing the tool call itself.
      </p>
      <div className="docs-callout">
        <I.Alert className="ico" />
        <p>
          <strong>Stated precisely, not oversold:</strong> this describes how Kryex&apos;s Gateway
          mode is architected — a standard HTTP endpoint that&apos;s compatible with sitting behind
          an existing APIM layer — not a certified or pre-built plugin for a specific vendor. Talk
          to the team about your exact topology before assuming a specific APIM product&apos;s
          policies compose cleanly with Kryex&apos;s.
        </p>
      </div>

      <h2 id="mcp-gateways">MCP mode and the &ldquo;MCP gateway&rdquo; category</h2>
      <p>
        The API Management industry is independently converging on the same problem Kryex&apos;s
        MCP deployment mode addresses: a growing share of API gateway vendors are shipping
        MCP-specific features, and dedicated &ldquo;MCP gateway&rdquo; products already exist,
        precisely because without one, organizations get unaudited tool access, credential
        sprawl, and zero visibility into agent-to-server traffic. Kryex&apos;s{" "}
        <Link href="/docs/en/deployment-modes">MCP mode</Link> and{" "}
        <Link href="/docs/en/tool-calling">Tool Calling &amp; Governed Actions</Link> are Kryex&apos;s
        answer to exactly that category — with the same grant model and audit trail as Native and
        Gateway mode, not a separate system.
      </p>
    </>
  );
}
