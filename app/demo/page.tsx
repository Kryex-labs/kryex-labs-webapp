import type { Metadata } from "next";
import "../about.css";
import Nav from "@/components/Nav";
import Footer from "@/components/Footer";
import DemoForm from "@/components/DemoForm";
import AskAssistant from "@/components/AskAssistant";
import RevealText from "@/components/RevealText";
import * as I from "@/components/Icons";

export const metadata: Metadata = {
  title: "Request a Demo — Kryex Labs",
  description: "Talk to our team about how Kryex governs what your developers — and their agents — are allowed to execute, self-hosted, from day one.",
  alternates: { canonical: "https://www.kryexlabs.com/demo" },
  openGraph: { type: "website", url: "https://www.kryexlabs.com/demo" },
};

const DEMO_POINTS = [
  "A real architecture walkthrough, not a slide deck",
  "Straight answers on what's shipped today versus roadmap",
  "Our team follows up directly — no automated sales funnel",
];

export default function DemoPage() {
  return (
    <>
      <Nav />
      <main id="page-content">
        <header className="about-hero">
          <div className="wrap">
            <div className="about-hero-inner">
              <RevealText as="h1" lines={["Let's talk about securing how your agents execute."]} />
              <p className="about-hero-sub">
                Our team will walk you through exactly how Kryex governs what your developers —
                and their agents — are allowed to do, running entirely inside your own
                infrastructure from day one.
              </p>
            </div>
          </div>
        </header>

        <section className="demo-section" id="demo">
          <div className="wrap">
            <div className="demo-card">
              <div className="demo-info">
                <h2>Request a demo.</h2>
                <p>
                  Tell us a little about your environment and we&apos;ll set up time with the
                  right person on our team.
                </p>
                <div className="demo-info-list">
                  {DEMO_POINTS.map((p) => (
                    <div className="demo-info-item" key={p}>
                      <I.Check className="ico" />
                      <span>{p}</span>
                    </div>
                  ))}
                </div>
              </div>
              <DemoForm />
            </div>
          </div>
        </section>
      </main>
      <Footer />
      <AskAssistant pageLabel="Demo" />
    </>
  );
}
