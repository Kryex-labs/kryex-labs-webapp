import Link from "next/link";
import Nav from "@/components/Nav";
import Footer from "@/components/Footer";
import AskAssistant from "@/components/AskAssistant";
import JsonLd from "@/components/JsonLd";
import FaqList, { faqSchema } from "@/components/FaqList";
import * as I from "@/components/Icons";
import type { Faq } from "@/lib/faq";
import { breadcrumbs, SITE_URL } from "@/lib/seo";

/* ═══════════════════════════════════════════════════════════════════════
   Shared layout for the answer guides — the same structure as
   /air-gapped-ai-coding-agent and /ai-coding-agent-governance: a direct
   answer up top, the problem, numbered requirements each paired with how
   Kryex meets it, common questions, and one call to action. Emits Article,
   FAQPage and BreadcrumbList schema. Styles: app/product.css + guide.css
   (imported by each page).
   ═══════════════════════════════════════════════════════════════════════ */

export type GuideStep = { t: string; need: string; how: string };

export type GuideProps = {
  path: string;
  crumb: string;
  description: string;
  icon: (p: { className?: string }) => React.ReactElement;
  h1: string;
  h1Muted: string;
  lede: string;
  why: { eyebrow: string; h2: string; body: React.ReactNode };
  steps: { eyebrow: string; h2: string; items: GuideStep[] };
  faqs: Faq[];
  close: { h2: string; secondary: { href: string; label: string } };
  updated: string; // ISO date
};

export default function GuidePage(g: GuideProps) {
  const article = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: g.h1,
    description: g.description,
    url: `${SITE_URL}${g.path}`,
    author: { "@type": "Organization", name: "Kryex Labs", url: SITE_URL },
    publisher: { "@type": "Organization", name: "Kryex Labs", logo: { "@type": "ImageObject", url: `${SITE_URL}/kryex-logo.png` } },
    datePublished: g.updated,
    dateModified: g.updated,
  };
  const updated = new Date(`${g.updated}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const Icon = g.icon;

  return (
    <>
      <Nav />
      <main id="page-content">
        <header className="pd-hero">
          <div className="wrap">
            <div className="pd-hero-head">
              <span className="pd-kicker"><Icon className="ico" />Guide</span>
              <h1>
                {g.h1} <span className="pd-muted">{g.h1Muted}</span>
              </h1>
              <p className="pd-lede">{g.lede}</p>
              <p className="gd-updated">Updated {updated}</p>
            </div>
          </div>
        </header>

        <section className="pd-sec" id="why">
          <div className="wrap gd-wrap">
            <div className="pd-head">
              <span className="pd-eyebrow">{g.why.eyebrow}</span>
              <h2 className="pd-h2">{g.why.h2}</h2>
            </div>
            <div className="gd-prose">{g.why.body}</div>
          </div>
        </section>

        <section className="pd-sec" id="requirements">
          <div className="wrap gd-wrap">
            <div className="pd-head">
              <span className="pd-eyebrow">{g.steps.eyebrow}</span>
              <h2 className="pd-h2">{g.steps.h2}</h2>
            </div>
            <div className="gd-steps">
              {g.steps.items.map((s) => (
                <div className="gd-step" key={s.t}>
                  <div>
                    <h3>{s.t}</h3>
                    <p>{s.need}</p>
                  </div>
                  <div>
                    <span className="gd-step-k">In Kryex</span>
                    <p>{s.how}</p>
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
            <FaqList items={g.faqs} />
            <Link className="pd-link" href="/faq">
              All Kryex questions <I.ArrowRight className="ico" />
            </Link>
          </div>
        </section>

        <section className="pd-close">
          <div className="wrap">
            <h2 className="pd-h2">{g.close.h2}</h2>
            <div className="pd-ctas">
              <Link className="btn btn-primary" href="/demo">Book a demo</Link>
              <Link className="btn btn-outline" href={g.close.secondary.href}>
                {g.close.secondary.label} <I.ArrowRight className="ico" />
              </Link>
            </div>
          </div>
        </section>
      </main>
      <Footer />
      <AskAssistant pageLabel={g.crumb} />
      <JsonLd data={article} />
      <JsonLd data={faqSchema(g.faqs)} />
      <JsonLd data={breadcrumbs([{ name: "Home", path: "/" }, { name: g.crumb, path: g.path }])} />
    </>
  );
}
