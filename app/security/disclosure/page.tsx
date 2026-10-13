import type { Metadata } from "next";
import "../../docs.css";
import Nav from "@/components/Nav";
import Footer from "@/components/Footer";
import AskAssistant from "@/components/AskAssistant";
import DocsPageHead from "@/components/DocsPageHead";
import * as I from "@/components/Icons";

export const metadata: Metadata = {
  title: "Security Disclosure — Kryex Labs",
  description: "How to report a security vulnerability in Kryex Code or kryexlabs.com, and what to expect after you do.",
  alternates: { canonical: "https://www.kryexlabs.com/security/disclosure" },
  openGraph: { type: "website", url: "https://www.kryexlabs.com/security/disclosure" },
};

export default function SecurityDisclosurePage() {
  return (
    <>
      <Nav />
      <main id="page-content" className="legal-page">
        <div className="wrap">
          <DocsPageHead
            icon={I.Shield}
            kicker="Security"
            title="Reporting a vulnerability"
            lede="Found a security issue in Kryex Code, Kryex Server, Kryex Admin, or this website? Tell us directly, before posting it publicly — we'll work with you to fix it."
          />

          <div className="docs-content">
            <h2 id="how-to-report">How to report</h2>
            <p>
              Email <a href="mailto:support@kryexlabs.com">support@kryexlabs.com</a> with a
              description of the issue, the component it affects, and steps to reproduce it.
              Include a proof of concept if you have one — it's the fastest way for us to confirm
              and fix the problem. If the report involves sensitive details, ask us for a way to
              share it privately before sending anything over email.
            </p>

            <h2 id="response-time">What to expect</h2>
            <p>
              We acknowledge every report within <strong>2 business days</strong> and give you an
              initial assessment — confirmed, not reproducible, or under investigation — within{" "}
              <strong>5 business days</strong>. For a confirmed issue, we'll keep you updated as we
              work on a fix and tell you when it ships.
            </p>

            <h2 id="scope">Scope</h2>
            <p>
              This covers the Kryex Code desktop app, Kryex Server, Kryex Admin, and
              kryexlabs.com. Please don't test against another customer's deployment or data
              without their separate permission — test against your own instance, or ask us for a
              sandbox.
            </p>

            <h2 id="good-faith">Good-faith research</h2>
            <p>
              We won't pursue legal action against reports made in good faith that follow this
              process: no public disclosure before a fix ships, no access to data beyond what's
              needed to demonstrate the issue, and no disruption to other users or systems.
            </p>

            <h2 id="credit">Credit</h2>
            <p>
              If you'd like to be credited once the issue is fixed, let us know in your report and
              we'll acknowledge you — otherwise we keep reports confidential by default.
            </p>
          </div>
        </div>
      </main>
      <Footer />
      <AskAssistant pageLabel="Security Disclosure" />
    </>
  );
}
