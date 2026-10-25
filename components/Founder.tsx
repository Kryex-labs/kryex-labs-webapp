"use client";

import { useReducedMotion, useReveal } from "./useReveal";
import RevealText from "./RevealText";
import * as BI from "./BrandIcons";

/* Founder section — company voice for the "why," then two founders
   presented as equals: each gets the same treatment, photo beside their
   own bio, rather than one founder owning a full photo+narrative column
   and the other reduced to a caption underneath. Deepak's Eton Solutions
   background lives in HIS card now, not folded into the company
   narrative — that keeps the narrative company-voiced while still
   giving him the same "here's my real background" weight Pranav's card
   has.

   Three independent reveal triggers (intro, Deepak, Pranav) rather than
   one shared one — each block animates in as the reader actually
   scrolls to it instead of all firing together the moment the section
   edge clears the viewport. Same rule as before applies to all three:
   the IntersectionObserver watches the unclipped wrapper, never the
   clip-path'd element itself — a clipped-to-zero element can't ever
   report itself as visible. */
export default function Founder() {
  const reduced = useReducedMotion();
  const intro = useReveal<HTMLDivElement>(reduced);
  const deepak = useReveal<HTMLDivElement>(reduced);
  const pranav = useReveal<HTMLDivElement>(reduced);

  return (
    <section className="founder">
      <div className="wrap">
        <div className={`founder-intro reveal reveal-up ${intro.shown ? "shown" : ""}`} ref={intro.ref}>
          <div className="founder-intro-text">
            <RevealText as="h2" lines={["Why we built this."]} />

            <p>
              Every serious &ldquo;AI governance&rdquo; product on the market today inspects the
              model call and stops there — the prompt going out, the completion coming back.
              Nobody was standing between the decision and the action. The moment an agent stops
              suggesting code and starts <em>running</em> it, that&apos;s the point that actually
              matters to a regulated enterprise — and almost nobody was governing it, self-hosted,
              before it happened. We started Kryex Labs to close that gap.
            </p>

            <div className="founder-quote">
              <p>
                Every action executes exactly once — <span className="accent">governed, or not at all.</span>
              </p>
            </div>

            <p>
              That standard is deliberately hard to meet: self-hosted by construction, default
              deny everywhere, fail closed on anything a classifier doesn&apos;t recognize. Not
              because it reads well in a pitch, but because it&apos;s the only version of this
              we&apos;d trust running against our own infrastructure — and the only version worth
              asking an enterprise security team to trust against theirs.
            </p>

            <p>
              Kryex Labs is a focused team building one system to be correct, not five to look
              impressive in a demo. If your organization needs autonomous AI engineering that
              never leaves your walls, we&apos;d like to talk.
            </p>
          </div>

          {/* Fills the column the text alone left empty at wide widths —
              real content (the same facts that used to sit at the bottom
              of the narrative), not a decorative filler graphic. */}
          <div className="founder-intro-stats">
            <div className="founder-stat">
              <span className="founder-stat-label">Founded</span>
              <span className="founder-stat-value">2026</span>
            </div>
            <div className="founder-stat">
              <span className="founder-stat-label">Focus</span>
              <span className="founder-stat-value">Secure AI coding agent</span>
            </div>
            <div className="founder-stat">
              <span className="founder-stat-label">Headquarters</span>
              <span className="founder-stat-value">Bangalore, India</span>
            </div>
            <div className="founder-stat">
              <span className="founder-stat-label">Team</span>
              <span className="founder-stat-value">2 founders</span>
            </div>
          </div>
        </div>

        <div className="founder-people">
          <div className={`founder-person reveal reveal-up ${deepak.shown ? "shown" : ""}`} ref={deepak.ref}>
            <div className={`founder-person-photo reveal-clip ${deepak.shown ? "shown" : ""}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/deepak-khimavath.jpg" alt="Deepak Khimavath, Founder & Co-CEO and CTO of Kryex Labs" />
            </div>
            <div className="founder-person-info">
              <h3>Deepak Khimavath</h3>
              <span className="founder-person-role">
                Founder &amp; Co-CEO, CTO
                <a
                  className="founder-person-linkedin"
                  href="https://www.linkedin.com/in/deepak-khimavath-338074219/"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Deepak Khimavath on LinkedIn"
                >
                  <BI.LinkedIn className="ico" />
                </a>
              </span>
              <p>
                Built Kryex's governance engine, policy model and the infrastructure it runs
                on. Before Kryex, he built and shipped production AI agents
                at Eton Solutions: a PR review agent rolled out across multiple engineering teams
                that cut review turnaround time and kept the team&apos;s standards consistent, and
                a debugging agent developers used directly against their own tickets to track down
                and fix issues. Those agents worked, and they ran with no governance layer standing
                between what they decided and what they actually did.
              </p>
            </div>
          </div>

          <div className={`founder-person reveal reveal-up ${pranav.shown ? "shown" : ""}`} ref={pranav.ref}>
            <div
              className={`founder-person-photo placeholder reveal-clip ${pranav.shown ? "shown" : ""}`}
              aria-hidden="true"
            >
              <span>PA</span>
            </div>
            <div className="founder-person-info">
              <h3>Pranav Anurag</h3>
              <span className="founder-person-role">
                Founder &amp; Co-CEO, CSO
                <a
                  className="founder-person-linkedin"
                  href="https://www.linkedin.com/in/pranav-anurag-4a6a01210/"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Pranav Anurag on LinkedIn"
                >
                  <BI.LinkedIn className="ico" />
                </a>
              </span>
              <p>
                Previously Chief Growth &amp; Strategy Officer at a sponge iron manufacturer and
                its parent company, where he led its turnaround after acquisition. At Kryex, his
                research into the competitive landscape and product-market fit shaped how Kryex
                Code differentiates — validating the product against what enterprises actually
                need, non-technical work that ran alongside the engineering, not after it.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
