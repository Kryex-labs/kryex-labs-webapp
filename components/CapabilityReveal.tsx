"use client";

import { useEffect, useRef, useState } from "react";

/* ═══════════════════════════════════════════════════════════════════════
   The four claims that used to sit in one dense hero paragraph nobody
   reads — each gets its own scroll-driven, dimensional moment instead.
   Scrolling through this section moves real cards through real depth
   (CSS perspective + rotateX/translateZ), one claim fully in front at a
   time, the previous one receding rather than just fading.

   No GSAP/ScrollTrigger here on purpose — every other scroll-linked
   piece on this page (Enforcement.tsx) already proved a plain rAF-driven
   scroll listener works and, unlike ScrollTrigger's cached pixel
   positions, has no route-change staleness to fight. Progress is a
   continuous float derived straight from scroll position every frame,
   so motion tracks the scroll 1:1 rather than stepping between fixed
   states.

   Reduced motion AND narrow viewports (scroll-jacking is genuinely bad
   UX on a phone, independent of the motion preference) both fall back
   to the same plain, fully-visible, statically-stacked list — nothing
   here is ever motion-only content. ═══════════════════════════════════ */

/* How much scroll distance one card's transition consumes. The original
   100vh-per-beat (a full viewport height) meant a single unhurried scroll
   gesture — a short trackpad swipe or one mouse-wheel notch with no
   inertia — often didn't cover enough distance to finish a handoff,
   because this is a position-linked animation (progress is a direct
   function of scroll position, not velocity): a fast flick already
   travels hundreds of extra pixels from momentum alone, so it never had
   this problem, but a slow scroll only moves as far as the input
   actually pushed it. Shortening the distance required per beat is the
   direct fix — the hold/resistance zone and handoff timing are unrelated
   fractions of this same distance either way, so shrinking it doesn't
   remove the resistance, it just makes the whole sequence reachable in
   one normal scroll. */
const VH_PER_BEAT = 45;

const BEATS_ALL = [
  {
    h: "It plans first.",
    s: "A live checklist, sign-off before it touches anything — not commentary after the fact.",
  },
  {
    h: "It delegates.",
    s: "Subtasks run in isolated subagents, each with its own tracked budget — never pooled into yours.",
  },
  {
    h: "It remembers.",
    s: "Project rules, past corrections, approaches it's already ruled out — reloaded automatically, next session.",
  },
  {
    h: "It never holds the keys.",
    s: "The decision to reach a database, an MCP tool, or run a command lives only in Kryex Server — never in the agent's own process.",
  },
];

/* Individual edition: the four things your own engineering team does,
   on your machine (the home page's "Your own engineering team. On your
   desktop."). Same facts as the Enterprise beats, told as a team. */
const BEATS_INDIVIDUAL = [
  { h: "It plans the work.", s: "A live checklist you sign off before it touches anything — and you watch every step get done." },
  { h: "It splits the work.", s: "Big jobs go to subagents that work side by side, each with its own tracked budget." },
  { h: "It knows your project.", s: "Project rules, past corrections, approaches it's already ruled out — remembered, next session." },
  { h: "It checks with you.", s: "Anything risky waits for your yes. Five permission modes, from planning only to fully on its own." },
];

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const on = () => setReduced(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return reduced;
}

function useNarrowViewport(breakpoint = 720) {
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

export default function CapabilityReveal({ edition = "enterprise" }: { edition?: "individual" | "enterprise" }) {
  const BEATS = edition === "individual" ? BEATS_INDIVIDUAL : BEATS_ALL;
  const reducedMotion = useReducedMotion();
  const narrow = useNarrowViewport();
  // Individual: all four side by side, read at a glance; Enterprise keeps the one-at-a-time scroll story.
  const staticMode = reducedMotion || narrow || edition === "individual";

  const wrapRef = useRef<HTMLDivElement>(null);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (staticMode) return;
    let ticking = false;
    const update = () => {
      ticking = false;
      const el = wrapRef.current;
      if (!el) return;
      const total = el.offsetHeight - window.innerHeight;
      if (total <= 0) return;
      const scrolled = Math.min(Math.max(-el.getBoundingClientRect().top, 0), total);
      /* BEATS.length - 1, not BEATS.length: there are only
         BEATS.length - 1 handoffs (card 0→1, 1→2, 2→3). Multiplying by
         the full count left one extra unit of pinned scroll distance
         after the last card had already reached its focal point, during
         which it was being animated to recede — for a fifth card that
         doesn't exist. The section now runs out of scroll distance at
         the exact moment the last card is fully in focus, so scrolling
         past it releases the pin straight into the next real section
         instead of watching the last card disappear into nothing. */
      setProgress((scrolled / total) * (BEATS.length - 1));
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
  }, [staticMode]);

  if (staticMode) {
    return (
      <section className={`cr cr-static ${edition === "individual" ? "cr-four" : ""}`}>
        <div className="wrap cr-static-grid">
          {BEATS.map((b) => (
            <div className="cr-card" key={b.h}>
              <h3>{b.h}</h3>
              <p className="cr-chip">{b.s}</p>
            </div>
          ))}
        </div>
      </section>
    );
  }

  return (
    <section className="cr" ref={wrapRef} style={{ height: `${100 + (BEATS.length - 1) * VH_PER_BEAT}vh` }}>
      <div className="cr-sticky">
        <div className="cr-stage">
          {BEATS.map((b, i) => {
            const s = cardState(i - progress);
            return (
              <div
                className="cr-card"
                key={b.h}
                style={{
                  opacity: s.opacity,
                  filter: s.blur > 0.05 ? `blur(${s.blur.toFixed(1)}px)` : undefined,
                  transform: `translate3d(0, ${s.ty.toFixed(1)}px, ${s.tz.toFixed(1)}px) rotateX(${s.rx.toFixed(1)}deg) scale(${s.scale.toFixed(3)})`,
                  pointerEvents: s.front ? "auto" : "none",
                }}
              >
                <h3>{b.h}</h3>
                <p className="cr-chip">{b.s}</p>
              </div>
            );
          })}
        </div>
        <div className="cr-progress" aria-hidden="true">
          {BEATS.map((b, i) => (
            <span key={b.h} className={Math.round(progress) === i ? "active" : ""} />
          ))}
        </div>
      </div>
    </section>
  );
}

/* ═══════════════════════════════════════════════════════════════════════
   The depth model. This replaced a plain crossfade — a linear interpolation
   from "focal" to "background" is, by the intermediate value theorem,
   GUARANTEED to pass through a point where the outgoing and incoming card
   are equally opaque and equally sharp, no matter how much blur is piled
   on top of it. That mid-value crossing was the actual bug behind the
   double-exposure screenshot, not a tuning problem.

   The fix is to stop the two cards' transitions from happening at the
   same time. Each card holds at exactly full focus for a wide plateau
   (see HOLD below), then the outgoing one commits to leaving and drops
   to a low, blurred, near-invisible "waiting" state before the incoming
   one starts rising — never both climbing toward dominance at once. At
   every point along the scroll, at most one card is ever above that
   resting baseline. ═══ */

type CardVisual = { opacity: number; scale: number; blur: number; tz: number; ty: number; rx: number };

const FOCAL: CardVisual = { opacity: 1, scale: 1, blur: 0, tz: 0, ty: 0, rx: 0 };
/* A flat plateau right at focal — the actual mechanism behind "scrolling
   should resist moving off the full-visibility card." There's no way to
   add real resistance to the browser's own scroll physics without
   hijacking the wheel/touch input (risky, and not what a scroll-jacked
   section should also fight the user over) — but a stretch of scroll
   distance where NOTHING visibly changes reads as resistance just as
   effectively.

   This has two failure modes on opposite ends, both tried and both
   wrong: at HOLD 0.07, the lock only covered 14% of a beat — never long
   enough to register as resistance. At HOLD 0.35 with a correspondingly
   squeezed transition window, the lock was real but the actual animated
   handoff got compressed into just ~12% of a beat's distance — at
   normal scroll speeds that's covered in a single input event, so the
   card would jump straight from hidden to focal with nothing readable
   as motion in between. A lock and a smooth transition both need real
   width; they don't have to compete for it as long as the resting
   "fully invisible" zone gives up some of its own share instead. At
   HOLD 0.15 with a 35%-wide transition per side (the same width that
   read as smooth before any of this), the numbers add up to: 30% of a
   beat spent locked at exactly opacity 1, 35% actually easing out (or
   in) through a real gradient of intermediate values, and the remaining
   35% resting fully hidden — every phase gets enough room to be felt. */
const HOLD = 0.15;
const EXIT_END = 0.5;
const ENTER_START = 0.5;

const smoothstep = (t: number) => t * t * (3 - 2 * t);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerpVisual = (a: CardVisual, b: CardVisual, t: number): CardVisual => ({
  opacity: lerp(a.opacity, b.opacity, t),
  scale: lerp(a.scale, b.scale, t),
  blur: lerp(a.blur, b.blur, t),
  tz: lerp(a.tz, b.tz, t),
  ty: lerp(a.ty, b.ty, t),
  rx: lerp(a.rx, b.rx, t),
});

/* The resting look for anything not currently transitioning — nearly
   invisible, not fully. An earlier version kept a "waiting stack"
   permanently visible at ~25-30% opacity behind the focal card, meant to
   hint at more content coming — in practice that read as a constant haze
   sitting behind the text even during the settled, nothing-happening
   dwell period. Going all the way to 0% swung too far the other way — a
   brief truly-blank screen during the handoff trough reads as something
   having broken, not as a clean beat. 6% is the balance: nowhere near
   legible as a competing shape, but the screen never goes fully dark
   between cards. Depth and blur otherwise only ever grow while a card is
   actively arriving or leaving, never sitting at a fixed background
   presence. */
function hiddenState(ty = -10): CardVisual {
  return { opacity: 0.06, scale: 0.62, blur: 10, tz: -460, ty, rx: 6 };
}

function cardState(d: number): CardVisual & { front: boolean } {
  // The hold plateau — a card counts as fully focal for a small window
  // around d === 0, not only at the exact point.
  if (Math.abs(d) < HOLD) return { ...FOCAL, front: true };

  if (d > 0) {
    // Approaching — hasn't arrived yet. Fully invisible until the last
    // 42% of its approach, then rises from nothing to focal by the time
    // it reaches the hold plateau's edge (continuous with the branch
    // above — no snapping).
    if (d >= 1) return { ...hiddenState(), front: false };
    const arrival = 1 - d; // 0 far, 1 at the edge of the hold plateau
    if (arrival < ENTER_START) return { ...hiddenState(), front: false };
    const u = smoothstep((arrival - ENTER_START) / (1 - HOLD - ENTER_START));
    return { ...lerpVisual(hiddenState(), FOCAL, u), front: u > 0.96 };
  }

  // Receding — just left the hold plateau. Commits to leaving over the
  // next 42% of its exit, dropping to fully invisible (moving DOWN
  // rather than up, so its exit direction is visually distinct from an
  // approaching card's rise) — not lingering at a visible-but-dim rest
  // state afterward.
  const exit = Math.min(-d, 1); // HOLD just left the plateau, 1 fully gone
  if (exit >= EXIT_END) return { ...hiddenState(14), front: false };
  const u = smoothstep((exit - HOLD) / (EXIT_END - HOLD));
  return { ...lerpVisual(FOCAL, hiddenState(14), u), front: false };
}
