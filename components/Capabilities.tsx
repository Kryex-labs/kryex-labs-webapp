"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import * as I from "./Icons";
import { useReducedMotion, useReveal } from "./useReveal";
import RevealText from "./RevealText";

/* ═══════════════════════════════════════════════════════════════════════
   What Kryex Code actually does — the section the page was missing
   entirely before the coding-agent reposition. Every line below is
   sourced from the real engineering docs (subagent budget isolation,
   background-task persistence, Plan Mode, the skills system, the four
   independent memory mechanisms, and gateway-level cost governance) —
   not a generic capability list. Same discipline as the rest of the
   site: state the real mechanism, not a superlative.

   The grid itself is a scroll-linked FLIP reveal: measure where each
   card naturally sits in the finished 3x2 grid, then render it offset
   from that position — converged behind card 0, smaller, dimmer,
   blurred, like a stack of six surfaces with only the top one drawn —
   and interpolate that offset back to zero as the grid scrolls into
   view. Position and clarity (opacity/blur/scale) are driven by the
   SAME progress value per card, so a card is never "there" before it's
   "visible" or vice versa — the two can't drift apart into a teleport or
   a sharp-but-displaced ghost. Six cards are staggered off that one
   shared scroll progress rather than each owning a separate one, so
   they peel off the stack one after another instead of all moving at
   once — six things unfolding from one system, not six things fading in
   independently.

   No pinning: this isn't a pinned/repeated moment like the hero's
   CapabilityReveal, it's a plain measurement of how far the grid itself
   has scrolled into the viewport, so it costs no extra page height and
   naturally reverses on scroll-up. Disabled under reduced motion and on
   narrow viewports (a stack-to-grid choreography adds nothing when the
   grid is already one column, and touch-scroll is more sensitive to
   scroll-linked reflow) — both fall back to the plain, fully-settled
   grid with no motion at all. ═══════════════════════════════════════ */

const CAPABILITIES = [
  {
    icon: I.Layers,
    k: "Subagents",
    v: "Delegates a subtask to an isolated subagent with its own context — its token budget is tracked separately from the parent conversation, not pooled into it.",
  },
  {
    icon: I.Clock,
    k: "Background tasks",
    v: "Hands off a long-running command and keeps working. When it finishes — even in a closed conversation — the agent wakes itself, reads the result, and reports back in the same thread.",
  },
  {
    icon: I.List,
    k: "Plan Mode",
    v: "Drafts a plan and a live checklist before touching anything, and pauses for one-time sign-off before it starts executing — not a running commentary after the fact.",
  },
  {
    icon: I.Folder,
    k: "Skills",
    v: "Learns a reusable procedure once, scoped to a repo or global, and finds it again later by meaning, not by an exact keyword match.",
  },
  {
    icon: I.Brain,
    k: "Memory",
    v: "Standing project rules, corrections it's been given before, and failed approaches it's already ruled out all persist and reload automatically in the next session — on that repo, not just that chat.",
  },
  {
    icon: I.BarChart,
    k: "Cost governance",
    v: "Every model call is checked against a live, per-user, per-model quota before it runs — not a monthly bill you find out about afterward.",
  },
] as const;

/* A single uniform stagger across all six cards means where a visitor
   happens to stop scrolling is arbitrary relative to any one card's own
   progress — landing at, say, 60% could leave the top row's own last
   card still visibly half-resolved even though the row reads as "done."
   Splitting into the two rows the grid actually has fixes this
   structurally instead of just retuning a number again: row 1 (cards
   0-2) gets the FIRST half of the shared progress and is guaranteed
   fully settled by the midpoint no matter how the visitor got there;
   row 2 (cards 3-5) only starts once row 1 has already finished, using
   the second half. Scrolling further to read the second row is also
   exactly what continues its reveal — the two are the same motion. */
const ROW_STAGGER = 0.06;
const ROW_SIZE = 3;

const smoothstep = (t: number) => t * t * (3 - 2 * t);
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));

/* progress: 0-1 across the whole grid reveal. i: card index 0-5. */
function localProgressFor(progress: number, i: number): number {
  if (i === 0) return 1;
  const row = Math.floor(i / ROW_SIZE); // 0 or 1
  const posInRow = i % ROW_SIZE; // 0, 1, 2
  const windowStart = row * 0.5;
  const windowWidth = 0.5;
  const denom = windowWidth - (ROW_SIZE - 1) * ROW_STAGGER;
  const rowProgress = clamp01((progress - windowStart) / windowWidth);
  return smoothstep(clamp01((rowProgress - posInRow * ROW_STAGGER) / denom));
}
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/* The "stacked" look for a card `depth` layers behind the front one.
   Depth 0 (the front card itself) is already indistinguishable from its
   settled state — it's the surface the rest of the stack sits behind,
   not something that itself needs to travel or resolve. */
function stackParams(depth: number) {
  if (depth === 0) return { scale: 1, blur: 0, opacity: 1, z: 0, rx: 0, jitterY: 0 };
  return {
    scale: 0.86 - (depth - 1) * 0.025,
    blur: 2.2 + (depth - 1) * 1.3,
    opacity: 0.5 - (depth - 1) * 0.06,
    z: -(35 + (depth - 1) * 30),
    rx: 5,
    jitterY: depth * 5,
  };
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

/* Default heading is the enterprise framing (/kryex-code, /enterprise);
   the Individual home passes its own. */
export default function Capabilities({
  eyebrow = "What Kryex Code actually does",
  title = "A real coding agent underneath the enforcement.",
  sub = "Not a policy layer with a chat window attached to it. Kryex Code plans, delegates, remembers, and runs work on its own — the same execution boundary just applies to every one of these, the same way it applies to a single tool call.",
}: { eyebrow?: string; title?: string; sub?: string }) {
  const reducedMotion = useReducedMotion();
  const narrow = useNarrowViewport();
  const skip = reducedMotion || narrow;

  const reveal = useReveal<HTMLDivElement>(reducedMotion);
  const gridRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);

  const [offsets, setOffsets] = useState<{ dx: number; dy: number }[]>(CAPABILITIES.map(() => ({ dx: 0, dy: 0 })));
  const [progress, setProgress] = useState(0);
  const [hovered, setHovered] = useState<number | null>(null);

  /* Measure each card's natural position relative to card 0 (the FLIP
     "first" step) before the browser ever paints — otherwise there'd be
     one frame of the finished grid before it snaps into its stacked
     start. Re-measured on resize since the grid's own breakpoints change
     where each card naturally lands. */
  useLayoutEffect(() => {
    if (skip) return;
    const measure = () => {
      const anchor = cardRefs.current[0];
      if (!anchor) return;
      const anchorRect = anchor.getBoundingClientRect();
      setOffsets(
        cardRefs.current.map((el) => {
          if (!el) return { dx: 0, dy: 0 };
          const r = el.getBoundingClientRect();
          return { dx: anchorRect.left - r.left, dy: anchorRect.top - r.top };
        }),
      );
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [skip]);

  /* How far the grid itself has scrolled into view — not pinned, just a
     plain read of its own position, so this costs no extra scroll
     distance and reverses cleanly when scrolling back up.

     start=1.0vh / end=0.15vh (originally 0.92/0.55): the reveal was
     starting once the grid's top had already crept 92% of the way up
     the viewport — meaning most of the choreography played out while
     the grid was still barely a sliver at the very bottom edge, well
     before it was actually something to look at, and it fully settled
     by the time the grid was only halfway up the screen. Combined with
     the heading text sitting above the grid (scrolled past first), a
     normal scroll speed covered that whole ~0.37vh window before a
     visitor's eye had even reached the section. Starting at the true
     bottom edge (top === viewport height, the instant the grid begins
     entering at all) and not finishing until the grid has nearly
     reached the top of the screen very nearly doubles the scroll
     distance the reveal has to play out over, so a visitor scrolling
     normally is still mid-transformation while the section is actually
     in front of them, not already looking at the finished grid. */
  useEffect(() => {
    if (skip) return;
    let ticking = false;
    const update = () => {
      ticking = false;
      const el = gridRef.current;
      if (!el) return;
      const vh = window.innerHeight;
      const start = vh * 1.0;
      const end = vh * 0.15;
      setProgress(clamp01((start - el.getBoundingClientRect().top) / (start - end)));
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
  }, [skip]);

  return (
    <section className="cap" id="capabilities">
      <div className="wrap">
        <div className={`cap-inner ${reveal.shown ? "shown" : ""}`} ref={reveal.ref}>
          <span className="cap-eyebrow">{eyebrow}</span>
          <RevealText as="h2" lines={[title]} />
          <p className="cap-sub">{sub}</p>

          <div className="cap-grid" ref={gridRef}>
            {CAPABILITIES.map((c, i) => {
              const local = localProgressFor(progress, i);
              const stack = stackParams(i);
              const off = offsets[i] ?? { dx: 0, dy: 0 };
              const settled = local >= 0.999;
              const canHover = !skip && (i === 0 || settled);
              const hoverZ = canHover && hovered === i ? 9 : 0;
              const hoverScale = canHover && hovered === i ? 1.014 : 1;

              const style = skip
                ? undefined
                : {
                    transform: `translate3d(${(off.dx * (1 - local)).toFixed(1)}px, ${(off.dy * (1 - local) + stack.jitterY * (1 - local)).toFixed(1)}px, ${(lerp(stack.z, 0, local) + hoverZ).toFixed(1)}px) scale(${(lerp(stack.scale, 1, local) * hoverScale).toFixed(3)}) rotateX(${lerp(stack.rx, 0, local).toFixed(1)}deg)`,
                    opacity: lerp(stack.opacity, 1, local),
                    filter: local < 0.999 || stack.blur > 0.05 ? `blur(${lerp(stack.blur, 0, local).toFixed(1)}px)` : undefined,
                    transition: settled ? "transform 200ms var(--ease-out)" : "none",
                    zIndex: CAPABILITIES.length - i,
                  };

              return (
                <div
                  className="cap-cell"
                  key={c.k}
                  ref={(el) => {
                    cardRefs.current[i] = el;
                  }}
                  style={style}
                  onMouseEnter={() => canHover && setHovered(i)}
                  onMouseLeave={() => setHovered((h) => (h === i ? null : h))}
                >
                  <c.icon className="ico" />
                  <span className="cap-k">{c.k}</span>
                  <span className="cap-v">{c.v}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
