import type { Metadata } from "next";
import Link from "next/link";
import { pageMeta } from "@/lib/seo";
import "../mcp-docs.css";
import "../product.css";
import "./enterprise.css";
import Nav from "@/components/Nav";
import AdminConsole from "@/components/product/AdminConsole";
import LaunchVideo from "@/components/LaunchVideo";
import Capabilities from "@/components/Capabilities";
import ToolConnectors from "@/components/ToolConnectors";
import Footer from "@/components/Footer";
import KryexCodeLive from "@/components/KryexCodeLive";
import * as I from "@/components/Icons";
import { INCIDENTS, STATS } from "@/lib/agent-risk";

export const metadata: Metadata = pageMeta({
  title: "Kryex Enterprise — The Secure AI Coding Agent, Inside Your Walls",
  description:
    "A coding agent can do everything you can, faster than you can stop it. Kryex checks every database, MCP, shell and browser action against the person's live grant before it runs, keeps credentials off laptops, and runs self-hosted or air-gapped.",
  path: "/enterprise",
  card: "A coding agent can do everything you can. Kryex checks every action first.",
  kicker: "Kryex Enterprise",
});

/* Enterprise edition (lib/edition.ts). One story, in order:
   1. Own your SDLC (hero)   2. what a coding agent can really do with your access
   3. it has already happened (sourced incidents + numbers, lib/agent-risk.ts)
   4. how Kryex answers each risk   5. watch it refuse a call (real app)
   6. it is a complete coding agent that connects anything   7. one call to action.
   Product facts only from the shipping product and the user's confirmed list
   (memory: grants, approvals, quarantine, audit, self-hosted). */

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
];

const ANSWERS = [
  {
    Icon: I.Shield,
    k: "Nothing runs that you haven't allowed.",
    v: "Every database statement, MCP tool call, browser and web action is checked on Kryex Server against the person's live READ, WRITE or ADMIN grant before it runs. Default is deny. Shell commands follow the Allow, Ask or Block policy you set.",
  },
  {
    Icon: I.Lock,
    k: "The keys never reach the laptop.",
    v: "Credentials for your systems stay encrypted on Kryex Server. The agent only asks for a tool and its arguments — there is no token lying in a file for it to find.",
  },
  {
    Icon: I.Check,
    k: "Risky calls wait for a person.",
    v: "When access needs approval, the actual call is held until an admin approves it — and an admin can't approve their own request.",
  },
  {
    Icon: I.Layers,
    k: "New tools wait in quarantine.",
    v: "An MCP tool can't be used until an admin approves it. If its definition changes later, it's pulled again automatically.",
  },
  {
    Icon: I.List,
    k: "Every action is on the record.",
    v: "Prompts, tool calls, approvals and edits go to a hash-chained audit log, exported to your own S3 or SIEM.",
  },
  {
    Icon: I.Server,
    k: "It all stays inside your walls.",
    v: "Self-hosted in your VPC or fully air-gapped, running only the models you connect. Kryex Labs can't see your code or your data.",
  },
];

export default function EnterprisePage() {
  return (
    <>
      <Nav />
      <main id="page-content">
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
                Kryex Code is the coding agent your security team can say yes to. It works in your repositories,
                databases and tools — and every action is checked before it runs, inside your walls.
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

        {/* 2 ── What a coding agent can really do */}
        <section className="pd-sec ent-reach" aria-labelledby="ent-reach-h">
          <div className="wrap">
            <div className="pd-head">
              <span className="pd-eyebrow">What most teams don&apos;t realize</span>
              <h2 id="ent-reach-h" className="pd-h2">
                A coding agent can do everything you can. <span className="pd-muted">Faster than you can stop it.</span>
              </h2>
            </div>
            <ol className="ent-reach-list">
              {REACH.map((r, i) => (
                <li key={r.k}>
                  <span className="ent-num mono">{String(i + 1).padStart(2, "0")}</span>
                  <span className="ent-reach-k">{r.k}</span>
                  <span className="ent-reach-v">{r.v}</span>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* 3 ── It has already happened */}
        <section className="pd-sec ent-cases" aria-labelledby="ent-cases-h">
          <div className="wrap">
            <div className="pd-head">
              <span className="pd-eyebrow">This isn&apos;t theory</span>
              <h2 id="ent-cases-h" className="pd-h2">
                It has already happened. <span className="pd-muted">To teams who trusted their setup.</span>
              </h2>
              <p className="pd-sub">
                Real incidents, each linked to its source. In several, the team says the fault was theirs, not the
                tool&apos;s. That&apos;s the point: one over-permissive key or one missing check is all it takes.
              </p>
            </div>
            <ol className="ent-case-list">
              {INCIDENTS.map((c) => (
                <li key={c.title} className="ent-case">
                  <span className="ent-case-when mono">{c.when}</span>
                  <div className="ent-case-body">
                    <h3>{c.title}</h3>
                    <p>{c.detail}</p>
                  </div>
                  <a className="ent-case-src" href={c.url} target="_blank" rel="noopener noreferrer">
                    {c.source} <I.ArrowRight className="ico ico-xs" />
                  </a>
                </li>
              ))}
            </ol>

            <div className="ent-stats" role="list" aria-label="What the surveys say">
              {STATS.map((s) => (
                <div key={s.value + s.source} className="ent-stat" role="listitem">
                  <span className="ent-stat-v">{s.value}</span>
                  <span className="ent-stat-l">{s.label}</span>
                  <a className="ent-stat-src" href={s.url} target="_blank" rel="noopener noreferrer">{s.source}</a>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 4 ── How Kryex answers each risk */}
        <section className="pd-sec ent-answer" id="product" aria-labelledby="ent-answer-h">
          <div className="wrap">
            <div className="pd-head">
              <span className="pd-eyebrow">Kryex Enterprise</span>
              <h2 id="ent-answer-h" className="pd-h2">
                The coding agent built for exactly this.
              </h2>
              <p className="pd-sub">
                Even a tricked agent can only do what that person is allowed to do — and anything risky waits for a
                human.
              </p>
            </div>
            <div className="pd-grid">
              {ANSWERS.map(({ Icon, k, v }) => (
                <div className="pd-cell" key={k}>
                  <Icon className="ico pd-cell-ico" />
                  <span className="pd-cell-t">{k}</span>
                  <span className="pd-cell-d">{v}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 5 ── Watch it refuse */}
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

        {/* 6 ── A complete coding agent that connects anything */}
        <Capabilities />
        <ToolConnectors />
        <LaunchVideo />

        {/* 7 ── One call to action */}
        <section className="ent-cta">
          <div className="wrap">
            <h2>
              Give your engineers the agent.{" "}
              <span className="ent-cta-muted">Keep every key, every approval and every record.</span>
            </h2>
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
    </>
  );
}
