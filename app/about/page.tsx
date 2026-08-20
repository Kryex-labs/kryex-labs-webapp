import type { Metadata } from "next";
import "../about.css";
import Nav from "@/components/Nav";
import Footer from "@/components/Footer";
import Founder from "@/components/Founder";
import AskAssistant from "@/components/AskAssistant";
import RevealText from "@/components/RevealText";

export const metadata: Metadata = {
  title: "About — Kryex Labs",
  description: "Kryex Labs builds the self-hosted execution-governance layer for enterprises that can't send their code, data, or infrastructure to someone else's cloud.",
  alternates: { canonical: "https://www.kryexlabs.com/about" },
  openGraph: { type: "website", url: "https://www.kryexlabs.com/about" },
};

export default function AboutPage() {
  return (
    <>
      <Nav />
      <main id="page-content">
        <header className="about-hero">
          <div className="wrap">
            <div className="about-hero-inner">
              <RevealText as="h1" lines={["Built for the enterprises everyone else locks out."]} />
              <p className="about-hero-sub">
                Kryex Labs builds the self-hosted execution-governance layer for regulated
                enterprises that can&apos;t send their code, their data, or their infrastructure
                credentials to someone else&apos;s cloud.
              </p>
            </div>
          </div>
        </header>

        <Founder />
      </main>
      <Footer />
      <AskAssistant pageLabel="About" />
    </>
  );
}
