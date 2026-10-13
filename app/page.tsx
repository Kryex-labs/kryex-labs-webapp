import type { Metadata } from "next";
import Nav from "@/components/Nav";

export const metadata: Metadata = {
  title: { absolute: "Kryex — The Coding Agent Structurally Incapable of Going Around You" },
  description: "Kryex Code plans, writes, and runs real work inside your own infrastructure — subagents, background tasks, memory, all of it. Every action is authorized against a live grant before it runs, not after.",
  alternates: { canonical: "https://www.kryexlabs.com" },
  openGraph: {
    type: "website",
    title: "Kryex — The Coding Agent Structurally Incapable of Going Around You",
    description: "Kryex Code plans, writes, and runs real work inside your own infrastructure — subagents, background tasks, memory, all of it. Every action is authorized against a live grant before it runs, not after.",
    url: "https://www.kryexlabs.com",
  },
};
import Hero from "@/components/Hero";
import ModelMarquee from "@/components/ModelMarquee";
import CapabilityReveal from "@/components/CapabilityReveal";
import Capabilities from "@/components/Capabilities";
import SystemDiagram from "@/components/SystemDiagram";
import AgentAtWork from "@/components/AgentAtWork";
import Enforcement from "@/components/Enforcement";
import CoreClaims from "@/components/CoreClaims";
import Deployment from "@/components/Deployment";
import Comparison from "@/components/Comparison";
import PricingTeaser from "@/components/PricingTeaser";
import Footer from "@/components/Footer";
import * as I from "@/components/Icons";

export default function Home() {
  return (
    <>
      <Nav />
      <Hero />
      <ModelMarquee />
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

      <Capabilities />
      <SystemDiagram />
      <AgentAtWork />
      <Enforcement />
      <CoreClaims />
      <Deployment />
      <PricingTeaser />
      <Comparison />

      <Footer />
    </>
  );
}
