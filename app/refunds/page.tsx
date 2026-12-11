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
  title: "Refund and Cancellation Policy — Kryex Labs",
  description:
    "Untouched Kryex Pass credit is refunded within 24 hours of buying; mistakes on our side are always refunded. How to cancel, and how long a refund takes.",
  path: "/refunds",
  kicker: "Legal",
});

export default function RefundsPage() {
  return (
    <>
      <Nav />
      <main id="page-content" className="legal-page">
        <div className="wrap">
          <DocsPageHead
            icon={I.List}
            kicker="Legal"
            title="Refund and Cancellation Policy"
            lede={`Last updated ${B.updated}. This covers Kryex Pass and Claude credit bought from Kryex Labs. Kryex Code itself is free and has nothing to refund.`}
          />

          <div className="docs-content">
            <h2 id="summary">1. In short</h2>
            <ul>
              <li>
                Bought by mistake? If you haven&apos;t used any of the credit, ask within {B.refundHours} hours of buying
                and we refund the full price.
              </li>
              <li>
                After that, or once you&apos;ve started using it, credit can&apos;t be refunded. It never expires, so it
                stays yours to use.
              </li>
              <li>Charged twice, or charged with no credit on your account? We always refund you, at any time.</li>
              <li>There&apos;s no subscription and nothing renews, so there&apos;s nothing to cancel later.</li>
              <li>
                Write to <a href={`mailto:${B.email}`}>{B.email}</a>. We reply within {B.replyHours} hours.
              </li>
            </ul>

            <h2 id="what-you-buy">2. What you buy</h2>
            <p>
              Kryex Pass is prepaid credit for using AI models inside the Kryex app. You pay once. The credit is added to
              your Kryex account, and each model call uses up a little of it. The credit never expires. The packs and
              prices are on the <Link href="/pricing#kryex-pass">pricing page</Link>.
            </p>

            <h2 id="cancel">3. Cancelling an order</h2>
            <ul>
              <li>
                <strong>Before you pay:</strong> close the payment page. Nothing is charged. The payment link stops
                working by itself after 16 minutes.
              </li>
              <li>
                <strong>After you pay:</strong> the credit is on your account within moments (see the{" "}
                <Link href="/shipping">Shipping and Delivery Policy</Link>). To undo a purchase you haven&apos;t used,
                ask for a refund within {B.refundHours} hours, as described below.
              </li>
              <li>
                <strong>Nothing renews:</strong> every purchase is a single payment. Kryex Labs never charges you again
                unless you buy again.
              </li>
            </ul>

            <h2 id="refunds">4. When we refund</h2>
            <h3>Within {B.refundHours} hours of buying, with the credit untouched</h3>
            <ul>
              <li>We refund the full price, for any reason.</li>
              <li>
                Kryex Pass + Claude: if you&apos;ve used one part but not the other, we refund the untouched part. That
                is $11 of the price for the 500+ models credit, or $5 for the Claude credit.
              </li>
              <li>The refunded credit is removed from your account when the refund is made.</li>
            </ul>
            <h3>At any time</h3>
            <ul>
              <li>You were charged more than once for the same purchase. We refund the extra payment in full.</li>
              <li>
                You were charged but the credit never reached your account, and we can&apos;t add it within{" "}
                {B.deliveryHours} hours of hearing from you. We refund in full, or add the credit if you&apos;d rather
                have it.
              </li>
              <li>
                Kryex Labs stops offering Kryex Pass, or closes your account without you breaking our{" "}
                <Link href="/terms">Terms</Link>. We refund the share of the price that matches your unused credit.
              </li>
              <li>
                Pass calls fail because of a problem on our side. We put back the credit those calls used.
              </li>
            </ul>
            <h3>When we don&apos;t refund</h3>
            <ul>
              <li>Credit you&apos;ve started using, and credit more than {B.refundHours} hours after you bought it.</li>
              <li>
                Unused credit on an account closed for fraud or for breaking our <Link href="/terms">Terms</Link>.
              </li>
              <li>
                A model answering badly, or a provider changing or retiring a model you used.
              </li>
            </ul>
            <p>Nothing in this policy takes away a right to a refund that the law where you live gives you.</p>

            <h2 id="how">5. How to ask for a refund</h2>
            <ol>
              <li>
                Email <a href={`mailto:${B.email}`}>{B.email}</a> from the email address of your Kryex account.
              </li>
              <li>
                Include the Razorpay payment ID from your receipt (it starts with <code>pay_</code>) and a line saying why
                you want the refund.
              </li>
              <li>
                We reply within {B.replyHours} hours. If a refund is due, we start it within {B.refundStartDays} working
                days.
              </li>
            </ol>

            <h2 id="timing">6. How you get the money back</h2>
            <ul>
              <li>
                Razorpay sends the refund to the card, UPI account, bank account or PayPal account you paid with. We
                can&apos;t refund to anywhere else.
              </li>
              <li>
                It usually arrives within 5–7 working days after we start it, depending on your bank. UPI is often
                faster.
              </li>
              <li>
                We refund in Indian rupees, the currency you were charged in. If you paid through PayPal in another
                currency, PayPal converts it back. The amount you receive can differ slightly from what you paid,
                because exchange rates move.
              </li>
            </ul>

            <h2 id="disputes">7. Please talk to us first</h2>
            <p>
              If something&apos;s wrong with a payment, email us before you open a dispute with your bank or PayPal.
              It&apos;s nearly always faster. If you&apos;re not happy with our answer, write to our grievance officer.
              Their contact details are on the <Link href="/contact">contact page</Link>.
            </p>

            <h2 id="seller">8. Who you&apos;re buying from</h2>
            <p>
              Kryex Pass is sold by {S.who}.{S.address ? ` Address: ${S.address}.` : ""} Email:{" "}
              <a href={`mailto:${B.email}`}>{B.email}</a>.{S.phone ? ` Phone: ${S.phone}.` : ""}
            </p>

            <h2 id="changes">9. Changes to this policy</h2>
            <p>
              If this policy changes, the date at the top changes with it. A purchase is always covered by the policy
              that was in force on the day you paid.
            </p>
          </div>
        </div>
      </main>
      <Footer />
      <AskAssistant pageLabel="Refund and Cancellation Policy" />
    </>
  );
}
