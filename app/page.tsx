import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import Nav from "@/components/Nav";

export const metadata: Metadata = pageMeta({
  title: "Kryex — Self-Hosted, Governed AI Coding Agent for Enterprise",
  description:
    "An AI coding agent that can't go around you. Every database, MCP, shell and browser action is checked against live grants before it runs. Self-hosted or air-gapped.",
  path: "/",
});
import Hero from "@/components/Hero";
import ModelMarquee from "@/components/ModelMarquee";
import LaunchVideo from "@/components/LaunchVideo";
import CapabilityReveal from "@/components/CapabilityReveal";
import SystemDiagram from "@/components/SystemDiagram";
import Enforcement from "@/components/Enforcement";
import CoreClaims from "@/components/CoreClaims";
import Deployment from "@/components/Deployment";
import Comparison from "@/components/Comparison";
import PricingTeaser from "@/components/PricingTeaser";
import ToolConnectors from "@/components/ToolConnectors";
import Footer from "@/components/Footer";
import * as I from "@/components/Icons";

export default function Home() {
  return (
    <>
      <Nav />
      <Hero />
      <ModelMarquee />
      <LaunchVideo />
      <CapabilityReveal />

      <section className="proof" id="product">
        <div className="wrap">
          <div className="proof-grid">
            <div className="proof-cell">
              <I.Shield className="ico" />
              <span className="proof-k">Blocked before it runs</span>
              <span className="proof-v">
                The agent's own process never holds the decision. The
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

      <ToolConnectors />
      <SystemDiagram />
      <Enforcement />
      <CoreClaims />
      <Deployment />
      <PricingTeaser />
      <Comparison />

      <Footer />
    </>
  );
}
