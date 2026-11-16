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
    "Paid, part-time, remote internship at Kryex Labs: use Kryex Code hands-on and write LinkedIn posts developers and tech leads stop scrolling for.",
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
              <li><span>Type</span><b>Paid, part-time internship</b></li>
            </ul>
          </div>
        </header>

        <div className="wrap careers-role-grid">
          <article className="careers-jd">
            <section>
              <h2>About Kryex</h2>
              <p>
                Kryex Labs builds Kryex Code, an AI coding agent. You describe what you want built, and it reads your
                project, writes the code, runs it and checks it: on your computer, on a Kryex cloud machine at
                app.kryexlabs.com, or self-hosted inside a company. It works with Claude, GPT, Gemini and other models,
                has plugins, and connects to tools like GitHub, Jira and Notion.
              </p>
            </section>

            <section>
              <h2>The role</h2>
              <p>
                We build a lot, and we&apos;re not telling enough people about it. We&apos;re looking for a Content
                &amp; Community Intern who uses Kryex Code hands-on and turns what it really does into posts developers
                and tech leads stop scrolling for. No filler and no generic &quot;AI will change everything&quot; posts.
                Just real things you tried, built or found.
              </p>
            </section>

            <section>
              <h2>What you&apos;ll do</h2>
              <ul>
                <li>Use Kryex Code yourself (the desktop app, the web version, plugins and connectors) so you write from experience.</li>
                <li>Write LinkedIn posts for the Kryex Labs page, and drafts for founders&apos; profiles.</li>
                <li>Turn each Kryex update into something worth reading, with a screenshot or a short screen recording.</li>
                <li>Track what works and reply to comments.</li>
              </ul>
            </section>

            <section>
              <h2>You&apos;ll do well here if you</h2>
              <ul>
                <li>Write clear, simple English and can explain a technical thing to someone who isn&apos;t technical.</li>
                <li>Know the basics of code and how software gets built. You don&apos;t have to be a software engineer (if you are, that&apos;s a plus). If you&apos;re into tech and AI and like figuring things out, that works.</li>
                <li>Are curious about AI and developer tools, and like trying things before writing about them.</li>
                <li>Are a college student (any year, any branch).</li>
              </ul>
            </section>

            <section>
              <h2>What you get</h2>
              <ul>
                <li>Work directly with the founders on a real product used by developers.</li>
                <li>Your name on work people actually see.</li>
                <li>A certificate and a letter of recommendation.</li>
              </ul>
              <p className="careers-note">This is a paid, part-time, remote internship.</p>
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
              One task, no cover letter.
            </p>
            <ol className="careers-task">
              <li>Try Kryex Code free: <a href="https://www.kryexlabs.com/download">download it</a> or use{" "}
                <a href="https://app.kryexlabs.com">app.kryexlabs.com</a>.</li>
              <li>Write a LinkedIn post about what you tried. Publish it or send it as a draft, your choice.</li>
              <li>Apply below with that post, your LinkedIn profile and your resume.</li>
            </ol>
            <p className="careers-apply-sub">
              We&apos;re hiring one intern right now, and we only review applications that include the task. If you
              publish it, tag Kryex Labs. We&apos;ll share the ones we like.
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
