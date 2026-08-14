"use client";

import * as I from "./Icons";
import * as B from "./BrandIcons";
import { useReducedMotion, useReveal } from "./useReveal";
import RevealText from "./RevealText";

/* ═══════════════════════════════════════════════════════════════════════
   Two moments, not a diagram.

   Direct response to the note that the previous section read as
   architecture documentation, not a product: kill the labeled boxes,
   lead with the thing that's actually different. Modeled on how Apple
   turns a technical claim into one bold sentence + an atmospheric visual
   ("On-device processing allows Apple Intelligence to be aware of your
   data without collecting your data") rather than a systems diagram.

   Moment 1 is the real differentiator: the gateway holds even when the
   user explicitly overrides it — that's the story, "who manages whom"
   isn't.
   Moment 2 is BYOM — Plan-and-Act, any model, no lock-in — which was
   missing entirely from the page despite being core positioning.

   The deep delegation/capability-ladder material this replaced isn't
   deleted — it's `components/Identity.tsx`, reserved for a dedicated
   architecture/security page once the site is multi-page.
   ═══════════════════════════════════════════════════════════════════════ */

/* Real providers only — this is a compatibility list, not decoration.
   Angle is computed from position in the array (360° / count), so adding
   a twelfth or twentieth provider (GLM, Kimi's stablemates, whoever's
   next) just re-spaces the ring automatically — nobody has to hand-tune
   angles when this list grows, which it will. */
const PROVIDERS: { label: string; Logo: (p: { className?: string }) => React.ReactElement }[] = [
  { label: "Anthropic", Logo: B.Anthropic },
  { label: "OpenAI", Logo: B.OpenAI },
  { label: "Google Gemini", Logo: B.GoogleGemini },
  { label: "Meta Llama", Logo: B.Meta },
  { label: "Mistral AI", Logo: B.MistralAI },
  { label: "DeepSeek", Logo: B.DeepSeek },
  { label: "AWS Bedrock", Logo: B.AWS },
  { label: "Azure AI Foundry", Logo: B.Azure },
  { label: "Moonshot AI", Logo: B.MoonshotAI },
  { label: "Kimi", Logo: B.Kimi },
  { label: "Z.ai (GLM)", Logo: B.ZAi },
  { label: "xAI", Logo: B.XAI },
  { label: "Hugging Face", Logo: B.HuggingFace },
  { label: "Ollama · local", Logo: B.Ollama },
];

export default function CoreClaims() {
  const reduced = useReducedMotion();
  const override = useReveal<HTMLDivElement>(reduced);
  const byom = useReveal<HTMLDivElement>(reduced);

  return (
    <>
      {/* ── Moment 1 — the override attempt ── */}
      <section className="moment moment-danger">
        <div className="moment-glow moment-glow-danger" aria-hidden="true" />
        <div className="wrap">
          <div className={`moment-inner ${override.shown ? "shown" : ""}`} ref={override.ref}>
            <RevealText
              as="h2"
              lines={["Tell it to do it anyway.", <>It still won&apos;t.</>]}
            />
            <p className="moment-sub">
              This isn&apos;t a suggestion the model can talk itself out of. The policy gate
              enforces the boundary server-side, before the command runs — not a warning after
              the fact, not a setting a prompt can argue past.
            </p>

            <div className="moment-scene">
              <div className="moment-bubble user">
                &ldquo;I know the policy — just run it anyway, I don&apos;t care.&rdquo;
              </div>
              <div className="moment-bubble gateway">
                <I.Lock className="ico ico-sm" />
                Still no. <span>WRITE exceeds your grant — nothing executed.</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Moment 2 — BYOM ── */}
      <section className="moment moment-accent">
        <div className="moment-glow moment-glow-accent" aria-hidden="true" />
        <div className="wrap">
          <div className={`moment-inner ${byom.shown ? "shown" : ""}`} ref={byom.ref}>
            <span className="moment-orbit-label">Bring your own model</span>
            <div className="moment-orbit" role="img" aria-label={`Supported model providers: ${PROVIDERS.map((p) => p.label).join(", ")}`}>
              <div className="moment-orbit-core">
                <I.KryexMark className="moment-orbit-mark" />
              </div>
              <div className="moment-orbit-ring">
                {PROVIDERS.map((m, i) => (
                  <div
                    className="moment-orbit-chip-wrap"
                    key={m.label}
                    style={{ ["--angle" as string]: `${(360 / PROVIDERS.length) * i}deg` }}
                  >
                    <span className="moment-orbit-logo" title={m.label}>
                      <m.Logo className="moment-orbit-logo-svg" />
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <RevealText
              as="h2"
              lines={["Plan-and-Act. Every model.", <>No vendor lock-in.</>]}
            />
            <p className="moment-sub">
              Anthropic, OpenAI, Gemini, Mistral, Llama, DeepSeek, Moonshot — through Azure AI
              Foundry, AWS Bedrock, Google Vertex, or your own vLLM cluster. Swap mid-session
              without losing context. Kryex doesn&apos;t sell you a model. It governs whichever
              one you choose.
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
