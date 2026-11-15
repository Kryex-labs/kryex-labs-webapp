import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import Nav from "@/components/Nav";
import Hero from "@/components/Hero";
import ModelMarquee from "@/components/ModelMarquee";
import CapabilityReveal from "@/components/CapabilityReveal";
import Capabilities from "@/components/Capabilities";
import { KryexPassHome } from "@/components/KryexPass";
import IndividualPlans from "@/components/IndividualPlans";
import "./pass/pass.css";
import ToolConnectors from "@/components/ToolConnectors";
import Footer from "@/components/Footer";

export const metadata: Metadata = pageMeta({
  title: "Kryex Code — The AI Coding Agent That Finishes the Work",
  description:
    "Most agents start the work. Kryex Code finishes it: describe what you want and it plans, designs, writes and tests it, then hands you the finished thing. Claude Opus 5.5, Sonnet 5.5 and Haiku 5.5 included free, or bring your own model. Windows and Mac.",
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
      <Capabilities
        eyebrow="What Kryex Code does"
        title="A real coding agent, end to end."
        sub="It plans the work, edits your code, runs commands, drives a browser, hands pieces to subagents and remembers your project — on the model you choose."
      />
      <KryexPassHome />
      <IndividualPlans />
      <ToolConnectors edition="individual" />
      <Footer />
    </>
  );
}
