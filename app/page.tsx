import type { Metadata } from "next";
import Nav from "@/components/Nav";

export const metadata: Metadata = {
  title: { absolute: "Kryex — Self-Hosted Execution Engine for Enterprise AI" },
  description: "Run autonomous AI developers inside your infrastructure. Every action policy-checked before it runs, every prompt logged to storage only you control.",
  alternates: { canonical: "https://www.kryexlabs.com" },
  openGraph: {
    type: "website",
    title: "Kryex — Self-Hosted Execution Engine for Enterprise AI",
    description: "Run autonomous AI developers inside your infrastructure. Every action policy-checked before it runs, every prompt logged to storage only you control.",
    url: "https://www.kryexlabs.com",
  },
};
import Hero from "@/components/Hero";
import SystemDiagram from "@/components/SystemDiagram";
import Enforcement from "@/components/Enforcement";
import CoreClaims from "@/components/CoreClaims";
import Deployment from "@/components/Deployment";
import Comparison from "@/components/Comparison";
import Footer from "@/components/Footer";
import * as I from "@/components/Icons";

export default function Home() {
  return (
    <>
      <Nav />
      <Hero />

      <section className="proof" id="product">
        <div className="wrap">
          <div className="proof-grid">
            <div className="proof-cell">
              <I.Shield className="ico" />
              <span className="proof-k">Blocked before it runs</span>
              <span className="proof-v">
                Policy is enforced at the moment of action, not after the fact. The
                <span className="mono"> ALTER TABLE</span> never reaches your database.
              </span>
            </div>
            <div className="proof-cell">
              <I.Cpu className="ico" />
              <span className="proof-k">Any model, no markup</span>
              <span className="proof-v">
                Point it at your own endpoint or corporate gateway. You pay your model bill
                directly — no percentage, no surcharge.
              </span>
            </div>
            <div className="proof-cell">
              <I.Database className="ico" />
              <span className="proof-k">Audit you own</span>
              <span className="proof-v">
                Every prompt, tool call, and edit lands in your S3 or SIEM. Kryex Labs
                cannot read it.
              </span>
            </div>
          </div>
        </div>
      </section>

      <SystemDiagram />
      <Enforcement />
      <CoreClaims />
      <Deployment />
      <Comparison />

      <Footer />
    </>
  );
}
