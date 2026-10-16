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

const PATH = "/ai-coding-agent-governance";
const DESC =
  "How to govern AI coding agents in an enterprise: least-privilege access, authorization before execution, command policy, MCP tool approval, model control and an audit trail. A checklist for security teams.";

export const metadata: Metadata = pageMeta({
  title: "AI Coding Agent Governance: An Enterprise Checklist | Kryex",
  description: DESC,
  path: PATH,
  card: "Governing AI coding agents in the enterprise.",
  kicker: "Guide",
  type: "article",
});

/* Control → why it matters → how Kryex does it. Product facts only. */
const CONTROLS: { t: string; why: string; how: string }[] = [
  {
    t: "Least-privilege access, per person",
    why: "An agent acts with whatever access it's given. Without per-person grants, every developer's agent effectively holds the team's keys.",
    how: "People get READ, WRITE or ADMIN per database and per MCP tool. Default is deny, and the agent asks in the conversation when it needs more.",
  },
  {
    t: "Authorization before execution",
    why: "Reviewing logs after an agent ran DELETE on production is too late. The check has to sit in front of the action.",
    how: "Kryex Server classifies each governed call and checks it against the person's live grant before it runs. Calls fail closed if the server is unreachable.",
  },
  {
    t: "Credentials held centrally",
    why: "Tokens in local config files leak, outlive the person, and can't be revoked in one place.",
    how: "Credentials are encrypted on Kryex Server per organization and never returned by any API. Revoking access never means touching a laptop.",
  },
  {
    t: "A command policy for every machine",
    why: "Shell commands are the widest blast radius an agent has.",
    how: "Allow, Ask or Block per command category — destructive deletes, Git history rewrites, disk and system — in every mode, Bypass included. Lockable on devices, even offline.",
  },
  {
    t: "Approved tools only",
    why: "MCP servers expose dozens of tools, and a tool's behaviour can change upstream without notice.",
    how: "Discovered tools stay quarantined until an admin approves a READ, WRITE or ADMIN tier. A tool whose definition changes goes back to quarantine.",
  },
  {
    t: "Human approval where it matters",
    why: "Some actions should always have a person in the loop, without blocking the rest of the work.",
    how: "Requests and held calls land in one admin inbox. Approving a held call runs exactly that call, nothing more.",
  },
  {
    t: "Control over models and spend",
    why: "Unapproved models are shadow AI, and unlimited usage is an open budget.",
    how: "Admins choose which models each person can use and set per-person token limits, with usage by model over time.",
  },
  {
    t: "Evidence for every decision",
    why: "Auditors and incident responders need to know who allowed what, when.",
    how: "Every governed decision goes to a hash-chained, append-only audit log, filterable and exportable to CSV.",
  },
];

const FAQS: Faq[] = [
  {
    q: "What is AI coding agent governance?",
    a: "AI coding agent governance is the set of controls that decide what an autonomous coding agent may access and do, enforce those decisions before actions run, and record them. It covers per-person access, credentials, command policy, tool approval, model access and audit.",
  },
  {
    q: "Why isn't a model gateway enough to govern coding agents?",
    a: "A model gateway governs the prompt going out and the completion coming back. A coding agent's risk is in what it executes — a SQL write, a shell command, a call to an MCP tool. Governing agents means authorizing those actions before they run, which is what Kryex Server does.",
  },
  {
    q: "How do you stop an AI coding agent from deleting production data?",
    a: "Give the person only READ on production and authorize every statement before it executes. In Kryex, a write by someone with read-only access is blocked before it reaches the database, and the agent can request WRITE with a reason for an admin to decide.",
  },
  {
    q: "Can coding agents be governed without slowing developers down?",
    a: "Yes, when routine work is allowed by default and only risky actions need a decision. In Kryex, READ actions and allowed commands run without prompts, while writes, admin actions and blocked command categories ask or are refused.",
  },
];

export default function GovernancePage() {
  const article = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: "Governing AI coding agents in the enterprise",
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
              <span className="pd-kicker"><I.Shield className="ico" />Guide</span>
              <h1>
                Governing AI coding agents in the enterprise.{" "}
                <span className="pd-muted">Eight controls your security team will ask for.</span>
              </h1>
              <p className="pd-lede">
                Coding agents now edit code, query databases and run commands on their own. Governing
                them means deciding what each agent may touch, enforcing it before every action, and
                keeping evidence of every decision.
              </p>
              <p className="gd-updated">Updated 16 October 2026</p>
            </div>
          </div>
        </header>

        <section className="pd-sec" id="shift">
          <div className="wrap gd-wrap">
            <div className="pd-head">
              <span className="pd-eyebrow">The shift</span>
              <h2 className="pd-h2">The risk moved from the prompt to the action.</h2>
            </div>
            <div className="gd-prose">
              <p>
                Early AI assistants suggested code; a person decided what to run. Coding agents
                execute. The moment an agent can run an <code>ALTER TABLE</code>, a{" "}
                <code>git push --force</code> or a production deploy, governing only the model call
                covers half the problem.
              </p>
              <p>
                The controls below are what security teams ask for before they approve a coding agent
                for engineers, with how <Link href="/kryex-admin">Kryex Admin</Link> and{" "}
                <Link href="/kryex-code">Kryex Code</Link> provide each one. Before you compare
                vendors, check <Link href="/ai-agent-policy-enforcement">where each one enforces its policy</Link> — on a server,
                or in a file on the laptop.
              </p>
            </div>
          </div>
        </section>

        <section className="pd-sec" id="controls">
          <div className="wrap gd-wrap">
            <div className="pd-head">
              <span className="pd-eyebrow">Checklist</span>
              <h2 className="pd-h2">Eight controls for governing coding agents.</h2>
            </div>
            <div className="gd-steps">
              {CONTROLS.map((c) => (
                <div className="gd-step" key={c.t}>
                  <div>
                    <h3>{c.t}</h3>
                    <p>{c.why}</p>
                  </div>
                  <div>
                    <span className="gd-step-k">In Kryex</span>
                    <p>{c.how}</p>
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
            <h2 className="pd-h2">Put these controls in place this week.</h2>
            <div className="pd-ctas">
              <Link className="btn btn-primary" href="/demo">Book a demo</Link>
              <Link className="btn btn-outline" href="/kryex-admin">
                See Kryex Admin <I.ArrowRight className="ico" />
              </Link>
            </div>
          </div>
        </section>
      </main>
      <Footer />
      <AskAssistant pageLabel="AI coding agent governance" />
      <JsonLd data={article} />
      <JsonLd data={faqSchema(FAQS)} />
      <JsonLd data={breadcrumbs([{ name: "Home", path: "/" }, { name: "AI coding agent governance", path: PATH }])} />
    </>
  );
}
