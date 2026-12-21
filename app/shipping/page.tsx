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
  title: "Shipping and Delivery Policy — Kryex Labs",
  description:
    "Kryex Labs sells digital products only. Kryex Pass and Claude models credit are delivered electronically to the customer's Kryex account on payment confirmation.",
  path: "/shipping",
  kicker: "Legal",
});

export default function ShippingPage() {
  return (
    <>
      <Nav />
      <main id="page-content" className="legal-page">
        <div className="wrap">
          <DocsPageHead
            icon={I.List}
            kicker="Legal"
            title="Shipping and Delivery Policy"
            lede={`Last updated ${B.updated}. This policy describes how Kryex Labs delivers its products.`}
          />

          <div className="docs-content">
            <h2 id="digital">1. Digital delivery</h2>
            <p>
              Kryex Labs sells digital products only. No physical goods are shipped, and no shipping or handling charges
              apply.
            </p>

            <h2 id="method">2. Delivery method</h2>
            <ul>
              <li>
                <strong>Kryex Pass and Claude models credit</strong> are delivered electronically to the Kryex account used to
                make the purchase.
              </li>
              <li>
                <strong>Kryex Code</strong> is available free of charge for <Link href="/download">download</Link> and
                on the <Link href="/web">web</Link>.
              </li>
            </ul>

            <h2 id="timeline">3. Delivery timeline</h2>
            <ul>
              <li>
                Credit is added to the customer&apos;s account immediately after Razorpay confirms the payment, normally
                within minutes.
              </li>
              <li>
                A confirmation page is shown on completion of payment. The credit is then available in the Kryex app on
                every device signed in to the account, and the balance is shown under Settings › Models.
              </li>
              <li>
                Where the customer&apos;s bank takes longer to confirm a payment, delivery is completed once
                confirmation is received, and in any case within {B.deliveryHours} hours.
              </li>
            </ul>

            <h2 id="issues">4. Delivery issues</h2>
            <p>
              If credit has not been received within {B.deliveryHours} hours of a successful payment, write to{" "}
              <a href={`mailto:${B.email}`}>{B.email}</a> from the email address registered to the Kryex account,
              quoting the Razorpay payment ID (beginning <code>pay_</code>). Kryex Labs responds within{" "}
              {B.replyHours} hours. Undelivered orders are resolved as set out in the{" "}
              <Link href="/refunds">Cancellation and Refund Policy</Link>.
            </p>

            <h2 id="area">5. Service area</h2>
            <ul>
              <li>India: payment by UPI, debit and credit cards, and netbanking.</li>
              <li>International: payment by PayPal, where offered on the payment page.</li>
            </ul>

            <h2 id="contact">6. Contact</h2>
            <p>
              {S.entity}
              {S.address ? `, ${S.address}` : ""}. Email: <a href={`mailto:${B.email}`}>{B.email}</a>
              {S.phone ? `. Phone: ${S.phone}` : ""}.
            </p>
          </div>
        </div>
      </main>
      <Footer />
      <AskAssistant pageLabel="Shipping and Delivery Policy" />
    </>
  );
}
