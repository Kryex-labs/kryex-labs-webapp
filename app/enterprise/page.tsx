import type { Metadata } from "next";
import Link from "next/link";
import { pageMeta } from "@/lib/seo";
import "../mcp-docs.css";
import "../product.css";
import Nav from "@/components/Nav";
import AdminConsole from "@/components/product/AdminConsole";
import SystemDiagram from "@/components/SystemDiagram";
import Enforcement from "@/components/Enforcement";
import CoreClaims from "@/components/CoreClaims";
import Deployment from "@/components/Deployment";
import Comparison from "@/components/Comparison";
import LaunchVideo from "@/components/LaunchVideo";
import CapabilityReveal from "@/components/CapabilityReveal";
import Capabilities from "@/components/Capabilities";
import ToolConnectors from "@/components/ToolConnectors";
import Footer from "@/components/Footer";
import KryexCodeLive from "@/components/KryexCodeLive";
import * as I from "@/components/Icons";

export const metadata: Metadata = pageMeta({
  title: "Kryex Enterprise — Self-Hosted, Governed AI Coding Agent",
  description:
    "Kryex Code for regulated enterprises: self-hosted in your VPC or fully air-gapped. Every database, MCP, shell and browser action is checked against live grants before it runs. Runs only the models you connect, inside your walls.",
  path: "/enterprise",
  card: "The secure AI coding agent for regulated enterprises.",
  kicker: "Kryex Enterprise",
});

/* Enterprise edition (lib/edition.ts): security first, with the capability
   story alongside it — what the agent does, then how every action is
   checked, deployed and audited inside the customer's walls. */
export default function EnterprisePage() {
  return (
    <>
      <Nav />
      <main id="page-content">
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
                Self-hosted in your VPC or fully air-gapped. Connect your repositories, databases, tools
                and models; Kryex Code does the work, Kryex Admin decides who can do what — and every
                action is checked before it runs, inside your walls.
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

        <section className="proof" id="product">
          <div className="wrap">
            <div className="proof-grid">
              <div className="proof-cell">
                <I.Shield className="ico" />
                <span className="proof-k">Own it</span>
                <span className="proof-v">
                  Self-hosted or air-gapped. The decision to run anything lives in your Kryex Server,
                  never in the agent — an unapproved <span className="mono">ALTER TABLE</span> never
                  reaches your database.
                </span>
              </div>
              <div className="proof-cell">
                <I.Cpu className="ico" />
                <span className="proof-k">Connect anything</span>
                <span className="proof-v">
                  Your repositories, databases, MCP tools and any model endpoint you run. You pay your
                  model bill directly — no percentage, no surcharge.
                </span>
              </div>
              <div className="proof-cell">
                <I.Database className="ico" />
                <span className="proof-k">Give up nothing</span>
                <span className="proof-v">
                  Every prompt, tool call and edit lands in your S3 or SIEM. Your code and data stay
                  yours — Kryex Labs cannot read them.
                </span>
              </div>
            </div>
          </div>
        </section>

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

        <LaunchVideo />
        <CapabilityReveal edition="enterprise" />
        <Capabilities />
        <SystemDiagram />
        <Enforcement />
        <ToolConnectors />
        <CoreClaims />
        <Deployment />
        <Comparison />

        <section className="ent-cta">
          <div className="wrap">
            <h2>
              Own your software development lifecycle.{" "}
              <span className="ent-cta-muted">See it on your own systems, with the team that builds it.</span>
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
