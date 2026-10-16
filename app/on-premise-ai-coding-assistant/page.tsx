import type { Metadata } from "next";
import Link from "next/link";
import "../product.css";
import "../guide.css";
import GuidePage from "@/components/GuidePage";
import * as I from "@/components/Icons";
import { pageMeta } from "@/lib/seo";

const PATH = "/on-premise-ai-coding-assistant";
const DESC =
  "What to check before choosing an on-premise or self-hosted AI coding assistant: where models run, where credentials live, how actions are authorized, model choice, rollout and audit.";

export const metadata: Metadata = pageMeta({
  title: "On-Premise AI Coding Assistant: An Enterprise Buyer's Checklist | Kryex",
  description: DESC,
  path: PATH,
  card: "Choosing an on-premise AI coding assistant.",
  kicker: "Guide",
  type: "article",
});

/* A neutral checklist (no competitor claims) with how Kryex answers each
   item. Product facts only; certifications are deliberately not claimed. */
export default function Page() {
  return (
    <GuidePage
      path={PATH}
      crumb="On-premise AI coding assistant"
      description={DESC}
      icon={I.Server}
      h1="Choosing an on-premise AI coding assistant."
      h1Muted="Six questions to ask any vendor."
      lede="Running an AI coding assistant on-premise or in your own cloud keeps code and data inside your walls. But 'self-hosted' can mean many things — so ask exactly what runs where, who holds the credentials, and what stops the agent before it acts."
      updated="2026-10-16"
      why={{
        eyebrow: "Why on-premise",
        h2: "Assistants became agents. The checklist changed.",
        body: (
          <>
            <p>
              The first AI coding assistants completed lines of code. Today&apos;s coding agents run
              commands, query databases and call internal tools. For an on-premise deployment, that
              means the questions go beyond where the model runs: they cover where credentials live,
              how each action is authorized, and what evidence you keep.
            </p>
            <p>
              Use these six questions with any vendor. Under each is how{" "}
              <Link href="/kryex-code">Kryex</Link> answers it. For fully disconnected environments, see{" "}
              <Link href="/air-gapped-ai-coding-agent">running an AI coding agent air-gapped</Link>; for how
              to judge any vendor's controls, see <Link href="/ai-agent-policy-enforcement">where AI agent policy is enforced</Link>.
            </p>
          </>
        ),
      }}
      steps={{
        eyebrow: "Buyer's checklist",
        h2: "Six questions for an on-premise AI coding assistant.",
        items: [
          {
            t: "What runs inside our network — all of it, or part?",
            need: "Some 'self-hosted' offerings keep orchestration, storage or licensing in the vendor's cloud. Ask for every component and every outbound connection.",
            how: "Kryex Code, Kryex Server and Kryex Admin all deploy in your own infrastructure — in your VPC, on-premise or fully air-gapped. Nothing requires Kryex Labs' servers to be reachable.",
          },
          {
            t: "Which models can we run, and where?",
            need: "You should be able to use models you host, and choose who gets which.",
            how: "Enterprise runs only the models you connect: local models through Ollama or LM Studio, or any OpenAI-compatible endpoint you host. Admins grant models per person.",
          },
          {
            t: "Where do database and tool credentials live?",
            need: "If the assistant reads credentials from each laptop, on-premise hosting doesn't solve the biggest exposure.",
            how: "Credentials stay encrypted on Kryex Server, sealed per organization, and never reach the developer's machine.",
          },
          {
            t: "What stops the agent before it acts?",
            need: "Logs after the fact aren't control. Ask how a write to production by someone without write access is prevented — and whether the rule lives on a server or in a file a developer can edit.",
            how: "Every governed action is checked against the person's live READ, WRITE or ADMIN grant on the server before it runs. Default is deny.",
          },
          {
            t: "Can IT roll it out and lock its policy?",
            need: "Enterprise rollout means managed installs and a policy users can't loosen.",
            how: "IT deploys Kryex Code through Intune, Jamf or Group Policy, sets one command policy for every developer's agent, and can lock it on devices, even offline.",
          },
          {
            t: "What evidence do we keep, and where?",
            need: "Auditors need a record of every decision, stored in your environment.",
            how: "A hash-chained, append-only audit log in your own deployment, filterable and exportable to CSV.",
          },
        ],
      }}
      faqs={[
        {
          q: "What is an on-premise AI coding assistant?",
          a: "An on-premise AI coding assistant runs on infrastructure your organization controls — your data center or private cloud — so source code, prompts and credentials don't leave your environment.",
        },
        {
          q: "Is self-hosted the same as on-premise?",
          a: "Mostly. Self-hosted means you run the software yourself, whether in your own data center (on-premise) or in a private cloud account such as your VPC. Air-gapped is the strictest form, with no connection to outside networks.",
        },
        {
          q: "Can an on-premise AI coding assistant use GPT or Claude?",
          a: "Only if your network allows calls to those providers. Fully disconnected deployments use models hosted inside the boundary. Kryex Enterprise runs only the models you connect, whether that's a local model or your company's own endpoint.",
        },
        {
          q: "Is Kryex an on-premise AI coding assistant?",
          a: "Yes. Kryex is a governed AI coding agent whose Enterprise deployment runs entirely in your infrastructure — on-premise, in your VPC or fully air-gapped.",
        },
      ]}
      close={{ h2: "See Kryex running in your own environment.", secondary: { href: "/security", label: "How Kryex keeps it inside" } }}
    />
  );
}
