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
  title: "Contact Us — Kryex Labs",
  description: "Contact Kryex Labs: customer support, payments, grievance redressal and enterprise sales.",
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
            title="Contact Us"
            lede={`Kryex Labs responds to every enquiry within ${B.replyHours} hours.`}
          />

          <div className="docs-content">
            <h2 id="support">Customer support</h2>
            <ul>
              <li>
                Email: <a href={`mailto:${B.email}`}>{B.email}</a>
              </li>
              {S.phone ? <li>Phone: <a href={B.phoneHref}>{S.phone}</a></li> : null}
              <li>
                For payment enquiries, please write from the email address registered to your Kryex account and quote
                the Razorpay payment ID (beginning <code>pay_</code>).
              </li>
            </ul>

            <h2 id="business">Business information</h2>
            <ul>
              <li>{S.entity}</li>
              <li>{S.address ?? "India"}</li>
              <li>
                Email: <a href={`mailto:${B.email}`}>{B.email}</a>
              </li>
            </ul>

            <h2 id="grievance">Grievance redressal</h2>
            <p>
              In accordance with the Information Technology Act, 2000 and the Consumer Protection (E-Commerce) Rules,
              2020, complaints may be addressed to the Grievance Officer. Complaints are acknowledged within{" "}
              {B.replyHours} hours and resolved within one month of receipt.
            </p>
            <ul>
              {S.officer ? <li>Name: {S.officer}</li> : null}
              <li>Designation: {B.grievanceTitle}</li>
              <li>
                Email: <a href={`mailto:${B.email}`}>{B.email}</a>, with &quot;Grievance&quot; in the subject line
              </li>
              {S.phone ? <li>Phone: <a href={B.phoneHref}>{S.phone}</a></li> : null}
            </ul>

            <h2 id="enterprise">Enterprise sales</h2>
            <p>
              For Kryex deployments within an organisation, <Link href="/demo">request a demo</Link>.
            </p>

            <h2 id="policies">Policies</h2>
            <ul>
              <li>
                <Link href="/terms">Terms of Service</Link>
              </li>
              <li>
                <Link href="/privacy">Privacy Policy</Link>
              </li>
              <li>
                <Link href="/refunds">Cancellation and Refund Policy</Link>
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
      <AskAssistant pageLabel="Contact Us" />
    </>
  );
}
