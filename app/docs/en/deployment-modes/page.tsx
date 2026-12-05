import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import Link from "next/link";
import * as I from "@/components/Icons";
import Deployment from "@/components/Deployment";
import DocsPageHead from "@/components/DocsPageHead";

/* REVISED — this page used to compare three ways to adopt Kryex (Native /
   Gateway / MCP), the last two being ways to bolt Kryex onto a
   third-party editor or agent instead of adopting Kryex Code itself. Per
   repositioning: the product is the coding agent, not a gateway attached
   to someone else's — so there's one path in, not three to weigh against
   each other. MCP as a governed CONNECTION type (an MCP server Kryex
   itself connects to, same as a database or a browser) is a completely
   different concept, still fully supported, and covered below and in the
   Tool Calling guide — this page only ever described how you adopt
   Kryex in the first place, not what it connects to once adopted. */

export const metadata: Metadata = pageMeta({
  title: "Deployment: Self-Hosted and Air-Gapped — Kryex Docs",
  description:
    "Kryex is the agent, with no separate client to trust. Governed systems are reachable only through Kryex Server, as long as their credentials live only there.",
  path: "/docs/en/deployment-modes",
  kicker: "Docs",
});

export default function DeploymentDocs() {
  return (
    <>
      <DocsPageHead
        icon={I.Cpu}
        kicker="How It Deploys"
        title="Kryex is the agent. Governed systems go through one gate."
        lede="Kryex isn't a policy layer bolted onto whichever editor or agent a team already runs. It's self-hosted, and it is the coding agent — so there's nothing to configure. Governed systems are reachable only through Kryex Server, as long as their credentials live only there."
      />

      <h2 id="how-it-works">The live trace</h2>
      <p>
        Every action a developer takes runs through the same two-step check, every time: Kryex&apos;s
        own Tool Proxy classifies the call, then the Policy Decision Point (PDP) resolves it against
        the developer&apos;s live grant before it executes.
      </p>
      <div className="docs-embed">
        <Deployment compact />
      </div>

      <h2 id="why-structural">Why this is structural, not agent-mediated</h2>
      <p>
        There&apos;s no separate client for a developer, or a model, to talk its way around — Kryex
        already is the client. A prompt never has anywhere else to go: it&apos;s classified and
        authorized by the same Tool Proxy →&nbsp;PDP path before it ever reaches a database,
        a command, or a connected tool. See{" "}
        <Link href="/docs/en/how-kryex-works">How Kryex Works</Link> for the full brain-and-hands
        architecture behind this.
      </p>

      <div className="docs-callout">
        <I.Shield className="ico" />
        <p>
          <strong>MCP servers are a connection type, not a deployment path.</strong> Kryex connects
          to and governs MCP servers the same way it governs a database or a browser — same grant
          model, same audit trail — covered in{" "}
          <Link href="/docs/en/tool-calling">Tool Calling &amp; Governed Actions</Link>. That&apos;s
          a separate concept from how you adopt Kryex itself, which this page covers.
        </p>
      </div>

      <h2 id="byom">Any model, still no lock-in</h2>
      <p>
        Being the agent doesn&apos;t mean picking a model for you. Kryex&apos;s own Model Gateway
        governs whichever provider you already pay for — see{" "}
        <Link href="/docs/en/bring-your-own-model">Bring Your Own Model</Link> for the exact
        mechanics.
      </p>
    </>
  );
}
