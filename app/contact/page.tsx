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
  title: "Contact — Kryex Labs",
  description: "How to reach Kryex Labs: support, payments and refunds, grievances, and enterprise.",
  path: "/contact",
  kicker: "Contact",
});

export default function ContactPage() {
  return (
    <>
      <Nav />
      <main id="page-content" className="legal-page">
        <div className="wrap">
          <DocsPageHead
            icon={I.List}
            kicker="Contact"
            title="Contact us"
            lede={`We answer every email within ${B.replyHours} hours, usually much sooner.`}
          />

          <div className="docs-content">
            <h2 id="support">Support, payments and refunds</h2>
            <ul>
              <li>
                Email: <a href={`mailto:${B.email}`}>{B.email}</a>
              </li>
              {S.phone ? <li>Phone: {S.phone}</li> : null}
              <li>
                About a payment? Send it from your Kryex account&apos;s email address and include the Razorpay payment ID
                (it starts with <code>pay_</code>).
              </li>
            </ul>

            <h2 id="business">Business details</h2>
            <ul>
              <li>
                Name: {B.brand}, {S.runBy}
              </li>
              {S.address ? <li>Address: {S.address}</li> : <li>Based in India</li>}
            </ul>

            <h2 id="grievance">Grievance officer</h2>
            <p>
              Not happy with how we handled something? Write to our grievance officer. We confirm we&apos;ve received
              your complaint within {B.replyHours} hours, and resolve it within one month.
            </p>
            <ul>
              <li>
                {S.officerLine}
              </li>
              <li>
                Email: <a href={`mailto:${B.email}`}>{B.email}</a> (put &quot;Grievance&quot; in the subject)
              </li>
              {S.phone ? <li>Phone: {S.phone}</li> : null}
            </ul>

            <h2 id="enterprise">Enterprise</h2>
            <p>
              Want Kryex inside your company? <Link href="/demo">Request a demo</Link>.
            </p>

            <h2 id="policies">Our policies</h2>
            <ul>
              <li>
                <Link href="/terms">Terms of Service</Link>
              </li>
              <li>
                <Link href="/privacy">Privacy Policy</Link>
              </li>
              <li>
                <Link href="/refunds">Refund and Cancellation Policy</Link>
              </li>
              <li>
                <Link href="/shipping">Shipping and Delivery Policy</Link>
              </li>
              <li>
                <Link href="/pricing">Pricing</Link>
              </li>
            </ul>
          </div>
        </div>
      </main>
      <Footer />
      <AskAssistant pageLabel="Contact" />
    </>
  );
}
