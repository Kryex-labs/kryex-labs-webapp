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
  title: "Privacy Policy — Kryex Labs",
  description:
    "What kryexlabs.com actually collects, why, and who it's shared with — the demo form, the AI assistant, and analytics, itemized honestly.",
  path: "/privacy",
  kicker: "Legal",
});

/* Scoped deliberately to this WEBSITE, not the Kryex Code product —
   see "Scope" below for why that line matters more for a governance
   company than most. Every data flow described here is real, audited
   against the actual codebase (contact route, assistant route, the
   analytics package in the root layout) rather than templated. */
export default function PrivacyPage() {
  return (
    <>
      <Nav />
      <main id="page-content" className="legal-page">
        <div className="wrap">
          <DocsPageHead
            icon={I.Lock}
            kicker="Legal"
            title="Privacy Policy"
            lede="Last updated 11 December 2026. This covers kryexlabs.com — this website — Kryex on the web at app.kryexlabs.com (section 10), and buying Kryex Pass (section 11). Beyond that, it does not cover Kryex Code, the product: in a self-hosted deployment, your data runs inside your own infrastructure and Kryex Labs never receives it. That distinction is the whole point of what we build, so it's worth stating here too, not just in the pitch."
          />

          <div className="docs-content">
            <h2 id="scope">1. Scope</h2>
            <p>
              This policy explains what happens to information when you visit kryexlabs.com,
              submit the demo form, or use the AI assistant embedded on the site. It does not
              govern how Kryex Code — the product — handles your organization&apos;s code, data,
              or credentials once you deploy it; that is governed by your own infrastructure&apos;s
              security boundary and, once you&apos;re a customer, by a separate agreement. The
              exceptions are Kryex on the web, covered in <a href="#kryex-code-web">section 10</a>, and Kryex
              Pass purchases, covered in <a href="#kryex-pass">section 11</a>.
            </p>
            <p>
              This website and Kryex accounts are operated by {S.entity}
              {S.address ? `, ${S.address}` : ""}, which is responsible for your information under this policy.
            </p>

            <h2 id="what-we-collect">2. What we collect</h2>
            <p>We collect exactly six things, and nothing beyond them:</p>
            <ul>
              <li>
                <strong>Demo requests.</strong> When you submit the form on the{" "}
                <Link href="/demo">Request a Demo</Link> page: your name, work email, company (optional),
                and whatever you write in the message field.
              </li>
              <li>
                <strong>AI assistant conversations.</strong> The bottom-bar assistant on every page,
                and the interactive chat mode in the homepage product demo, send what you type — and
                the page&apos;s own visible text, when relevant to your question — to our AI provider
                to generate a response.
              </li>
              <li>
                <strong>Job applications.</strong> When you apply on the{" "}
                <Link href="/careers">Careers</Link> page: your name, email, phone (optional), college,
                course and year, your LinkedIn profile, the link to your post (or its text), your resume (a PDF),
                and what else you write in the form. Applications are emailed to us and kept in our hiring
                records, not on this website.
              </li>
              <li>
                <strong>Site analytics.</strong> For each page you open and each Download click: the page, the
                site that sent you here (its name only, e.g. google.com or chatgpt.com) and any campaign tags in
                the link, your approximate location (country, region and city, from our hosting provider), whether
                you&apos;re on a phone, tablet or computer, and the time. To count unique visitors without a cookie,
                your IP address and browser are turned into a code using a secret that changes every day; the IP
                address itself is never stored, and the code can&apos;t be reversed or used to follow you from one
                day to the next. Where analytics cookies are allowed (see Cookies below), a random id in a cookie
                ties your visits together and, if you create a Kryex account, to that account, so we can see which
                pages and sources lead people to sign up. We also use Vercel Analytics for aggregate page counts.
              </li>
              <li>
                <strong>Download notifications.</strong> When you click Download on the{" "}
                <Link href="/download">Download</Link> page, we receive an email notification
                containing the installer version, the time, your approximate location (country,
                region and city, derived from your connection by our hosting provider), your
                browser and operating system, your language, and the page you came from. It does
                not include your IP address, your name, or your email.
              </li>
              <li>
                <strong>Abuse-prevention data.</strong> When you submit the demo form or a job
                application, use the assistant, or click Download, your IP address is held in server memory briefly to
                rate-limit abuse, then discarded. It is never written to disk.
              </li>
            </ul>
            <p>
              We do not use advertising trackers, social media pixels, or session-replay tools, and we
              don&apos;t use your browser&apos;s characteristics to recognise you across days. We do not sell
              information to anyone, for any reason.
            </p>

            <h2 id="cookies">3. Cookies</h2>
            <p>
              We use two first-party analytics cookies, set on kryexlabs.com and shared with our sign-in page
              (auth.kryexlabs.com), never with anyone else:
            </p>
            <ul>
              <li>
                <strong>kx_vid</strong> — a random id (nothing about you is in it) that ties your visits together
                and, if you sign up, to your Kryex account. Kept for a year.
              </li>
              <li>
                <strong>kx_src</strong> — a note of how you first found us: the referring site&apos;s name, any
                campaign tags, the first page you saw and when. Kept for 90 days.
              </li>
            </ul>
            <p>
              If you&apos;re in the EU, the EEA, the UK or Switzerland, we ask before setting them, and nothing is
              set unless you choose Allow. Elsewhere they&apos;re set by default. You can say no at any time by
              clearing this site&apos;s cookies (in the EU, the EEA, the UK and Switzerland you&apos;ll be asked
              again) or by emailing us; choosing No thanks removes them. Your choice itself is remembered in a
              <strong> kx_consent</strong> cookie for a year, and a short-lived <strong>kx_ask</strong> cookie
              only tells the page to show the question. Your theme preference and the assistant panel&apos;s width
              are kept in your browser&apos;s local storage, which never leaves your device.
            </p>

            <h2 id="how-we-use-it">4. How we use it</h2>
            <ul>
              <li>Demo request details are used to respond to you and follow up about Kryex.</li>
              <li>Assistant conversations are used only to generate the answer you asked for.</li>
              <li>Job applications are used only to consider you for the role you applied for.</li>
              <li>Site analytics are used to understand which pages are useful, where visitors come from, and what leads people to try Kryex — never for advertising.</li>
              <li>Download notifications are used only to see how many people download Kryex Code, and roughly from where.</li>
              <li>Abuse-prevention data is used only to stop automated abuse of the demo form, the assistant, and the download button.</li>
            </ul>

            <h2 id="who-we-share-with">5. Who we share it with</h2>
            <p>
              We use a small number of named providers to run this site — never data brokers,
              never ad networks, never anyone we haven&apos;t named here:
            </p>
            <ul>
              <li>
                <strong>Mistral AI</strong> (France) — processes what you type into the AI
                assistant, to generate its response. Your message is sent for that single request;
                we don&apos;t maintain a stored conversation history on our servers.
              </li>
              <li>
                <strong>Vercel</strong> (United States) — hosts this site, provides the approximate location
                used in site analytics, and the aggregate Vercel Analytics described above.
              </li>
              <li>
                <strong>Hostinger</strong> — delivers the confirmation and notification emails sent
                after a demo request or a job application, and the download notifications described above.
              </li>
              <li>
                <strong>Razorpay</strong> (India), and <strong>PayPal</strong> if you pay with it — process Kryex
                Pass payments (<a href="#kryex-pass">section 11</a>).
              </li>
            </ul>
            <p>
              We&apos;d disclose information beyond this list only if legally required to — a valid
              court order, for instance — and never for marketing purposes.
            </p>

            <h2 id="retention">6. How long we keep it</h2>
            <p>
              Demo request details, job applications and download notifications live in email, not a database —
              retained per our normal mailbox practice, not indefinitely by design. AI assistant conversations are not persisted on
              our servers beyond the single request/response that answers your question. Site analytics
              (described in section 2) are stored by Kryex Labs so we can look back at trends; they hold no IP
              addresses, and a visit is linked to a person only through the kx_vid cookie, where that&apos;s
              allowed, if they sign up. Ask us and we&apos;ll delete what&apos;s linked to you.
            </p>

            <h2 id="your-rights">7. Your rights</h2>
            <p>
              Wherever you are, you can ask us to tell you what we hold about you, correct it, or
              delete it, including the site analytics linked to your account. We keep no persisted chat history,
              and visits are stored without IP addresses, so most requests resolve immediately. Email{" "}
              <a href="mailto:support@kryexlabs.com">support@kryexlabs.com</a> and we&apos;ll handle
              it directly, not through a support queue.
            </p>

            <h2 id="security">8. Security</h2>
            <p>
              Traffic to this site is encrypted in transit (HTTPS). The little personal data we
              collect is handled by the named providers above, not stored in a database we run
              ourselves. Server-side secrets (API keys, mail credentials) are never exposed to the
              browser.
            </p>

            <h2 id="childrens-privacy">9. Children&apos;s privacy</h2>
            <p>
              This site is a B2B product website. It isn&apos;t directed at children, and we
              don&apos;t knowingly collect information from anyone under 16.
            </p>

            <h2 id="kryex-code-web">10. Kryex on the web</h2>
            <p>
              When you chat with Kryex in your browser (app.kryexlabs.com) or in the Chat tab of the desktop app,
              your chats are kept in your Kryex account on Kryex Cloud, so that they are the same on every device.
              They stay there until you delete them.
            </p>
            <p>
              Coding sessions on the web ended on 16 December 2026. If you used them, your projects and
              conversations are kept in your own private folder in our cloud storage so that you can download them
              (app.kryexlabs.com, Code). Kryex Cloud also still holds the short list of those sessions (title, Chat or
              Code, GitHub repository name, when it was last updated), the computers you allowed to open them (name,
              platform and last IP address), and a security log of when they connected. To have your files deleted,
              write to us from your account&apos;s email address; the list and the allowed computers are deleted when
              you delete your account.
            </p>

            <h2 id="kryex-pass">11. Buying Kryex Pass</h2>
            <ul>
              <li>
                <strong>Payment information:</strong> payments are made on Razorpay&apos;s payment page and, where
                selected, through PayPal. Card, UPI and bank details are collected by Razorpay and PayPal under their own
                privacy policies. Kryex Labs does not receive or store them.
              </li>
              <li>
                <strong>Transaction records:</strong> Razorpay provides us with the payment ID, amount, currency, status
                and time of each payment. These are stored with the Kryex account and the pack purchased.
              </li>
              <li>
                <strong>Usage records:</strong> to operate Kryex Pass we keep the credit balance and a record of each
                model request charged to it: the model, the number of tokens, the cost and the time. The content of
                requests is not recorded.
              </li>
              <li>
                <strong>Service notifications:</strong> purchases and payment or service errors are reported internally,
                with the account&apos;s email address, so that issues can be resolved promptly.
              </li>
              <li>
                <strong>Retention:</strong> transaction records are retained for the period required by applicable tax
                and accounting law, including after an account is deleted. Usage records are retained while the account
                is active.
              </li>
            </ul>

            <h2 id="changes">12. Changes to this policy</h2>
            <p>
              If what this site actually collects changes, this page changes with it — the date at
              the top will move, and material changes will be called out here, not buried in a
              version history you have to dig for.
            </p>

            <h2 id="contact">13. Contact</h2>
            <p>
              Questions about this policy, or a request regarding your data: <a href="mailto:support@kryexlabs.com">support@kryexlabs.com</a>.
            </p>
          </div>
        </div>
      </main>
      <Footer />
      <AskAssistant pageLabel="Privacy Policy" />
    </>
  );
}
