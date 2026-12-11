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
    "The terms for using kryexlabs.com, a Kryex account, and buying Kryex Pass. Enterprise deployments are governed by their own customer agreement.",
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
            lede={`Last updated ${B.updated}. These terms cover using kryexlabs.com, having a Kryex account, and buying Kryex Pass. Installing Kryex Code is also covered by its License Agreement. An enterprise deployment is governed by the separate written agreement made with that company.`}
          />

          <div className="docs-content">
            <h2 id="who">1. Who we are</h2>
            <p>
              &quot;Kryex Labs&quot;, &quot;we&quot; and &quot;us&quot; mean {S.who}.
              {S.address ? ` Address: ${S.address}.` : ""} Email: <a href={`mailto:${B.email}`}>{B.email}</a>. &quot;You&quot; means the person using
              the site or a Kryex account.
            </p>

            <h2 id="acceptance">2. Acceptance</h2>
            <p>
              By using this site, signing in to Kryex, or buying Kryex Pass, you agree to these terms. If you don&apos;t
              agree, don&apos;t use them.
            </p>

            <h2 id="using-the-site">3. Using the site</h2>
            <p>
              You&apos;re welcome to browse, read the docs, download Kryex Code and request a demo. You may not scrape the
              site at a rate that degrades it for others, try to get around its security measures, or use it to spread
              malware or attack anything connected to it.
            </p>

            <h2 id="account">4. Your Kryex account</h2>
            <ul>
              <li>
                Keep your sign-in to yourself. You&apos;re responsible for what happens in your account. Tell us at once
                if you think someone else has used it.
              </li>
              <li>
                Kryex Code&apos;s own rules are in the <Link href="/legal/eula">License Agreement</Link>.
              </li>
              <li>
                Don&apos;t use Kryex, or any model through it, to break the law or another person&apos;s rights. Don&apos;t
                attack, overload or get around the limits of Kryex or the model providers. Don&apos;t resell access to
                Kryex or its models, and don&apos;t run automated traffic meant to drain free usage or credit.
              </li>
              <li>
                Each model provider has its own usage rules, and they apply to what you send that provider through
                Kryex.
              </li>
              <li>
                We may suspend or close an account that breaks these terms. Where we can, we tell you why first and give
                you a chance to fix it.
              </li>
            </ul>

            <h2 id="kryex-pass">5. Buying Kryex Pass</h2>
            <h3>What it is</h3>
            <ul>
              <li>
                Kryex Pass is prepaid credit, in US dollars, for using AI models inside the Kryex app. The packs and
                what each includes are on the <Link href="/pricing#kryex-pass">pricing page</Link>.
              </li>
              <li>
                Each model call uses credit at that model&apos;s own price: what its provider charges for it, or
                Anthropic&apos;s list price for Claude. The app shows what&apos;s left.
              </li>
              <li>
                It&apos;s usage inside Kryex, not money. It has no cash value, earns no interest, and can&apos;t be
                withdrawn, moved to another account or sold.
              </li>
            </ul>
            <h3>Price and payment</h3>
            <ul>
              <li>
                Prices are set in US dollars. You pay in Indian rupees, worked out at the live exchange rate when you go
                to pay and rounded up to the whole rupee. The payment page shows the exact rupee amount before you pay.
              </li>
              <li>
                The price you see is the whole price you pay. Where a pack includes a payment and currency fee, the
                pricing page shows it as part of that price, next to the credit you get. Nothing is added at checkout.
              </li>
              <li>
                Kryex Labs isn&apos;t registered for GST at present, so no GST or other tax is added. The fee is Kryex
                Labs&apos; own charge for payment and currency costs, not a tax.
              </li>
              <li>
                If you pay from outside India, PayPal shows the price in your currency. PayPal or your bank may add its
                own currency conversion charge. That charge is theirs, not ours.
              </li>
              <li>
                Payments are processed by Razorpay (and by PayPal, if you pay with PayPal). Kryex Labs never sees your
                card number, UPI PIN or bank login.
              </li>
              <li>
                A purchase is complete once Razorpay confirms the payment. The credit is then added to your account; see
                the <Link href="/shipping">Shipping and Delivery Policy</Link>.
              </li>
            </ul>
            <h3>How long it lasts</h3>
            <ul>
              <li>Credit never expires while your account is open.</li>
              <li>
                The models available can change. Providers add, change and retire models, and we may add or remove a
                model or provider. If Kryex Labs stops offering Kryex Pass, we refund the share of the price that matches
                your unused credit.
              </li>
            </ul>
            <h3>Refunds and cancellation</h3>
            <p>
              See the <Link href="/refunds">Refund and Cancellation Policy</Link>. Nothing renews, so there&apos;s no
              subscription to cancel.
            </p>

            <h2 id="ip">6. Intellectual property</h2>
            <p>
              This site&apos;s content belongs to Kryex Labs: the design, the copy, and the Kryex name and mark. You may
              link to it or quote it with attribution. You may not copy the site, its design or its product screens.
              Product, brand and model names (Anthropic, OpenAI, Google, Mistral and others) belong to their owners. We
              use them only to describe what works with Kryex. Using them doesn&apos;t claim any partnership or
              endorsement.
            </p>

            <h2 id="third-party">7. Other services</h2>
            <p>
              Kryex sends your requests to the model you pick, through that model&apos;s provider: for example
              Anthropic, OpenAI or Google, or a model routing service that connects to them. Payments go through Razorpay and PayPal. The site is hosted
              on Vercel. Its AI assistant runs on Mistral AI, and email goes through Hostinger. The assistant is a
              guide, not advice; verify anything important with us. Each service works under its own terms. The <Link href="/privacy">Privacy Policy</Link> says
              what is shared with each.
            </p>

            <h2 id="disclaimers">8. Disclaimers</h2>
            <p>
              AI models can be wrong. Check what they produce before you rely on it. The site, the AI assistant on it,
              and Kryex are provided as they are. We work to keep them accurate and running, but we don&apos;t promise
              they&apos;ll be free of errors or always available. Nothing here takes away rights you have under
              consumer law that can&apos;t be excluded.
            </p>

            <h2 id="liability">9. Limitation of liability</h2>
            <p>
              As far as the law allows, Kryex Labs isn&apos;t liable for indirect or consequential losses arising from
              your use of the site or Kryex. For a Kryex Pass purchase, our total liability is limited to what you paid
              for it. Nothing here limits liability where the law doesn&apos;t allow it to be limited.
            </p>

            <h2 id="successor">10. If Kryex Labs becomes a company</h2>
            <p>
              Kryex Labs is run by an individual today and plans to register as a company. When it does, we may
              transfer your account, your unused credit and these terms to that company. Your rights stay the same.
              We&apos;ll tell you by email when it happens.
            </p>

            <h2 id="grievance">11. Complaints and grievances</h2>
            <p>
              Email <a href={`mailto:${B.email}`}>{B.email}</a> first. If that doesn&apos;t settle it, write to our
              grievance officer, {S.officer}, at the same address with &quot;Grievance&quot; in the subject.
              We confirm receipt within {B.replyHours} hours and resolve it within one month. Full details are on the{" "}
              <Link href="/contact">contact page</Link>.
            </p>

            <h2 id="governing-law">12. Governing law</h2>
            <p>
              These terms are governed by the laws of India. Disputes go to {S.courts}. This
              doesn&apos;t take away a consumer&apos;s right to bring a complaint where the law allows.
            </p>

            <h2 id="changes">13. Changes to these terms</h2>
            <p>
              If these terms change, the date at the top of this page changes too. For a big change, we email account
              holders first. A purchase is always covered by the terms in force on the day you paid.
            </p>

            <h2 id="contact">14. Contact</h2>
            <p>
              Questions about these terms: <a href={`mailto:${B.email}`}>{B.email}</a>.
            </p>
          </div>
        </div>
      </main>
      <Footer />
      <AskAssistant pageLabel="Terms of Service" />
    </>
  );
}
