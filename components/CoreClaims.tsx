"use client";

import { useEffect, useRef, useState } from "react";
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

/* ═══════════════════════════════════════════════════════════════════════
   BYOM entrance — the Kryex mark starts large, as the one dominant
   object, and every provider chip starts converged near/behind it
   (mostly occluded — the core sits at z-index 2, above the ring, so a
   chip at a near-zero radius is genuinely hidden inside it rather than
   just visually close). As the section scrolls into view the core
   contracts to its real size while each chip travels outward along the
   SAME radial path the ring already uses, arriving at exactly the
   existing 176px radius — "emerging from the K" rather than fading in
   at a fixed spot.

   This reuses the same non-pinned, plain "how far has this element
   scrolled into view" technique as the two other scroll-linked reveals
   already on the page (Capabilities.tsx, CapabilityReveal.tsx) — same
   tuned start/end thresholds too, since the same lesson applied here:
   trigger too early and the whole thing is over before a visitor's eye
   actually reaches the section.

   The clockwise ring spin (`moment-spin`/`moment-counterspin`) is
   untouched — it keeps running throughout, entrance included; a chip
   sitting at a tiny radius during the early entrance simply has nothing
   visible to spin yet, which costs nothing and needs no special-casing. */
const CORE_START_SCALE = 2.4;
const CHIP_START_RADIUS = 18;
const CHIP_FINAL_RADIUS = 176;
const CHIP_STAGGER = 0.035;
const ORBIT_START_VH = 1.0;
const ORBIT_END_VH = 0.15;

const smoothstep = (t: number) => t * t * (3 - 2 * t);
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function useNarrowViewport(breakpoint = 640) {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(`(max-width: ${breakpoint}px)`);
    setNarrow(mq.matches);
    const on = () => setNarrow(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [breakpoint]);
  return narrow;
}

export default function CoreClaims() {
  const reduced = useReducedMotion();
  const override = useReveal<HTMLDivElement>(reduced);
  const byom = useReveal<HTMLDivElement>(reduced);

  const narrow = useNarrowViewport();
  const skipOrbitEntrance = reduced || narrow;
  const orbitRef = useRef<HTMLDivElement>(null);
  const [orbitProgress, setOrbitProgress] = useState(0);

  useEffect(() => {
    if (skipOrbitEntrance) return;
    let ticking = false;
    const update = () => {
      ticking = false;
      const el = orbitRef.current;
      if (!el) return;
      const vh = window.innerHeight;
      const start = vh * ORBIT_START_VH;
      const end = vh * ORBIT_END_VH;
      setOrbitProgress(clamp01((start - el.getBoundingClientRect().top) / (start - end)));
    };
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [skipOrbitEntrance]);

  const coreScale = skipOrbitEntrance ? 1 : lerp(CORE_START_SCALE, 1, smoothstep(orbitProgress));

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
            <div
              className="moment-orbit"
              ref={orbitRef}
              role="img"
              aria-label={`Supported model providers: ${PROVIDERS.map((p) => p.label).join(", ")}`}
            >
              <div
                className="moment-orbit-core"
                style={skipOrbitEntrance ? undefined : { ["--core-scale" as string]: coreScale.toFixed(3) }}
              >
                <I.KryexMark className="moment-orbit-mark" />
              </div>
              <div className="moment-orbit-ring">
                {PROVIDERS.map((m, i) => {
                  const angle = `${(360 / PROVIDERS.length) * i}deg`;
                  if (skipOrbitEntrance) {
                    return (
                      <div className="moment-orbit-chip-wrap" key={m.label} style={{ ["--angle" as string]: angle }}>
                        <span className="moment-orbit-logo" title={m.label}>
                          <m.Logo className="moment-orbit-logo-svg" />
                        </span>
                      </div>
                    );
                  }
                  const denom = 1 - (PROVIDERS.length - 1) * CHIP_STAGGER;
                  const local = smoothstep(clamp01((orbitProgress - i * CHIP_STAGGER) / denom));
                  const radius = lerp(CHIP_START_RADIUS, CHIP_FINAL_RADIUS, local);
                  const revealScale = lerp(0.5, 1, local);
                  const revealZ = lerp(-70, 0, local);
                  const opacity = lerp(0.12, 1, local);
                  const blur = lerp(4, 0, local);
                  return (
                    <div
                      className="moment-orbit-chip-wrap"
                      key={m.label}
                      style={{
                        ["--angle" as string]: angle,
                        ["--radius" as string]: `${radius.toFixed(1)}px`,
                        ["--reveal-scale" as string]: revealScale.toFixed(3),
                        ["--reveal-z" as string]: `${revealZ.toFixed(1)}px`,
                        opacity,
                        filter: blur > 0.05 ? `blur(${blur.toFixed(1)}px)` : undefined,
                      }}
                    >
                      <span className="moment-orbit-logo" title={m.label}>
                        <m.Logo className="moment-orbit-logo-svg" />
                      </span>
                    </div>
                  );
                })}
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
