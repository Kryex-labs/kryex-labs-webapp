import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import Nav from "@/components/Nav";
import Hero from "@/components/Hero";
import ModelMarquee from "@/components/ModelMarquee";
import LaunchVideo from "@/components/LaunchVideo";
import CapabilityReveal from "@/components/CapabilityReveal";
import IndividualPlans from "@/components/IndividualPlans";
import ToolConnectors from "@/components/ToolConnectors";
import Footer from "@/components/Footer";

export const metadata: Metadata = pageMeta({
  title: "Kryex Code — The AI Coding Agent That Can't Go Around You",
  description:
    "Kryex Code plans, delegates and remembers, and asks before anything risky runs. Claude Opus 5.5, Sonnet 5.5 and Haiku 5.5 included free, or bring your own model. Windows and Mac.",
  path: "/",
});

/* Individual edition (lib/edition.ts). The enterprise story — architecture,
   enforcement, deployment, comparison — lives on /enterprise. */
export default function Home() {
  return (
    <>
      <Nav />
      <Hero />
      <ModelMarquee />
      <LaunchVideo />
      <CapabilityReveal />
      <IndividualPlans />
      <ToolConnectors />
      <Footer />
    </>
  );
}
