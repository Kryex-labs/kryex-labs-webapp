import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import Link from "next/link";
import "../docs.css";
import Nav from "@/components/Nav";
import Footer from "@/components/Footer";
import AskAssistant from "@/components/AskAssistant";
import DocsPageHead from "@/components/DocsPageHead";
import * as I from "@/components/Icons";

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
            lede="Last updated November 2026. This covers kryexlabs.com — this website — and Kryex Code on the web at app.kryexlabs.com (section 10). Beyond that, it does not cover Kryex Code, the product: in a self-hosted deployment, your data runs inside your own infrastructure and Kryex Labs never receives it. That distinction is the whole point of what we build, so it's worth stating here too, not just in the pitch."
          />

          <div className="docs-content">
            <h2 id="scope">1. Scope</h2>
            <p>
              This policy explains what happens to information when you visit kryexlabs.com,
              submit the demo form, or use the AI assistant embedded on the site. It does not
              govern how Kryex Code — the product — handles your organization&apos;s code, data,
              or credentials once you deploy it; that is governed by your own infrastructure&apos;s
              security boundary and, once you&apos;re a customer, by a separate agreement. The one
              exception is Kryex Code on the web, covered in <a href="#kryex-code-web">section 10</a>.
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
                <strong>Aggregate analytics.</strong> Which pages get visited, in aggregate, via
                Vercel Analytics. This does not use cookies and does not build a persistent profile
                of you as an individual visitor.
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
              We do not use advertising trackers, social media pixels, session-replay tools, or
              browser fingerprinting. We do not sell information to anyone, for any reason.
            </p>

            <h2 id="cookies">3. Cookies</h2>
            <p>
              This site does not use cookies for tracking. Your theme preference (dark or light)
              and the assistant panel&apos;s width are saved in your browser&apos;s local storage —
              a technical setting, not a cookie, and not something we can read or that leaves your
              device. Because there&apos;s no tracking to consent to, there&apos;s no cookie banner
              on this site. If that ever changes, this policy will change with it, publicly and
              first.
            </p>

            <h2 id="how-we-use-it">4. How we use it</h2>
            <ul>
              <li>Demo request details are used to respond to you and follow up about Kryex.</li>
              <li>Assistant conversations are used only to generate the answer you asked for.</li>
              <li>Job applications are used only to consider you for the role you applied for.</li>
              <li>Analytics are used in aggregate, to understand which pages are actually useful.</li>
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
                <strong>Vercel</strong> (United States) — hosts this site and provides the
                cookie-free analytics described above.
              </li>
              <li>
                <strong>Hostinger</strong> — delivers the confirmation and notification emails sent
                after a demo request or a job application, and the download notifications described above.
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
              our servers beyond the single request/response that answers your question. Analytics
              are retained in aggregate, per Vercel&apos;s standard window, and were never tied to
              your identity in the first place.
            </p>

            <h2 id="your-rights">7. Your rights</h2>
            <p>
              Wherever you are, you can ask us to tell you what we hold about you, correct it, or
              delete it. Given how little we actually store — no database of visitor profiles, no
              persisted chat history — most requests resolve immediately. Email{" "}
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

            <h2 id="kryex-code-web">10. Kryex Code on the web</h2>
            <p>
              Kryex Code on the web (app.kryexlabs.com). When you use Kryex Code in your browser, your sessions
              and files are kept on the private disk of your own cloud machine, not in a shared database. So that
              the Kryex Code desktop app can list your cloud sessions without starting that machine, Kryex Cloud
              keeps a short list of them: each session&apos;s title, whether it&apos;s a Chat or a Code session, its
              GitHub repository name, and when it was last updated. Never the conversation itself. We also keep
              the computers you&apos;ve allowed to open your cloud machine (their name, platform and last IP
              address), and a security log of when they connected. The session list and your allowed computers
              are deleted when you delete your account, and you can remove an allowed computer at any time.
            </p>

            <h2 id="changes">11. Changes to this policy</h2>
            <p>
              If what this site actually collects changes, this page changes with it — the date at
              the top will move, and material changes will be called out here, not buried in a
              version history you have to dig for.
            </p>

            <h2 id="contact">12. Contact</h2>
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
