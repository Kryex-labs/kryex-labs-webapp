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
import { FAQ_GROUPS, ALL_FAQS } from "@/lib/faq";
import { pageMeta, breadcrumbs } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  title: "Kryex FAQ — Governed, Self-Hosted AI Coding Agent",
  description:
    "Answers about Kryex: what the governed AI coding agent does, self-hosted and air-gapped deployment, supported models, command and database controls, MCP governance, audit and pricing.",
  path: "/faq",
  card: "Questions about Kryex, answered.",
  kicker: "FAQ",
});

export default function FaqPage() {
  return (
    <>
      <Nav />
      <main id="page-content">
        <header className="pd-hero">
          <div className="wrap">
            <div className="pd-hero-head">
              <span className="pd-kicker"><I.Info className="ico" />FAQ</span>
              <h1>
                Questions about Kryex, <span className="pd-muted">answered.</span>
              </h1>
              <p className="pd-lede">
                What the governed AI coding agent does, how it deploys, which models it runs, and
                how your organization stays in control of every action.
              </p>
              <nav className="gd-toc" aria-label="Topics">
                {FAQ_GROUPS.map((g) => (
                  <a key={g.id} href={`#${g.id}`}>{g.title}</a>
                ))}
              </nav>
            </div>
          </div>
        </header>

        {FAQ_GROUPS.map((g, i) => (
          <section className="pd-sec" id={g.id} key={g.id}>
            <div className="wrap gd-wrap">
              <div className="pd-head">
                <h2 className="pd-h2">{g.title}</h2>
              </div>
              <FaqList items={g.items} openFirst={i === 0} />
            </div>
          </section>
        ))}

        <section className="pd-close">
          <div className="wrap">
            <h2 className="pd-h2">Still have a question? <span className="pd-muted">Ask the team.</span></h2>
            <div className="pd-ctas">
              <Link className="btn btn-primary" href="/demo">Book a demo</Link>
              <Link className="btn btn-outline" href="/download">
                Download Kryex Code <I.ArrowRight className="ico" />
              </Link>
            </div>
          </div>
        </section>
      </main>
      <Footer />
      <AskAssistant pageLabel="FAQ" />
      <JsonLd data={faqSchema(ALL_FAQS)} />
      <JsonLd data={breadcrumbs([{ name: "Home", path: "/" }, { name: "FAQ", path: "/faq" }])} />
    </>
  );
}
