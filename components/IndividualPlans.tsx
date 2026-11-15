import Link from "next/link";
import * as I from "./Icons";
import { WEB_APP_URL, TRY_LABEL } from "@/lib/web-app";

/* ═══════════════════════════════════════════════════════════════════════
   Individual home → three ways to run Kryex Code on your own machine.
   Free and your-own-model are live (same facts as the Pricing page);
   Kryex Pass is announced as coming soon — no price or terms until they're
   set. Enterprise is one link away, never mixed in here. ═══════════════ */

export default function IndividualPlans() {
  return (
    <section className="ipl" id="plans">
      <div className="wrap">
        <h2 className="ipl-h2">
          Three ways to put your team to work. <span className="ipl-muted">In your browser or on your desktop — the same Kryex Code.</span>
        </h2>

        <div className="ipl-grid">
          <article className="ipl-card">
            <span className="ipl-tier">Free</span>
            <h3>Start in a minute.</h3>
            <p>
              Claude Opus 5.5, Sonnet 5.5 and Haiku 5.5 included free — no API key needed. Plus GPT,
              Gemini, Qwen Coder, Mistral and more.
            </p>
            <a className="ipl-link" href={WEB_APP_URL}>
              {TRY_LABEL} <I.ArrowRight className="ico" />
            </a>
          </article>

          <article className="ipl-card">
            <span className="ipl-tier">Your own model</span>
            <h3>Use the key you already have.</h3>
            <p>
              Point Kryex Code at your own provider or endpoint. You pay your provider directly —
              Kryex never marks up the bill.
            </p>
            <Link className="ipl-link" href="/docs/en/bring-your-own-model">
              Bring your own model <I.ArrowRight className="ico" />
            </Link>
          </article>

          <article className="ipl-card">
            <span className="ipl-tier">
              Kryex Pass <em className="ipl-soon">Coming soon</em>
            </span>
            <h3>One pass, any model.</h3>
            <p>
              Pay Kryex once and get credits for whichever model you want to use — no separate keys
              or accounts with each provider.
            </p>
            <Link className="ipl-link" href="/pass">
              Join the waitlist <I.ArrowRight className="ico" />
            </Link>
          </article>
        </div>

        <Link className="ipl-ent" href="/enterprise">
          <span>
            <strong>Running Kryex for a team or a regulated company?</strong> Self-hosted or fully
            air-gapped, with Kryex Admin.
          </span>
          <span className="ipl-ent-go">
            Kryex Enterprise <I.ArrowRight className="ico" />
          </span>
        </Link>
      </div>
    </section>
  );
}
