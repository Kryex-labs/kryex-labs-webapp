import type { Metadata } from "next";
import Link from "next/link";
import { pageMeta } from "@/lib/seo";
import "../../careers.css";
import Nav from "@/components/Nav";
import Footer from "@/components/Footer";
import CareersApplyForm from "@/components/CareersApplyForm";

export const metadata: Metadata = pageMeta({
  title: "Content & Community Intern — Careers at Kryex Labs",
  description:
    "Remote content internship at Kryex Labs: use Kryex Code hands-on and write LinkedIn posts developers actually want to read.",
  path: "/careers/content-marketing-intern",
  card: "Content & Community Intern",
  kicker: "Careers",
});

export default function ContentInternPage() {
  return (
    <>
      <Nav />
      <main id="page-content">
        <header className="careers-hero careers-hero-role">
          <div className="wrap">
            <Link href="/careers" className="careers-back">← All roles</Link>
            <p className="careers-eyebrow">Marketing · Internship</p>
            <h1>Content &amp; Community Intern</h1>
            <ul className="careers-facts" aria-label="Role details">
              <li><span>Where</span><b>Remote (India)</b></li>
              <li><span>Type</span><b>Internship</b></li>
            </ul>
          </div>
        </header>

        <div className="wrap careers-role-grid">
          <article className="careers-jd">
            <section>
              <h2>About Kryex</h2>
              <p>
                Kryex Code is an AI coding agent: you describe what you want built, and it reads your project, writes
                the code, runs it and checks it — on your computer, on a Kryex cloud machine at app.kryexlabs.com, or
                self-hosted inside a company. It works with Claude, GPT, Gemini and other models, has plugins, connects
                to tools like GitHub, Jira and Notion, and keeps companies in control of what agents can do.
              </p>
            </section>

            <section>
              <h2>The role</h2>
              <p>
                We build a lot, and we&apos;re not telling enough people about it. You&apos;ll be the person who uses
                Kryex Code every week, understands what it really does, and turns that into posts developers and tech
                leads stop scrolling for. No filler, no generic &quot;AI will change everything&quot; posts — real
                things you tried, built or found.
              </p>
            </section>

            <section>
              <h2>What you&apos;ll do</h2>
              <ul>
                <li>Use Kryex Code hands-on — the desktop app, the web version, plugins and connectors — so you can write about it from experience.</li>
                <li>Write LinkedIn posts for the Kryex Labs page, and drafts for our founders&apos; profiles in their voice.</li>
                <li>Turn each Kryex update into something worth reading: what changed, why it matters, and a screenshot or a short screen recording.</li>
                <li>Keep a simple content calendar and track what works (reach, comments, clicks) so we get better every month.</li>
                <li>Reply to comments and keep an eye on what developers are saying about coding agents.</li>
              </ul>
            </section>

            <section>
              <h2>You&apos;ll do well here if you</h2>
              <ul>
                <li>Write clear, simple English — you can explain a technical thing to someone who isn&apos;t technical.</li>
                <li>Are curious about AI and developer tools, and like trying things yourself before writing about them.</li>
                <li>Are a college student (any year, any branch).</li>
                <li>Bonus: you already post on LinkedIn, make short videos, or use Canva or a screen recorder.</li>
              </ul>
              <p className="careers-note">You don&apos;t need to know how to code. You do need to be willing to try things and ask questions.</p>
            </section>

            <section>
              <h2>What you get</h2>
              <ul>
                <li>A certificate and a letter of recommendation when you finish well.</li>
                <li>Direct work with the founders on a real product used by developers — and your name on work people see.</li>
                <li>Kryex Code to use for your work with us.</li>
              </ul>
            </section>

            <section>
              <h2>How we&apos;ll work with you</h2>
              <p>
                You write, we review. Every post is approved before it goes out. For the company page you&apos;ll get
                posting access; for founders&apos; profiles you write drafts and they post them. We never share
                passwords.
              </p>
            </section>
          </article>

          <aside className="careers-apply" id="apply" aria-labelledby="apply-title">
            <h2 id="apply-title">Apply</h2>
            <p className="careers-apply-sub">
              One real task instead of a cover letter: use Kryex Code (free —{" "}
              <a href="https://www.kryexlabs.com/download">download it</a> or use{" "}
              <a href="https://app.kryexlabs.com">app.kryexlabs.com</a>), then publish a LinkedIn post about it on your own
              profile and paste the link here.
            </p>
            <CareersApplyForm role="content-marketing-intern" roleTitle="Content & Community Intern" />
            <p className="careers-contact">Questions about this role? Email <a href="mailto:deepak@kryexlabs.com">deepak@kryexlabs.com</a>.</p>
          </aside>
        </div>
      </main>
      <Footer />
    </>
  );
}
