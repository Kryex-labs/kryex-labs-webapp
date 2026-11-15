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
  title: "Kryex Code — Your Own Engineering Team, On Your Desktop",
  description:
    "Your own engineering team, on your desktop. Tell Kryex Code what you want and it plans, designs, writes and tests it, then hands you the finished thing. Claude Opus 5.5, Sonnet 5.5 and Haiku 5.5 included free, or bring your own model. Windows and Mac.",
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
        eyebrow="Your team, at work"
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
