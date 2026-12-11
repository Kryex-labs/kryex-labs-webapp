import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import "../pricing.css";
import Nav from "@/components/Nav";
import Footer from "@/components/Footer";
import PricingHero from "@/components/PricingHero";
import PricingPlans from "@/components/PricingPlans";
import PricingPass from "@/components/PricingPass";
import AskAssistant from "@/components/AskAssistant";

export const metadata: Metadata = pageMeta({
  title: "Pricing — Free AI Coding Agent, Self-Hosted Enterprise | Kryex",
  description:
    "Start free with Kryex Code. Enterprise adds self-hosted or air-gapped deployment, Read/Write/Admin control and a customer-owned audit trail.",
  path: "/pricing",
  card: "Simple pricing for real builders.",
  kicker: "Pricing",
});

export default function PricingPage() {
  return (
    <>
      <Nav />
      <main id="page-content">
        <PricingHero />
        <PricingPlans />
        <PricingPass />
      </main>
      <Footer />
      <AskAssistant pageLabel="Pricing" />
    </>
  );
}
