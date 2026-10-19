import Link from "next/link";
import * as I from "./Icons";
import * as BI from "./BrandIcons";

/* Same marks as the Pricing page's free-models line: monochrome, families
   only, Qwen as a text tag (no mark in BrandIcons yet). */
const FREE_MODEL_MARKS = [
  { label: "GPT", Logo: BI.OpenAI },
  { label: "Claude", Logo: BI.Claude },
  { label: "Gemini", Logo: BI.GoogleGemini },
  { label: "Mistral", Logo: BI.MistralAI },
];

/* ═══════════════════════════════════════════════════════════════════════
   Home → pricing teaser. Sits right after "How it deploys": that section
   explains Kryex running on your machine vs. inside your own
   infrastructure, which is exactly the Free vs. Enterprise split, so the
   price lands where the reader has just understood what each one is.

   Same two plans and the same facts as the Pricing page (PricingPlans.tsx)
   — nothing here is new or different. Static and server-rendered: fully
   visible on first paint, no reveal gating. Flat surfaces, no glow. ═══ */

export default function PricingTeaser() {
  return (
    <section className="ptz" id="pricing">
      <div className="wrap">
        <div className="ptz-head">
          <span className="ptz-eyebrow">Pricing</span>
          <h2>Start free. Bring it inside your walls when you&apos;re ready.</h2>
        </div>

        <div className="ptz-plans">
          <article className="ptz-plan">
            <span className="ptz-tier">Free</span>
            <div className="ptz-price">
              <strong>$0</strong>
            </div>
            <p>
              The full agent on your own machine, with Claude Opus 5.5, Sonnet 5.5 and Haiku 5.5 included free — no API key needed.
            </p>
            <div className="ptz-models" aria-label="Free models included: Claude Opus 5.5, Sonnet 5.5 and Haiku 5.5, plus GPT, Gemini, Mistral, Qwen Coder and more">
              {FREE_MODEL_MARKS.map(({ label, Logo }) => (
                <span className="ptz-model" key={label}>
                  <Logo className="ptz-model-ico" />
                  {label}
                </span>
              ))}
              <span className="ptz-model">Qwen Coder</span>
              <span className="ptz-model more">+ more</span>
            </div>
            <Link className="btn btn-primary" href="/download">
              Download Kryex Code
            </Link>
          </article>

          <article className="ptz-plan ent">
            <span className="ptz-tier">Enterprise</span>
            <div className="ptz-price">
              <strong>Custom</strong>
              <span>for your organization</span>
            </div>
            <p>
              Self-hosted or air-gapped, RBAC with grants, approve-first sign-off, live quotas, the
              admin console, and an audit trail you own. Runs only the models you connect, inside
              your walls.
            </p>
            <Link className="btn btn-outline" href="/demo">
              Talk to us <I.ArrowRight className="ico" />
            </Link>
          </article>
        </div>

        <p className="ptz-note">
          Bring your own key anytime — Kryex never marks up your provider&apos;s bill.{" "}
          <Link href="/pricing">Compare plans</Link>
        </p>
      </div>
    </section>
  );
}
