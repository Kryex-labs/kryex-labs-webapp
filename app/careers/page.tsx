import type { Metadata } from "next";
import Link from "next/link";
import { pageMeta } from "@/lib/seo";
import "../careers.css";
import Nav from "@/components/Nav";
import Footer from "@/components/Footer";
import RevealText from "@/components/RevealText";

export const metadata: Metadata = pageMeta({
  title: "Careers — Kryex Labs",
  description:
    "Join Kryex Labs. We build Kryex Code, the AI coding agent that does the whole job, with governance enterprises can trust. Open roles and how we hire.",
  path: "/careers",
  card: "Build the coding agent developers trust.",
  kicker: "Careers",
});

const ROLES = [
  {
    href: "/careers/content-marketing-intern",
    title: "Content & Community Intern",
    team: "Marketing",
    meta: ["Remote (India)", "Paid, part-time internship"],
    blurb:
      "Use Kryex Code every week and turn what it really does into posts developers want to read — on LinkedIn for Kryex Labs and its founders.",
  },
];

export default function CareersPage() {
  return (
    <>
      <Nav />
      <main id="page-content">
        <header className="careers-hero">
          <div className="wrap">
            <p className="careers-eyebrow">Careers</p>
            <RevealText as="h1" lines={["Build the coding agent", "developers trust."]} />
            <p className="careers-sub">
              Kryex Labs builds Kryex Code: give it the whole job and it builds it — on your computer, in the cloud,
              or inside your company&apos;s walls. We&apos;re a small team, and everyone here ships things people use.
            </p>
          </div>
        </header>

        <section className="careers-roles" aria-labelledby="open-roles">
          <div className="wrap">
            <h2 id="open-roles" className="careers-h2">Open roles</h2>
            <ul className="careers-role-list">
              {ROLES.map((r) => (
                <li key={r.href}>
                  <Link href={r.href} className="careers-role">
                    <div className="careers-role-main">
                      <span className="careers-role-team">{r.team}</span>
                      <span className="careers-role-title">{r.title}</span>
                      <span className="careers-role-blurb">{r.blurb}</span>
                      <span className="careers-role-meta">
                        {r.meta.map((m) => <span key={m}>{m}</span>)}
                      </span>
                    </div>
                    <span className="careers-role-go" aria-hidden="true">View role →</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="careers-how" aria-labelledby="how-we-hire">
          <div className="wrap">
            <h2 id="how-we-hire" className="careers-h2">How we hire</h2>
            <ol className="careers-steps">
              <li><b>Apply with a LinkedIn post</b><span>Use Kryex Code, write a LinkedIn post about what you tried, and send it with your resume — published or as a draft, your choice. No cover letter.</span></li>
              <li><b>We read every application</b><span>Ourselves, every word. If it&apos;s a fit, we email you to set up a call.</span></li>
              <li><b>A short call</b><span>Plus a small live task, close to the real work — shortlisted applicants only. No take-home assignment.</span></li>
              <li><b>Start</b><span>With real work from day one, and someone to ask.</span></li>
            </ol>
            <p className="careers-contact">Questions? Email <a href="mailto:deepak@kryexlabs.com">deepak@kryexlabs.com</a>.</p>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
