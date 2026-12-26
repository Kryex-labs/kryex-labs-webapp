import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import Link from "next/link";
import "../docs.css";
import Nav from "@/components/Nav";
import Footer from "@/components/Footer";
import AskAssistant from "@/components/AskAssistant";
import DocsPageHead from "@/components/DocsPageHead";
import * as I from "@/components/Icons";
import { BUSINESS as B, SELLER as S } from "@/lib/business";

export const metadata: Metadata = pageMeta({
  title: "Terms of Service — Kryex Labs",
  description:
    "Terms governing the use of kryexlabs.com, Kryex accounts and the purchase of Kryex Pass. Enterprise deployments are governed by a separate customer agreement.",
  path: "/terms",
  kicker: "Legal",
});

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
            lede={`Last updated 26 December 2026. These Terms govern access to kryexlabs.com, the use of Kryex accounts and the purchase of Kryex Pass. Kryex Code is also subject to its License Agreement. Enterprise deployments are governed by a separate written agreement.`}
          />

          <div className="docs-content">
            <h2 id="who">1. Definitions</h2>
            <p>
              &quot;Kryex Labs&quot;, &quot;Kryex&quot;, &quot;we&quot;, &quot;us&quot; and &quot;our&quot; refer to{" "}
              {S.entity}
              {S.address ? `, ${S.address}` : ""}. &quot;You&quot; and &quot;customer&quot; refer to any person who
              accesses the website, holds a Kryex account or purchases Kryex Pass. &quot;Credit&quot; means prepaid
              credit purchased as Kryex Pass or Claude models credit.
            </p>

            <h2 id="acceptance">2. Acceptance</h2>
            <p>
              By accessing the website, signing in to Kryex or purchasing Kryex Pass, you agree to be bound by these
              Terms. If you do not agree, you must not use the website or the services.
            </p>

            <h2 id="using-the-site">3. Use of the website</h2>
            <p>
              You may browse the website, read the documentation, download Kryex Code and request a demo. You must not
              scrape the website in a manner that degrades its performance, attempt to circumvent its security
              measures, or use it to distribute malware or attack any connected system.
            </p>

            <h2 id="account">4. Accounts and acceptable use</h2>
            <ul>
              <li>
                You are responsible for keeping your sign-in credentials secure and for all activity on your account.
                You must notify us promptly of any unauthorised use.
              </li>
              <li>
                Use of Kryex Code is also governed by the <Link href="/legal/eula">License Agreement</Link>.
              </li>
              <li>
                You must not use Kryex, or any model accessed through it, to violate any law or the rights of others;
                to attack, overload or circumvent the limits of Kryex or any model provider; to resell access to Kryex
                or its models; or to generate automated traffic intended to consume free usage or credit.
              </li>
              <li>
                The usage policies of each model provider apply to content you send to that provider through Kryex.
              </li>
              <li>We may suspend or terminate any account that breaches these Terms.</li>
            </ul>

            <h2 id="kryex-pass">5. Kryex Pass</h2>
            <h3>5.1 Description</h3>
            <ul>
              <li>
                Kryex Pass is prepaid credit, denominated in US dollars, for using AI models in the Kryex app. The
                available packs are listed on the <Link href="/pricing#kryex-pass">pricing page</Link>.
              </li>
              <li>
                Each model request is charged against the credit at the applicable price for that model. The remaining
                balance is shown in the Kryex app.
              </li>
              <li>
                Credit is a prepaid entitlement to use the service. It has no cash value, earns no interest, and cannot
                be withdrawn, exchanged for cash, transferred to another account or resold.
              </li>
            </ul>
            <h3>5.2 Pricing and payment</h3>
            <ul>
              <li>
                Prices are listed in US dollars and charged in Indian rupees at the prevailing exchange rate at the time
                of payment. The exact amount payable is shown on the payment page before payment is made.
              </li>
              <li>
                The price displayed is the total amount payable, including any payment processing and currency
                conversion fee shown in the price breakdown on the pricing page. No additional charges are added at
                checkout.
              </li>
              <li>
                International customers may pay by PayPal, which may display the amount in local currency. Any currency
                conversion charge applied by PayPal or the customer&apos;s bank is the customer&apos;s responsibility.
              </li>
              <li>
                Payments are processed by Razorpay and, where selected, PayPal. Kryex Labs does not receive or store
                card numbers, UPI PINs or banking credentials.
              </li>
              <li>
                A purchase is complete when Razorpay confirms the payment. Delivery is governed by the{" "}
                <Link href="/shipping">Shipping and Delivery Policy</Link>.
              </li>
            </ul>
            <h3>5.3 Validity and availability</h3>
            <ul>
              <li>Credit does not expire while the customer&apos;s account remains active.</li>
              <li>
                The models and providers available through Kryex may change. Kryex Labs may add, modify or withdraw any
                model, provider or pack, and may modify or discontinue Kryex Pass.
              </li>
            </ul>
            <h3>5.4 Cancellation and refunds</h3>
            <p>
              All purchases are final, except as set out in the{" "}
              <Link href="/refunds">Cancellation and Refund Policy</Link>. Kryex Pass is not a subscription and is never
              renewed or charged automatically.
            </p>

            <h2 id="ip">6. Intellectual property</h2>
            <p>
              The website&apos;s content, including its design, text and the Kryex name and mark, belongs to Kryex Labs.
              You may link to the website and quote it with attribution. The source code in our
              public GitHub projects, including this website&apos;s code, is licensed under the GNU Affero General
              Public License, version 3.0. You may copy, change and share it under that license, and nothing in these
              Terms or the License Agreement limits that. The license does not cover the Kryex name or mark.
              Otherwise, you may not copy the website, its design or
              its product screens. Third-party product, brand and model names (including Anthropic, OpenAI, Google and
              Mistral) belong to their respective owners and are used only to describe compatibility with Kryex. Their
              use does not imply any partnership or endorsement.
            </p>

            <h2 id="third-party">7. Third-party services</h2>
            <p>
              Kryex sends requests to the model you select through that model&apos;s provider or through a model
              routing service connected to it. Payments are processed by Razorpay and PayPal. The website is hosted on
              Vercel, its AI assistant runs on Mistral AI, and email is delivered through Hostinger. Each third-party
              service operates under its own terms. The <Link href="/privacy">Privacy Policy</Link> describes what
              information is shared with each.
            </p>

            <h2 id="disclaimers">8. Disclaimers</h2>
            <p>
              AI models can produce inaccurate output, and you should review any output before relying on it. The
              website, its AI assistant and Kryex are provided on an &quot;as is&quot; and &quot;as available&quot;
              basis, without warranty that they will be error-free or uninterrupted. Nothing in these Terms excludes
              rights that cannot be excluded under applicable consumer law.
            </p>

            <h2 id="liability">9. Limitation of liability</h2>
            <p>
              To the maximum extent permitted by law, Kryex Labs is not liable for any indirect, incidental or
              consequential loss arising from the use of the website or Kryex. Our total liability in connection with a
              Kryex Pass purchase is limited to the amount paid for that purchase. Nothing in these Terms limits
              liability that cannot be limited by law.
            </p>

            <h2 id="assignment">10. Assignment</h2>
            <p>
              Kryex Labs may assign or transfer these Terms, together with any account and unused credit, to an
              affiliate or successor entity. Your rights under these Terms are not affected by any such transfer.
            </p>

            <h2 id="grievance">11. Grievance redressal</h2>
            <p>
              Complaints may be sent to <a href={`mailto:${B.email}`}>{B.email}</a>. Where a complaint is not resolved,
              it may be escalated to the Grievance Officer, whose details are on the{" "}
              <Link href="/contact">contact page</Link>. Complaints are acknowledged within {B.replyHours} hours and
              resolved within one month of receipt.
            </p>

            <h2 id="governing-law">12. Governing law and jurisdiction</h2>
            <p>
              These Terms are governed by the laws of India. Subject to any rights of consumers under applicable law,
              disputes are subject to the exclusive jurisdiction of {S.courts}.
            </p>

            <h2 id="changes">13. Changes to these Terms</h2>
            <p>
              Kryex Labs may amend these Terms from time to time. The date at the top of this page shows when they were
              last changed. Material changes are notified to account holders by email. A purchase is governed by the
              Terms in force on the date of payment.
            </p>

            <h2 id="contact">14. Contact</h2>
            <p>
              Questions about these Terms may be sent to <a href={`mailto:${B.email}`}>{B.email}</a>.
            </p>
          </div>
        </div>
      </main>
      <Footer />
      <AskAssistant pageLabel="Terms of Service" />
    </>
  );
}
