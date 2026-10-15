import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import Link from "next/link";
import * as I from "@/components/Icons";
import DocsPageHead from "@/components/DocsPageHead";
import DocsCaseStudy from "@/components/DocsCaseStudy";

export const metadata: Metadata = pageMeta({
  title: "Model Gateway for AI Coding Agents — Kryex Docs",
  description:
    "What happens to every single model call before it reaches an upstream provider.",
  path: "/docs/en/model-gateway",
  kicker: "Docs",
});

/* Product doc §10.1 — the six things checked on every model call, in
   order. This is the "brain" side of the brain/hands split — see
   Tool Calling for the "hands" equivalent. */
const CHECKS = [
  { title: "Authenticate", body: "The caller is authenticated via a short-lived Kryex license — not a raw provider API key. Clients never see or hold upstream credentials for gateway-routed models." },
  { title: "Check live account status", body: "A suspension in the admin panel takes effect immediately on the very next call — not after a license expires up to 24 hours later. This live re-check, rather than trusting a cached claim inside the license token, is deliberate: administrative control has to be immediate to be meaningful." },
  { title: "Resolve model access", body: "Is this model enabled at all, and is this specific user either granted access to it directly or covered by an \"open to all\" policy the administrator set?" },
  { title: "Enforce quota", body: "Checking a per-user-per-model override first, falling back to the customer's tier-based daily allowance if no override exists. A user who hits their limit gets a clear, structured response telling them exactly when it resets and how to request more." },
  { title: "Proxy the call", body: "Translating transparently between wire formats where the upstream provider's API shape differs from the client's, and streaming the response back exactly as the client expects." },
  { title: "Record usage", body: "Tokens in, tokens out, latency, and outcome — against that user and model, for both the administrator's usage dashboards and that user's own quota accounting, without ever blocking or slowing the completion the developer is waiting on." },
];

export default function ModelGateway() {
  return (
    <>
      <DocsPageHead
        icon={I.Brain}
        kicker="Model Gateway"
        title="Every model call, checked before it ever leaves."
        lede="The Model Gateway is Kryex's governance layer for the brain — every model call, from every developer, passes through it before reaching an upstream provider. Six things happen, in order, on every single call."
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

      <h2 id="requesting-more">Requesting more access, without friction</h2>
      <p>
        When a developer hits a quota or access wall, the agent can surface a one-click
        &ldquo;request more access&rdquo; affordance directly in the client. That request lands in
        the administrator&apos;s approvals inbox with full context; granting it — or extending the
        user&apos;s quota — both unblocks the user immediately and automatically resolves the
        pending request, so an administrator never has to separately dismiss a request
        they&apos;ve already satisfied through a grant.
      </p>

      <div className="docs-callout">
        <I.Shield className="ico" />
        <p>
          The Model Gateway governs the <strong>brain</strong> — the prompt and completion. It
          doesn&apos;t know or care what the model&apos;s output is used for afterward; that&apos;s
          the Tool Proxy&apos;s job, covered in{" "}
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
    </>
  );
}
