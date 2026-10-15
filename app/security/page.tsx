import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import "../security.css";
import Nav from "@/components/Nav";
import SecurityHero from "@/components/SecurityHero";
import SecurityArchitecture from "@/components/SecurityArchitecture";
import SecurityAuthorization from "@/components/SecurityAuthorization";
import SecurityConnectors from "@/components/SecurityConnectors";
import AuditChain from "@/components/AuditChain";
import LiveEnforcement from "@/components/LiveEnforcement";
import SecuritySandbox from "@/components/SecuritySandbox";
import SecurityNetwork from "@/components/SecurityNetwork";
import SecurityAnomaly from "@/components/SecurityAnomaly";
import SecurityIdentity from "@/components/SecurityIdentity";
import Footer from "@/components/Footer";
import AskAssistant from "@/components/AskAssistant";

export const metadata: Metadata = pageMeta({
  title: "Security — Self-Hosted, Air-Gapped AI Coding Agent | Kryex",
  description:
    "How Kryex keeps AI coding agents inside your walls: self-hosted or fully air-gapped, credentials that never reach a laptop, authorization before execution, and an audit trail you own.",
  path: "/security",
  kicker: "Security",
});

export default function SecurityPage() {
  return (
    <>
      <Nav />
      {/* #page-content is what AskAssistant's read_current_page tool
         extracts — Nav/Footer/the assistant panel itself stay outside it
         on purpose, so the model reads the actual page content, not its
         own chrome or navigation links repeated. */}
      <main id="page-content">
        <SecurityHero />
        <SecurityArchitecture />
        <SecurityAuthorization />
        <SecurityConnectors />
        <AuditChain />
        <LiveEnforcement />
        <SecuritySandbox />
        <SecurityNetwork />
        <SecurityAnomaly />
        <SecurityIdentity />
      </main>
      <Footer />
      <AskAssistant pageLabel="Security" />
    </>
  );
}
