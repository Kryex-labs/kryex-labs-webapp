import type { Metadata } from "next";
import "../security.css";
import Nav from "@/components/Nav";
import SecurityHero from "@/components/SecurityHero";
import AuditChain from "@/components/AuditChain";
import LiveEnforcement from "@/components/LiveEnforcement";
import SecurityIdentity from "@/components/SecurityIdentity";
import Footer from "@/components/Footer";
import AskAssistant from "@/components/AskAssistant";

export const metadata: Metadata = {
  title: "Security — Kryex",
  description:
    "Self-hosted and air-gap-capable by construction. Credentials never reach the client, every governance check is live, and the audit trail is yours — Kryex Labs cannot read it.",
};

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
        <AuditChain />
        <LiveEnforcement />
        <SecurityIdentity />
      </main>
      <Footer />
      <AskAssistant pageLabel="Security" />
    </>
  );
}
