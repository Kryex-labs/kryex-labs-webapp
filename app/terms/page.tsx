import type { Metadata } from "next";
import Link from "next/link";
import "../docs.css";
import Nav from "@/components/Nav";
import Footer from "@/components/Footer";
import AskAssistant from "@/components/AskAssistant";
import DocsPageHead from "@/components/DocsPageHead";
import * as I from "@/components/Icons";

export const metadata: Metadata = {
  title: "Terms of Service — Kryex Labs",
  description: "The terms for using kryexlabs.com — this website, not the Kryex Code product, which is governed by its own customer agreement.",
  alternates: { canonical: "https://www.kryexlabs.com/terms" },
  openGraph: { type: "website", url: "https://www.kryexlabs.com/terms" },
};

export default function TermsPage() {
  return (
    <>
      <Nav />
      <main id="page-content" className="legal-page">
        <div className="wrap">
          <DocsPageHead
            icon={I.List}
            kicker="Legal"
            title="Terms of Service"
            lede="Last updated August 2026. These terms cover using kryexlabs.com — browsing the site, submitting the demo form, talking to the AI assistant. They don't cover Kryex Code itself, which a separate customer agreement governs once you're actually running it."
          />

          <div className="docs-content">
            <h2 id="acceptance">1. Acceptance</h2>
            <p>
              By using this site, you agree to these terms. If you don&apos;t agree, the only
              obligation on you is to not use the site — nothing more is asked of you than that.
            </p>

            <h2 id="using-the-site">2. Using the site</h2>
            <p>
              You&apos;re welcome to browse, read the docs, and request a demo. You may not scrape
              the site at a rate that degrades it for others, attempt to bypass the security
              measures on the demo form, or use the site to distribute malware or attack anything
              connected to it.
            </p>

            <h2 id="the-assistant">3. The AI assistant</h2>
            <p>
              The chat assistant on this site is an informational tool, not a substitute for
              talking to our team, and not legal, security, or compliance advice for your own
              organization. It answers from what&apos;s actually written on this site&apos;s pages
              — it can still be wrong, and you shouldn&apos;t make a purchasing or architectural
              decision based on it alone. If something it says matters, verify it with us directly
              at <a href="mailto:support@kryexlabs.com">support@kryexlabs.com</a> or through a real
              demo.
            </p>

            <h2 id="demo-requests">4. Demo requests</h2>
            <p>
              Submitting the demo form is a request for a conversation, not a contract, an order,
              or a commitment on either side. If you become a customer, that relationship is
              governed by a separate written agreement negotiated at that time — not by this page.
            </p>

            <h2 id="ip">5. Intellectual property</h2>
            <p>
              The content on this site — the design, the copy, the Kryex name and mark — belongs to
              Kryex Labs. You&apos;re welcome to link to it or quote it with attribution; you&apos;re
              not licensed to copy the site itself, its design, or its product screens for your own
              use.
            </p>
            <p>
              Product, brand, and model names referenced on this site (Anthropic, OpenAI, Google,
              Mistral, and others) belong to their respective owners and are used only to describe
              real compatibility — not to claim any partnership or endorsement.
            </p>

            <h2 id="third-party">6. Third-party services</h2>
            <p>
              The AI assistant is powered by Mistral AI; this site is hosted on Vercel; demo-request
              email is delivered through Hostinger. Each operates under its own terms — see the{" "}
              <Link href="/privacy">Privacy Policy</Link> for exactly what&apos;s shared with each.
            </p>

            <h2 id="disclaimers">7. Disclaimers</h2>
            <p>
              This site, and the AI assistant on it, are provided as-is. We work to keep everything
              on it accurate — see the{" "}
              <Link href="/docs/en/getting-started">docs</Link> for what&apos;s honestly shipped versus
              roadmap — but we don&apos;t warrant that the site or the assistant will be error-free,
              uninterrupted, or perfectly accurate at every moment.
            </p>

            <h2 id="liability">8. Limitation of liability</h2>
            <p>
              To the extent the law allows, Kryex Labs isn&apos;t liable for indirect, incidental,
              or consequential damages arising from your use of this website. Nothing here limits
              liability where the law doesn&apos;t allow it to be limited.
            </p>

            <h2 id="governing-law">9. Governing law</h2>
            <p>
              These terms are governed by the laws of India, without regard to conflict-of-law
              principles, reflecting where Kryex Labs is based.
            </p>

            <h2 id="changes">10. Changes to these terms</h2>
            <p>
              If these terms change, the date at the top of this page changes with them. Continued
              use of the site after a change means you accept the updated terms.
            </p>

            <h2 id="contact">11. Contact</h2>
            <p>
              Questions about these terms: <a href="mailto:support@kryexlabs.com">support@kryexlabs.com</a>.
            </p>
          </div>
        </div>
      </main>
      <Footer />
      <AskAssistant pageLabel="Terms of Service" />
    </>
  );
}
