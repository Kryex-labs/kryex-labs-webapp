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
  title: "Cancellation and Refund Policy — Kryex Labs",
  description:
    "Cancellation and refund terms for Kryex Pass and Claude models credit purchased from Kryex Labs: one-time payments, final sale, and how duplicate or undelivered payments are resolved.",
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
            title="Cancellation and Refund Policy"
            lede={`Last updated ${B.updated}. This policy applies to all purchases of Kryex Pass and Claude models credit made through kryexlabs.com and the Kryex app.`}
          />

          <div className="docs-content">
            <h2 id="overview">1. Overview</h2>
            <p>
              Kryex Pass and Claude models credit are digital products: prepaid credit for using AI models in the Kryex app,
              delivered to the customer&apos;s Kryex account on payment. Every purchase is a one-time payment. Kryex
              Labs does not sell subscriptions and does not charge customers on a recurring basis. Packs and prices are
              listed on the <Link href="/pricing#kryex-pass">pricing page</Link>.
            </p>

            <h2 id="cancellation">2. Cancellation</h2>
            <ul>
              <li>
                An order may be cancelled at any time before payment is completed, by closing the payment page. No
                amount is charged. Unpaid payment links expire automatically after {B.linkMinutes} minutes.
              </li>
              <li>
                Once payment is completed and the credit has been added to the customer&apos;s account, the order
                cannot be cancelled.
              </li>
            </ul>

            <h2 id="refunds">3. Refunds</h2>
            <p>
              All purchases are final. Credit, whether used or unused, is non-refundable, except in the following
              cases:
            </p>
            <ol>
              <li>
                <strong>Duplicate payment.</strong> Where a customer is charged more than once for the same order, the
                duplicate amount is refunded in full.
              </li>
              <li>
                <strong>Failed delivery.</strong> Where a payment succeeds but the credit is not added to the
                customer&apos;s account within {B.deliveryHours} hours of the customer reporting it, Kryex Labs will,
                at the customer&apos;s choice, add the credit or refund the payment in full.
              </li>
              <li>
                <strong>Where required by law.</strong> Where a refund is required under applicable law.
              </li>
            </ol>

            <h2 id="request">4. Requesting a refund</h2>
            <p>
              To request a refund under section 3, write to <a href={`mailto:${B.email}`}>{B.email}</a> from the email
              address registered to the Kryex account, quoting the Razorpay payment ID (beginning <code>pay_</code>)
              and a description of the issue. Kryex Labs responds within {B.replyHours} hours.
            </p>

            <h2 id="processing">5. Processing</h2>
            <ul>
              <li>Approved refunds are initiated within {B.refundStartDays} business days of approval.</li>
              <li>
                Refunds are made only to the original payment method. Depending on the bank or payment provider, the
                amount is usually credited within 5–7 business days of initiation.
              </li>
              <li>
                Refunds are issued in Indian rupees, the currency of the original charge. For payments made through
                PayPal, PayPal converts the refund at its prevailing rate.
              </li>
            </ul>

            <h2 id="disputes">6. Payment disputes</h2>
            <p>
              Customers are requested to contact Kryex Labs before raising a dispute or chargeback with their bank or
              PayPal. Kryex Labs may suspend accounts associated with fraudulent or abusive chargebacks.
            </p>

            <h2 id="contact">7. Contact</h2>
            <p>
              {S.entity}
              {S.address ? `, ${S.address}` : ""}. Email: <a href={`mailto:${B.email}`}>{B.email}</a>
              {S.phone ? `. Phone: ${S.phone}` : ""}. Grievances may be raised as described on the{" "}
              <Link href="/contact">contact page</Link>.
            </p>

            <h2 id="changes">8. Changes to this policy</h2>
            <p>
              Kryex Labs may update this policy from time to time. The date at the top of this page shows when it was
              last changed. A purchase is governed by the policy in force on the date of payment.
            </p>
          </div>
        </div>
      </main>
      <Footer />
      <AskAssistant pageLabel="Cancellation and Refund Policy" />
    </>
  );
}
