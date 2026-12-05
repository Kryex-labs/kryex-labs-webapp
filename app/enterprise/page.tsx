import type { Metadata } from "next";
import Link from "next/link";
import { pageMeta } from "@/lib/seo";
import "../mcp-docs.css";
import "../product.css";
import "../guide.css";
import "./enterprise.css";
import Nav from "@/components/Nav";
import AdminConsole from "@/components/product/AdminConsole";
import LaunchVideo from "@/components/LaunchVideo";
import ToolConnectors from "@/components/ToolConnectors";
import Footer from "@/components/Footer";
import KryexCodeLive from "@/components/KryexCodeLive";
import JsonLd from "@/components/JsonLd";
import FaqList, { faqSchema } from "@/components/FaqList";
import Testimonials from "@/components/Testimonials";
import Reveal from "@/components/enterprise/Reveal";
import CountUp from "@/components/enterprise/CountUp";
import * as I from "@/components/Icons";
import { INCIDENTS, STATS, ACTION_PATH, REVIEW_NOW, REVIEW_ROADMAP, ENTERPRISE_FAQS } from "@/lib/agent-risk";

export const metadata: Metadata = pageMeta({
  title: "Kryex Enterprise — The Secure AI Coding Agent, Inside Your Walls",
  description:
    "A coding agent can do everything you can, faster than you can stop it. Kryex checks every database, MCP and browser action against each person's permissions, and every proposed command against your company's rules, before it runs, keeps credentials off laptops, and runs self-hosted or air-gapped.",
  path: "/enterprise",
  card: "A coding agent can do everything you can. Kryex checks every action first.",
  kicker: "Kryex Enterprise",
});

/* Enterprise edition (lib/edition.ts). One story, told in the order a buyer feels it:
   1 own your SDLC → 2 what a coding agent can really do with your access (tension) →
   3 it has already happened: sourced incidents and numbers (proof) → 4 the coding agent built for
   this (relief) → 5 one path for every governed action (how) → 6 watch it refuse (see it) → 7 a complete agent
   that connects anything → 8 ready for your security review → 9 questions → 10 one call to action.
   Facts: lib/agent-risk.ts (sources) and the founders' confirmed product list. Copy says "permissions"
   (the buyer's word) for what the product calls grants. Motion: components/enterprise/Reveal + CountUp,
   below-the-fold only, off under reduced motion. */

const REACH = [
  {
    k: "It runs commands as you.",
    v: (
      <>
        To an agent, <span className="mono">terraform destroy</span> and <span className="mono">DROP TABLE</span>{" "}
        are just two more commands — and it types faster than anyone can read.
      </>
    ),
  },
  {
    k: "It holds your keys.",
    v: "Every MCP connection hands it real credentials: your databases, repositories, tickets and email, with whatever those keys can do.",
  },
  {
    k: "It believes what it reads.",
    v: "An instruction hidden in an issue, a support ticket or a web page can steer it — and from the outside, it looks like you asked.",
  },
  {
    k: "It asks the person you meant to limit.",
    v: "When an agent stops to ask “are you sure?”, it asks whoever is running it. A junior developer becomes the final say on a production write.",
  },
];

const ANSWERS = [
  {
    Icon: I.Shield,
    k: "No access you haven't granted.",
    v: "Every database query, MCP tool call and page visit is checked on Kryex Server against that person's permissions before it runs. Default is deny. Go finer than the database: Allow, Ask or Block per table and operation.",
  },
  {
    Icon: I.Check,
    k: "A yes can't go past permissions.",
    v: "A developer can confirm an action, but never past their own access. Someone with read access can't approve a write — and editing the app or calling the API directly changes nothing.",
  },
  {
    Icon: I.Bell,
    k: "Risky calls wait for an admin.",
    v: "Sensitive access can require sign-off. The exact call waits in an admin's inbox and runs only as approved — and no admin can approve their own request.",
  },
  {
    Icon: I.Lock,
    k: "The keys never reach the laptop.",
    v: "Database passwords, model keys and connector tokens stay encrypted on Kryex Server. The agent sends a request and never sees a secret — there's no token in a file for it to find.",
  },
  {
    Icon: I.Layers,
    k: "New tools wait in quarantine.",
    v: "Every tool an MCP server exposes waits for an admin before anyone can use it. If its definition changes, it waits again.",
  },
  {
    Icon: I.Terminal,
    k: "Commands checked before they land.",
    v: "Allow, Ask or Block per command category, plus your own rules. For every model call through Kryex Server, each proposed command is checked there first — a blocked one never reaches the laptop. Ask rules are confirmed under a signed device policy, even offline. Or turn the terminal off entirely.",
  },
  {
    Icon: I.List,
    k: "Every action is on the record.",
    v: "Each decision is chained to the one before it, so edits are detectable. Replay any session to see what was tried, allowed and refused — delivered to your own S3 or SIEM.",
  },
  {
    Icon: I.Cpu,
    k: "Model controls, too.",
    v: "Any provider or your own endpoint, billed to you with no markup. Release a model to everyone or to named people, with token quotas checked before each call.",
  },
  {
    Icon: I.Server,
    k: "It all stays inside your walls.",
    v: "Kryex Code, Kryex Server and Kryex Admin run in your VPC or a fully air-gapped network. Kryex Labs can't read your code, your prompts or your audit records.",
  },
];

export default function EnterprisePage() {
  return (
    <>
      <Nav />
      <main id="page-content" className="ent-page">
        {/* 1 ── Own your SDLC */}
        <header className="pd-hero ent-hero">
          <div className="wrap">
            <div className="pd-hero-head">
              <span className="pd-kicker">
                <I.Shield className="ico" />
                Kryex Enterprise
              </span>
              <h1>
                Own your software development lifecycle.{" "}
                <span className="pd-muted">Connect anything. Give up nothing.</span>
              </h1>
              <p className="pd-lede">
                Kryex Code is the coding agent your security team can say yes to. Every database query, MCP tool
                call and page visit is checked on Kryex Server against that person&apos;s permissions, and every
                command the agent proposes is checked against your company&apos;s rules — all before it runs, inside
                your walls.
              </p>
              <div className="pd-ctas">
                <Link className="btn btn-primary" href="/demo">Request a demo</Link>
                <a className="btn btn-outline" href="#start">Start for free</a>
              </div>
            </div>
            <div className="pd-stage">
              <AdminConsole />
            </div>
          </div>
        </header>

        {/* 2 ── What a coding agent can really do (tension) */}
        <section className="pd-sec ent-reach" aria-labelledby="ent-reach-h">
          <div className="wrap">
            <Reveal className="pd-head">
              <span className="pd-eyebrow">What most teams don&apos;t realize</span>
              <h2 id="ent-reach-h" className="pd-h2">
                A coding agent can do everything you can. <span className="pd-muted">Faster than you can stop it.</span>
              </h2>
            </Reveal>
            <ol className="ent-reach-list">
              {REACH.map((r, i) => (
                <Reveal as="li" key={r.k} delay={i * 90}>
                  <span className="ent-num mono">{String(i + 1).padStart(2, "0")}</span>
                  <span className="ent-reach-k">{r.k}</span>
                  <span className="ent-reach-v">{r.v}</span>
                </Reveal>
              ))}
            </ol>
          </div>
        </section>

        {/* 3 ── It has already happened (proof) */}
        <section className="pd-sec ent-cases" aria-labelledby="ent-cases-h">
          <div className="wrap">
            <Reveal className="pd-head">
              <span className="pd-eyebrow">This isn&apos;t theory</span>
              <h2 id="ent-cases-h" className="pd-h2">
                It has already happened. <span className="pd-muted">To teams who trusted their setup.</span>
              </h2>
              <p className="pd-sub">
                Real incidents, each linked to its source. In several, the team says the fault was theirs, not the
                tool&apos;s. That&apos;s the point: one over-permissive key or one missing check is all it takes.
              </p>
            </Reveal>
            <ol className="ent-case-list">
              {INCIDENTS.map((c, i) => (
                <Reveal as="li" key={c.title} className="ent-case" delay={(i % 3) * 70}>
                  <span className="ent-case-when mono">{c.when}</span>
                  <div className="ent-case-body">
                    <h3>{c.title}</h3>
                    <p>{c.detail}</p>
                  </div>
                  <a className="ent-case-src" href={c.url} target="_blank" rel="noopener noreferrer" aria-label={`Source: ${c.source} (opens in a new tab)`}>
                    {c.source} <I.ArrowRight className="ico ico-xs" />
                  </a>
                </Reveal>
              ))}
            </ol>

            <div className="ent-stats" role="list" aria-label="What the surveys say">
              {STATS.map((s, i) => (
                <Reveal key={s.value + s.source} className="ent-stat" role="listitem" delay={i * 90}>
                  <CountUp value={s.value} className="ent-stat-v" />
                  <span className="ent-stat-l">{s.label}</span>
                  <a className="ent-stat-src" href={s.url} target="_blank" rel="noopener noreferrer">{s.source}</a>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* 4 ── The coding agent built for this (relief) */}
        <section className="pd-sec ent-answer" id="product" aria-labelledby="ent-answer-h">
          <div className="wrap">
            <Reveal className="pd-head">
              <span className="pd-eyebrow">Kryex Enterprise</span>
              <h2 id="ent-answer-h" className="pd-h2">The coding agent built for exactly this.</h2>
              <p className="pd-sub">
                Even a tricked agent can only do what that person is allowed to do — and anything risky waits for a
                human.
              </p>
            </Reveal>
            <div className="pd-grid ent-answer-grid">
              {ANSWERS.map(({ Icon, k, v }, i) => (
                <Reveal className="pd-cell" key={k} delay={(i % 3) * 80}>
                  <Icon className="ico pd-cell-ico" />
                  <span className="pd-cell-t">{k}</span>
                  <span className="pd-cell-d">{v}</span>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* 5 ── One path for every governed action (how) */}
        <section className="pd-sec ent-path" aria-labelledby="ent-path-h">
          <div className="wrap">
            <Reveal className="pd-head">
              <span className="pd-eyebrow">How an action is decided</span>
              <h2 id="ent-path-h" className="pd-h2">One path for every governed action.</h2>
            </Reveal>
            <ol className="ent-path-list">
              {ACTION_PATH.map((step, i) => (
                <Reveal as="li" key={i} delay={i * 80}>
                  <span className="ent-num mono">{String(i + 1).padStart(2, "0")}</span>
                  <span>{step}</span>
                </Reveal>
              ))}
            </ol>
            <Reveal as="p" className="ent-path-close">
              A refusal comes back with a reason and a way to request access, so the developer keeps moving.
            </Reveal>
          </div>
        </section>

        {/* 6 ── Watch it refuse (see it) */}
        <section className="ent-demo" id="demo">
          <div className="wrap">
            <h2 className="ent-demo-h2">Watch Kryex refuse a call it isn&apos;t allowed to make.</h2>
            <p className="ent-demo-sub">
              Maya asks Kryex Code to fix a customer record in production. Her access is read-only,
              so Kryex Server refuses the write, even when she says try anyway. Kryex asks her admin
              for access; the admin grants it but holds every call for approval, and the change runs
              only once they approve it.
            </p>
            <KryexCodeLive demo="enterprise" />
            <p className="stage-caption ent-demo-cap">
              Maya&apos;s Kryex Code is the real app replaying a recorded session. Sam&apos;s Kryex Admin
              is a separate screen: every grant and approval happens there, on the admin&apos;s own machine.
            </p>
          </div>
        </section>

        {/* Proof: people using Kryex Code, in their own words (components/Testimonials.tsx — same as home). */}
        <Testimonials />

        {/* 7 ── A complete agent that connects anything */}
        <section className="pd-sec ent-cap" aria-labelledby="ent-cap-h">
          <div className="wrap">
            <Reveal className="pd-head">
              <span className="pd-eyebrow">The agent your developers get</span>
              <h2 id="ent-cap-h" className="pd-h2">
                Full capability. <span className="pd-muted">On your terms.</span>
              </h2>
              <p className="pd-sub">
                It plans before it acts and waits for sign-off, delegates to isolated subagents, runs long tasks in
                the background, learns reusable skills, and remembers your project&apos;s rules across sessions.
              </p>
            </Reveal>
          </div>
        </section>
        <ToolConnectors />

        {/* 8 ── Ready for your security review */}
        <section className="pd-sec ent-review" aria-labelledby="ent-review-h">
          <div className="wrap">
            <Reveal className="pd-head">
              <span className="pd-eyebrow">Security review</span>
              <h2 id="ent-review-h" className="pd-h2">
                Ready for your security review. <span className="pd-muted">Bring your questionnaire.</span>
              </h2>
              <p className="pd-sub">We&apos;ll answer it from how the system is built — and most of the answers are already written.</p>
              <div className="pd-ctas ent-review-ctas">
                <Link className="btn btn-primary" href="/security/review">
                  Read the security review <I.ArrowRight className="ico" />
                </Link>
                <Link className="btn btn-outline" href="/demo">Send us your questionnaire</Link>
              </div>
            </Reveal>
            <div className="ent-review-grid">
              <Reveal className="ent-review-col">
                <span className="ent-review-h mono">Available now</span>
                <ul>
                  {REVIEW_NOW.map((x) => (
                    <li key={x}>
                      <I.Check className="ico" />
                      {x === "Published security disclosure policy" ? <Link href="/security/disclosure">{x}</Link> : x}
                    </li>
                  ))}
                </ul>
              </Reveal>
              <Reveal className="ent-review-col" delay={90}>
                <span className="ent-review-h mono">On the roadmap</span>
                <ul>
                  {REVIEW_ROADMAP.map((x) => (
                    <li key={x}><span className="ent-dot" aria-hidden="true" />{x}</li>
                  ))}
                </ul>
              </Reveal>
            </div>
          </div>
        </section>

        <LaunchVideo />

        {/* 9 ── Questions */}
        <section className="pd-sec ent-faq" id="faq" aria-labelledby="ent-faq-h">
          <div className="wrap">
            <Reveal className="pd-head">
              <h2 id="ent-faq-h" className="pd-h2">Questions security teams ask.</h2>
            </Reveal>
            <FaqList items={ENTERPRISE_FAQS} />
          </div>
        </section>

        {/* 10 ── One call to action */}
        <section className="ent-cta">
          <div className="wrap">
            <h2>
              Give your engineers the agent.{" "}
              <span className="ent-cta-muted">Keep every key, every approval and every record.</span>
            </h2>
            <p className="ent-cta-sub">Book a demo against your own systems, and bring your security team.</p>
            <div className="pd-ctas">
              <Link className="btn btn-primary" href="/demo">Request a demo</Link>
              <Link className="btn btn-outline" href="/pricing">Pricing</Link>
            </div>
          </div>
        </section>

        {/* No sales call needed to begin: one person starts on free Kryex Code (self-signup creates a free
            individual account, kryex-cloud /signup/request), and the organization moves to Enterprise with us. */}
        <section className="ent-start" id="start">
          <div className="wrap">
            <h2>Get started on your own.</h2>
            <p>Try Kryex Code free on your own machine today. Bring your team onto Kryex Enterprise when you&apos;re ready.</p>
            <Link className="btn btn-outline" href="/download">Start for free</Link>
          </div>
        </section>
      </main>
      <Footer />
      <JsonLd data={faqSchema(ENTERPRISE_FAQS)} />
    </>
  );
}
