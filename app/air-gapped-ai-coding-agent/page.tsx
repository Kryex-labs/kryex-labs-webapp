import type { Metadata } from "next";
import Link from "next/link";
import "../product.css";
import "../guide.css";
import Nav from "@/components/Nav";
import Footer from "@/components/Footer";
import AskAssistant from "@/components/AskAssistant";
import JsonLd from "@/components/JsonLd";
import FaqList, { faqSchema } from "@/components/FaqList";
import * as I from "@/components/Icons";
import type { Faq } from "@/lib/faq";
import { pageMeta, breadcrumbs, SITE_URL } from "@/lib/seo";

const PATH = "/air-gapped-ai-coding-agent";
const DESC =
  "What it takes to run an AI coding agent fully air-gapped or self-hosted: local models, credentials that stay on your servers, authorization before execution, and an audit trail you own.";

export const metadata: Metadata = pageMeta({
  title: "Air-Gapped AI Coding Agent: How to Run One Securely | Kryex",
  description: DESC,
  path: PATH,
  card: "Running an AI coding agent air-gapped.",
  kicker: "Guide",
  type: "article",
});

/* Requirement → how Kryex meets it. Facts only from the shipping product
   and the approved Enterprise positioning (runs only the models you
   connect; nothing requires Kryex Labs' servers to be reachable). */
const REQS: { t: string; need: string; how: string }[] = [
  {
    t: "Every component inside your network",
    need: "The agent, the server that authorizes its actions and the admin console all have to run on infrastructure you control, with no dependency on a vendor's cloud.",
    how: "Kryex Code, Kryex Server and Kryex Admin all deploy in your VPC or fully air-gapped. Nothing requires Kryex Labs' servers to be reachable.",
  },
  {
    t: "Models that run where your code is",
    need: "An air-gapped agent can only call models inside the boundary — self-hosted open models or your company's private endpoint.",
    how: "Enterprise runs only the models you connect: local models through Ollama or LM Studio, or any OpenAI-compatible endpoint inside your walls.",
  },
  {
    t: "Credentials that never reach a laptop",
    need: "Database passwords and API tokens on developer machines are the first thing a security review flags.",
    how: "Credentials for governed systems are encrypted on Kryex Server, sealed per organization. The desktop only sends which tool and which arguments.",
  },
  {
    t: "Authorization before execution",
    need: "Logging what an agent did is not enough when it can write to production. The decision has to happen before the action runs.",
    how: "Every database statement, MCP tool call, browser and web action is checked against the person's live grant on the server first. Default is deny.",
  },
  {
    t: "Control over commands on every machine",
    need: "Shell access is where agents can do the most damage, and policy has to hold even when a laptop is offline.",
    how: "Admins set Allow, Ask or Block per command category, can turn shell commands off entirely, and can lock the policy on devices, even offline.",
  },
  {
    t: "An audit trail you own",
    need: "Regulated teams need evidence of every decision, stored in their own environment.",
    how: "Every governed decision is written to a hash-chained, append-only audit log in your deployment, with a live view, filters and CSV export.",
  },
];

const FAQS: Faq[] = [
  {
    q: "Can an AI coding agent work without internet access?",
    a: "Yes, if the agent, its authorization server and its models all run inside your network. Kryex supports this: in an air-gapped Enterprise deployment it runs only the models you connect, such as local models through Ollama or LM Studio or your own OpenAI-compatible endpoint.",
  },
  {
    q: "What is the difference between self-hosted and air-gapped?",
    a: "Self-hosted means the software runs on infrastructure you control, which may still reach the internet. Air-gapped means that environment has no connection to outside networks at all. Kryex Enterprise supports both: deployed in your VPC, or fully air-gapped.",
  },
  {
    q: "Which models can an air-gapped coding agent use?",
    a: "Only models that run inside the boundary — open models served locally, or a private endpoint your company hosts. Kryex Code works with Ollama, LM Studio and any OpenAI-compatible endpoint.",
  },
  {
    q: "How do you audit an AI agent in an air-gapped environment?",
    a: "The audit log has to live inside the boundary too. In Kryex, Kryex Server writes every governed decision to a hash-chained, append-only log in your own deployment, and admins review and export it from Kryex Admin.",
  },
];

export default function AirGappedPage() {
  const article = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: "Running an AI coding agent air-gapped",
    description: DESC,
    url: `${SITE_URL}${PATH}`,
    author: { "@type": "Organization", name: "Kryex Labs", url: SITE_URL },
    publisher: { "@type": "Organization", name: "Kryex Labs", logo: { "@type": "ImageObject", url: `${SITE_URL}/kryex-logo.png` } },
    datePublished: "2026-10-16",
    dateModified: "2026-10-16",
  };

  return (
    <>
      <Nav />
      <main id="page-content">
        <header className="pd-hero">
          <div className="wrap">
            <div className="pd-hero-head">
              <span className="pd-kicker"><I.Lock className="ico" />Guide</span>
              <h1>
                Running an AI coding agent air-gapped.{" "}
                <span className="pd-muted">What it takes, and how Kryex does it.</span>
              </h1>
              <p className="pd-lede">
                An AI coding agent that edits code, queries databases and runs commands can work in an
                air-gapped environment — but only if the agent, the server that authorizes its
                actions, its models and its audit trail all live inside your boundary.
              </p>
              <p className="gd-updated">Updated 16 October 2026</p>
            </div>
          </div>
        </header>

        <section className="pd-sec" id="why">
          <div className="wrap gd-wrap">
            <div className="pd-head">
              <span className="pd-eyebrow">Why it&apos;s hard</span>
              <h2 className="pd-h2">Most coding agents assume the cloud.</h2>
            </div>
            <div className="gd-prose">
              <p>
                Most coding agents send your code to a hosted model, keep credentials in local
                configuration files, and record what happened — if at all — after it happened. For
                any team whose code can&apos;t leave the building, that rules them out.
              </p>
              <p>
                An agent that runs air-gapped has to meet six requirements. Here they are, with how{" "}
                <Link href="/kryex-code">Kryex Code</Link> and <Link href="/kryex-admin">Kryex Admin</Link> meet each one.
              </p>
            </div>
          </div>
        </section>

        <section className="pd-sec" id="requirements">
          <div className="wrap gd-wrap">
            <div className="pd-head">
              <span className="pd-eyebrow">Requirements</span>
              <h2 className="pd-h2">Six requirements for an air-gapped coding agent.</h2>
            </div>
            <div className="gd-steps">
              {REQS.map((r) => (
                <div className="gd-step" key={r.t}>
                  <div>
                    <h3>{r.t}</h3>
                    <p>{r.need}</p>
                  </div>
                  <div>
                    <span className="gd-step-k">In Kryex</span>
                    <p>{r.how}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="pd-sec" id="questions">
          <div className="wrap gd-wrap">
            <div className="pd-head">
              <span className="pd-eyebrow">Questions</span>
              <h2 className="pd-h2">Common questions.</h2>
            </div>
            <FaqList items={FAQS} />
            <Link className="pd-link" href="/faq">
              All Kryex questions <I.ArrowRight className="ico" />
            </Link>
          </div>
        </section>

        <section className="pd-close">
          <div className="wrap">
            <h2 className="pd-h2">See Kryex running inside your boundary.</h2>
            <div className="pd-ctas">
              <Link className="btn btn-primary" href="/demo">Book a demo</Link>
              <Link className="btn btn-outline" href="/docs/en/deployment-modes">
                How Kryex deploys <I.ArrowRight className="ico" />
              </Link>
            </div>
          </div>
        </section>
      </main>
      <Footer />
      <AskAssistant pageLabel="Air-gapped AI coding agent" />
      <JsonLd data={article} />
      <JsonLd data={faqSchema(FAQS)} />
      <JsonLd data={breadcrumbs([{ name: "Home", path: "/" }, { name: "Air-gapped AI coding agent", path: PATH }])} />
    </>
  );
}
