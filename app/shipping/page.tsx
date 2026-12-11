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
    "Kryex Pass is delivered online, to your Kryex account, within moments of payment. Nothing is shipped.",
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
            lede={`Last updated ${B.updated}. Everything Kryex Labs sells is digital. Nothing is shipped, and there are no shipping charges.`}
          />

          <div className="docs-content">
            <h2 id="what">1. What is delivered</h2>
            <ul>
              <li>
                <strong>Kryex Pass and Claude credit:</strong> prepaid credit for using AI models inside the Kryex app.
                It&apos;s added to the Kryex account you were signed in to when you bought it.
              </li>
              <li>
                <strong>Kryex Code:</strong> free to <Link href="/download">download</Link> and to use on the{" "}
                <Link href="/web">web</Link>.
              </li>
            </ul>

            <h2 id="when">2. When it arrives</h2>
            <ul>
              <li>
                The credit is added as soon as Razorpay confirms your payment. That&apos;s usually within a minute.
              </li>
              <li>
                When you come back from the payment page, it says &quot;Payment received&quot; and shows your balance.
              </li>
              <li>
                In the Kryex app, the pass&apos;s models appear in your model list under &quot;Kryex Pass&quot;, on
                every device you sign in to. What&apos;s left is shown in Settings › Models.
              </li>
              <li>
                Sometimes a bank takes longer to confirm a payment. The return page then says it&apos;s still
                confirming and checks again by itself.
              </li>
            </ul>

            <h2 id="late">3. If it doesn&apos;t arrive</h2>
            <p>
              If money left your account but the credit isn&apos;t on your Kryex account within an hour, email{" "}
              <a href={`mailto:${B.email}`}>{B.email}</a>. Send it from your Kryex account&apos;s email address and
              include the Razorpay payment ID (it starts with <code>pay_</code>). We reply within {B.replyHours} hours.
              If we can&apos;t add the credit within {B.deliveryHours} hours, we refund you in full (see the{" "}
              <Link href="/refunds">Refund and Cancellation Policy</Link>).
            </p>

            <h2 id="where">4. Where we sell</h2>
            <ul>
              <li>In India, you can pay with UPI, Indian cards and netbanking.</li>
              <li>
                Outside India, you can pay with PayPal where it&apos;s offered on the payment page. PayPal shows the
                amount in your own currency.
              </li>
              <li>The credit works the same wherever you are.</li>
            </ul>

            <h2 id="contact">5. Contact</h2>
            <p>
              {S.who}
              {S.address ? `, ${S.address}` : ""}. Email: <a href={`mailto:${B.email}`}>{B.email}</a>.
              {S.phone ? ` Phone: ${S.phone}.` : ""}
            </p>
          </div>
        </div>
      </main>
      <Footer />
      <AskAssistant pageLabel="Shipping and Delivery Policy" />
    </>
  );
}
