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
import { WEB_FAQS } from "@/lib/faq";
import { pageMeta, breadcrumbs, SITE_URL } from "@/lib/seo";
import { WEB_APP_URL, TRY_LABEL } from "@/lib/web-app";

/* kryexlabs.com/web — Kryex Code on the web (app.kryexlabs.com). The page search engines and AI assistants should
   find for "Kryex Code online / in the browser": what it is, how to start, and how it differs from the desktop app.
   Every claim is from the live web app (repo kryex-web): sign-in with Google, GitHub or email; Chat and Code; free
   models; one private cloud machine per person; nothing deleted automatically. Individual edition only. */

export const metadata: Metadata = pageMeta({
  title: "Kryex Code on the Web — Free AI Coding Agent in Your Browser",
  description:
    "Use Kryex Code in your browser at app.kryexlabs.com. Nothing to install: sign in and tell it what you want — it plans, designs, writes and tests the code. Claude Opus 5.5 and more included free.",
  path: "/web",
  card: "Kryex Code, in your browser.",
  kicker: "Kryex Code on the web",
});

const FACTS = [
  { Icon: I.Globe, t: "Nothing to install", d: "Open app.kryexlabs.com and sign in with Google, GitHub or email. That's it." },
  { Icon: I.Spark, t: "Free models included", d: "Claude Opus 5.5, Sonnet 5.5 and Haiku 5.5, plus GPT, Gemini, Qwen Coder, Mistral and more. No API key." },
  { Icon: I.Lock, t: "Your own machine", d: "Your work runs on a private cloud machine that's yours alone, and stays there until you delete it." },
];

const STEPS = [
  { n: "1", t: "Open it", d: "Go to app.kryexlabs.com on any computer." },
  { n: "2", t: "Sign in", d: "Google, GitHub or email — the same Kryex account as the desktop app." },
  { n: "3", t: "Say what you want", d: "Kryex Code plans it, builds it, tests it and hands you the finished thing." },
];

const webAppSchema = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "Kryex Code",
  alternateName: "Kryex Code on the web",
  url: WEB_APP_URL,
  applicationCategory: "DeveloperApplication",
  operatingSystem: "Any (web browser)",
  browserRequirements: "Requires JavaScript and a modern web browser.",
  description:
    "Kryex Code in the browser: an AI coding agent that plans, designs, writes and tests code on the model you choose. Nothing to install.",
  isAccessibleForFree: true,
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
  provider: { "@type": "Organization", name: "Kryex Labs", url: SITE_URL },
  sameAs: [`${SITE_URL}/web`, `${SITE_URL}/kryex-code`],
};

function Try({ outline = false }: { outline?: boolean }) {
  return (
    <a className={`btn ${outline ? "btn-outline" : "btn-primary"}`} href={WEB_APP_URL}>
      {TRY_LABEL}
      <I.ArrowRight className="ico" />
    </a>
  );
}

export default function WebPage() {
  return (
    <>
      <Nav />
      <main id="page-content">
        <header className="pd-hero">
          <div className="wrap">
            <div className="pd-hero-head">
              <span className="pd-kicker"><I.Globe className="ico" />Kryex Code on the web</span>
              <h1>
                Your own engineering team. <span className="pd-muted">Right in your browser.</span>
              </h1>
              <p className="pd-lede">
                The same Kryex Code, nothing to install. Tell it what you want — it plans it, designs it, writes and
                tests the code, and hands you the finished thing.
              </p>
              <div className="pd-ctas">
                <Try />
              </div>
              <p className="pd-note">Free. Sign in with Google, GitHub or email at app.kryexlabs.com.</p>
            </div>
          </div>
        </header>

        <section className="pd-sec">
          <div className="wrap">
            <div className="pd-grid">
              {FACTS.map(({ Icon, t, d }) => (
                <div className="pd-cell" key={t}>
                  <Icon className="ico pd-cell-ico" />
                  <span className="pd-cell-t">{t}</span>
                  <span className="pd-cell-d">{d}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="pd-sec" id="start">
          <div className="wrap">
            <div className="pd-head">
              <span className="pd-eyebrow">Start</span>
              <h2 className="pd-h2">Three steps. <span className="pd-muted">About a minute.</span></h2>
            </div>
            <div className="pd-grid">
              {STEPS.map(({ n, t, d }) => (
                <div className="pd-cell" key={n}>
                  <span className="pd-cell-ico web-step" aria-hidden="true">{n}</span>
                  <span className="pd-cell-t">{t}</span>
                  <span className="pd-cell-d">{d}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="pd-sec" id="desktop">
          <div className="wrap pd-split">
            <div className="pd-head">
              <span className="pd-eyebrow">Browser or desktop</span>
              <h2 className="pd-h2">Start here. <span className="pd-muted">Take it to your desktop whenever you like.</span></h2>
              <p className="pd-sub">
                One Kryex account works in both. The desktop app adds what only your own computer can give it.
              </p>
              <Link className="pd-link" href="/download">
                Download for Windows or Mac <I.ArrowRight className="ico" />
              </Link>
            </div>
            <ul className="pd-bul" style={{ marginTop: 6 }}>
              <li><strong>In your browser.</strong> Nothing to install, any computer. Your work lives on your private cloud machine.</li>
              <li><strong>On your desktop.</strong> Kryex Code works directly on the files on your own computer, with a terminal and a browser right beside the conversation.</li>
              <li><strong>Both.</strong> The same agent, the same free models.</li>
            </ul>
          </div>
        </section>

        <section className="pd-sec" id="faq">
          <div className="wrap gd-wrap">
            <div className="pd-head">
              <h2 className="pd-h2">Questions</h2>
            </div>
            <FaqList items={WEB_FAQS} openFirst />
          </div>
        </section>

        <section className="pd-close">
          <div className="wrap">
            <h2 className="pd-h2">Try it now. <span className="pd-muted">It&apos;s free.</span></h2>
            <div className="pd-ctas">
              <Try />
            </div>
          </div>
        </section>
      </main>
      <Footer />
      <AskAssistant pageLabel="Kryex Code on the web" />
      <JsonLd data={webAppSchema} />
      <JsonLd data={faqSchema(WEB_FAQS)} />
      <JsonLd data={breadcrumbs([{ name: "Home", path: "/" }, { name: "Kryex Code on the web", path: "/web" }])} />
    </>
  );
}
