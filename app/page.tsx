import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import Nav from "@/components/Nav";
import Hero from "@/components/Hero";
import ModelMarquee from "@/components/ModelMarquee";
import CapabilityReveal from "@/components/CapabilityReveal";
import Testimonials from "@/components/Testimonials";
import Capabilities from "@/components/Capabilities";
import { KryexPassHome } from "@/components/KryexPass";
import IndividualPlans from "@/components/IndividualPlans";
import "./pass/pass.css";
import ToolConnectors from "@/components/ToolConnectors";
import Footer from "@/components/Footer";

export const metadata: Metadata = pageMeta({
  title: "Kryex Code — Give Kryex Code the Whole Job. Kryex Code Builds It.",
  description:
    "Give Kryex Code the whole job — Kryex Code builds it. Try it free in your browser — nothing to install — or download it for Windows and Mac. It plans, designs, writes and tests the code, then hands you the finished thing. Claude Opus 5.5, Sonnet 5.5 and Haiku 5.5 included free.",
  path: "/",
});

/* Individual edition (lib/edition.ts): what the agent does for one developer
   on their own machine. The security architecture lives on /enterprise. */
export default function Home() {
  return (
    <>
      <Nav />
      <Hero />
      <ModelMarquee />
      <CapabilityReveal edition="individual" />
      <Testimonials />
      <Capabilities
        eyebrow="How it works"
        title="Plan, design, build, test — in one app."
        sub="Kryex Code plans the work, designs the screens, writes the code, runs the commands, tests in a real browser, hands pieces to subagents and remembers your project — on the model you choose."
      />
      <KryexPassHome />
      <IndividualPlans />
      <ToolConnectors edition="individual" />
      <Footer />
    </>
  );
}
