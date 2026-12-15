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

/* kryexlabs.com/web — Kryex on the web (app.kryexlabs.com). The page search engines and AI assistants should find for
   "Kryex online / in the browser": what it is, how to start, and how it differs from the desktop app.
   Every claim is from the live web app (repo kryex-web): sign-in with Google, GitHub or email; Chat; documents and
   one-page sites beside the chat; the same chats in the desktop app. Coding is the desktop app (Code on the web ended
   on 16 December 2026). Individual edition only. */

export const metadata: Metadata = pageMeta({
  title: "Kryex on the Web — Free AI Chat in Your Browser",
  description:
    "Chat with Kryex in your browser at app.kryexlabs.com: research, writing, documents and one-page sites. Free. To build in your own projects, get the Kryex Code desktop app.",
  path: "/web",
  card: "Kryex, in your browser.",
  kicker: "Kryex on the web",
});

const FACTS = [
  { Icon: I.Globe, t: "Nothing to install", d: "Open app.kryexlabs.com and sign in with Google, GitHub or email. That's it." },
  { Icon: I.Spark, t: "Bring your own model", d: "Bring your own model and start working. Kryex never marks up your provider's bill." },
  { Icon: I.Chat, t: "The same chats everywhere", d: "Start a chat here and carry on in the desktop app or on your phone. It stays until you delete it." },
];

const STEPS = [
  { n: "1", t: "Open it", d: "Go to app.kryexlabs.com on any computer or phone." },
  { n: "2", t: "Sign in", d: "Google, GitHub or email — the same Kryex account as the desktop app." },
  { n: "3", t: "Ask", d: "Kryex researches, writes, plans, and makes documents and one-page sites you can open beside the chat." },
];

const webAppSchema = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "Kryex",
  alternateName: "Kryex on the web",
  url: WEB_APP_URL,
  applicationCategory: "ProductivityApplication",
  operatingSystem: "Any (web browser)",
  browserRequirements: "Requires JavaScript and a modern web browser.",
  description:
    "Kryex Chat in the browser: research, writing, plans, documents and one-page sites on the model you choose. Nothing to install.",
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
              <span className="pd-kicker"><I.Globe className="ico" />Kryex on the web</span>
              <h1>
                Chat with Kryex. <span className="pd-muted">Right in your browser.</span>
              </h1>
              <p className="pd-lede">
                Research, writing, plans, documents, and one-page sites you can open right there. To build in your own
                projects, use Kryex Code, the free desktop app.
              </p>
              <div className="pd-ctas">
                <Try />
                <Link className="btn btn-outline" href="/download">
                  <I.Download className="ico" />
                  Get Kryex Code for your computer
                </Link>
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
              <h2 className="pd-h2">Chat here. <span className="pd-muted">Build on your computer.</span></h2>
              <p className="pd-sub">
                One Kryex account works in both, with the same chats.
              </p>
              <Link className="pd-link" href="/download">
                Download for Windows or Mac <I.ArrowRight className="ico" />
              </Link>
            </div>
            <ul className="pd-bul" style={{ marginTop: 6 }}>
              <li><strong>In your browser.</strong> Chat from any computer or phone, with nothing to install.</li>
              <li><strong>On your desktop.</strong> Kryex Code works directly on the files on your own computer, with a terminal and a browser right beside the conversation.</li>
              <li><strong>Made something with Code on the web?</strong> It&apos;s kept. Open <a href="https://app.kryexlabs.com/code">app.kryexlabs.com/code</a> and download your projects.</li>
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
      <AskAssistant pageLabel="Kryex on the web" />
      <JsonLd data={webAppSchema} />
      <JsonLd data={faqSchema(WEB_FAQS)} />
      <JsonLd data={breadcrumbs([{ name: "Home", path: "/" }, { name: "Kryex on the web", path: "/web" }])} />
    </>
  );
}
