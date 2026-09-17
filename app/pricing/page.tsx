import type { Metadata } from "next";
import "../pricing.css";
import Nav from "@/components/Nav";
import Footer from "@/components/Footer";
import PricingHero from "@/components/PricingHero";
import PricingPlans from "@/components/PricingPlans";
import AskAssistant from "@/components/AskAssistant";

export const metadata: Metadata = {
  title: "Pricing — Kryex Labs",
  description: "Free to start with Kryex Code. Custom enterprise pricing for self-hosted, air-gapped deployments with full governance, RBAC, and audit trail control.",
  alternates: { canonical: "https://www.kryexlabs.com/pricing" },
  openGraph: { type: "website", url: "https://www.kryexlabs.com/pricing" },
};

export default function PricingPage() {
  return (
    <>
      <Nav />
      <main id="page-content">
        <PricingHero />
        <PricingPlans />
      </main>
      <Footer />
      <AskAssistant pageLabel="Pricing" />
    </>
  );
}
