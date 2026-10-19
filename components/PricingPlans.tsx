"use client";

import Link from "next/link";
import * as I from "./Icons";
import * as BI from "./BrandIcons";
import { useReducedMotion, useReveal } from "./useReveal";

/* ═══════════════════════════════════════════════════════════════════════
   The two real plans. Free lists what's actually in Kryex Code today
   (the same feature set the home page and docs already claim); Enterprise
   lists exactly the governance/security facts the Security page itself
   establishes (RBAC + grants ladder, append-only audit trail, self-hosted/
   air-gapped) — nothing invented here that isn't already true elsewhere
   on the site. "Talk to enterprise" and "Get started" both route to real
   destinations: the demo/contact form and the Windows download page,
   never a dead link. ═══════════════════════════════════════════════════ */

const FREE_MODELS = "Claude Opus 5.5, Sonnet 5.5 and Haiku 5.5 included free — no API key needed";

/* Shown as marks under the free-models line so the lineup reads at a
   glance. Monochrome, like every other brand mark on the site. Qwen has
   no mark in BrandIcons yet, so it's a text tag rather than a guessed
   logo. Families only, never versions. */
const FREE_MODEL_MARKS = [
  { label: "GPT", Logo: BI.OpenAI },
  { label: "Claude", Logo: BI.Claude },
  { label: "Gemini", Logo: BI.GoogleGemini },
  { label: "Mistral", Logo: BI.MistralAI },
];

const FREE_FEATURES = [
  "Autonomous coding agent",
  FREE_MODELS,
  "Plan Mode (task planning)",
  "Background tasks",
  "Subagents",
  "Skills (create & use)",
  "Agent memory",
  "Bring your own model (BYOM)",
  "No model markup",
  "Local development on your machine",
];

const ENTERPRISE_FEATURES = [
  "Everything in Free, running only on the models you connect",
  "Self-hosted deployment",
  "Fully air-gapped capable",
  "Runs in your VPC / own infrastructure",
  "RBAC with grants and policy controls",
  "Read / Write / Admin capability control",
  "Approve-first human sign-off",
  "Live per-user & per-model quotas",
  "Kryex Admin console",
  "Customer-owned audit trail (append-only)",
  "Governed tools (SQL, shell, browser, infra, MCP)",
  "Priority support & onboarding",
];

export default function PricingPlans() {
  const reduced = useReducedMotion();
  const reveal = useReveal<HTMLDivElement>(reduced);

  return (
    <section className="pricing-plans">
      <div className="wrap">
        <div className={`pricing-cards ${reveal.shown ? "shown" : ""}`} ref={reveal.ref}>
          <div className="pricing-card" style={{ ["--i" as string]: 0 }}>
            <span className="pricing-tier">Free</span>
            <h3>Start with Kryex Code</h3>
            <p className="pricing-card-sub">Everything you need to experience the agent.</p>

            <div className="pricing-price">
              <span className="pricing-price-amount">$0</span>
            </div>

            <Link className="btn btn-primary pricing-cta" href="/download">
              Get started
            </Link>

            <ul className="pricing-features">
              {FREE_FEATURES.map((f) => (
                <li key={f}>
                  <span className="pricing-check">
                    <I.Check className="ico" />
                  </span>
                  {f === FREE_MODELS ? (
                    <span className="pricing-models">
                      {f}
                      <span className="pricing-model-row">
                        {FREE_MODEL_MARKS.map(({ label, Logo }) => (
                          <span className="pricing-model" key={label} title={label}>
                            <Logo className="pricing-model-ico" />
                            {label}
                          </span>
                        ))}
                        <span className="pricing-model">Qwen Coder</span>
                        <span className="pricing-model more">+ more</span>
                      </span>
                    </span>
                  ) : (
                    f
                  )}
                </li>
              ))}
            </ul>

            <p className="pricing-card-foot">
              Perfect for individual developers, hobbyists, and small projects.
            </p>
          </div>

          <div className="pricing-card enterprise" style={{ ["--i" as string]: 1 }}>
            <span className="pricing-recommended">Recommended</span>
            <span className="pricing-tier">Enterprise</span>
            <h3>Kryex inside your walls</h3>
            <p className="pricing-card-sub">Full control. Full security. Built for enterprise.</p>

            <div className="pricing-custom">
              <span className="pricing-custom-ico">
                <I.Building className="ico" />
              </span>
              <div>
                <span className="pricing-custom-label">Custom pricing</span>
                <span className="pricing-custom-note">Tailored to your organization</span>
              </div>
            </div>

            <Link className="btn btn-invert pricing-cta" href="/demo">
              Talk to enterprise
            </Link>

            <ul className="pricing-features">
              {ENTERPRISE_FEATURES.map((f) => (
                <li key={f}>
                  <span className="pricing-check">
                    <I.Check className="ico" />
                  </span>
                  {f}
                </li>
              ))}
            </ul>

            <p className="pricing-card-foot">For security-sensitive and regulated organizations.</p>
          </div>
        </div>

        <div className="pricing-note">
          <span className="pricing-note-ico">
            <I.Info className="ico" />
          </span>
          <p>
            <strong>Free models, or bring your own</strong>
            <br />
            Free includes Claude Opus 5.5, Sonnet 5.5 and Haiku 5.5, plus GPT, Gemini, Qwen Coder,
            Mistral and more. Bring your own key anytime and pay your provider directly; Kryex never marks up
            your provider&apos;s bill. Enterprise runs only the models you connect, inside your
            walls.
          </p>
          <Link className="pricing-note-link" href="/docs/en/bring-your-own-model">
            Learn more <I.ArrowRight className="ico" />
          </Link>
        </div>
      </div>
    </section>
  );
}
