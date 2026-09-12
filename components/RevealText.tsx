"use client";

import { useLayoutEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useReducedMotion } from "./useReveal";

if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger);
}

/* ═══════════════════════════════════════════════════════════════════════
   RevealText — the ONE mask-reveal primitive, used for every section
   headline on the site instead of a bespoke GSAP setup per component
   (design bible §78: reusable motion primitives, not a different
   implementation every time). Hero.tsx keeps its own bespoke on-mount
   timeline (it orchestrates eyebrow/headline/sub/CTA/stage together,
   a genuinely different case — the first thing a visitor sees, not a
   scroll-triggered reveal) but shares this same mask scaffold
   (`.reveal-line-mask` / `.reveal-line` in site.css).

   Every OTHER section headline on the site uses this component
   directly: one real sentence per section, mask-revealed as it scrolls
   into view, once. Deliberately reserved for headlines only (bible's
   Level 2 reveal) — body copy and card titles stay on the existing
   `useReveal` fade+rise pattern (Level 1), so the mask-reveal stays a
   distinct, meaningful signal instead of every piece of text on the
   page doing the same trick.

   Reduced motion: the GSAP setup never runs; the heading renders at its
   natural, fully-visible state (the mask scaffold has no hidden state
   in CSS, only what GSAP applies at runtime). ═══════════════════════ */

type Props = {
  lines: React.ReactNode[];
  as?: "h1" | "h2" | "h3";
  className?: string;
};

export default function RevealText({ lines, as = "h2", className }: Props) {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLHeadingElement>(null);
  const Tag = as;

  useLayoutEffect(() => {
    if (reduced || !ref.current) return;
    const inner = ref.current.querySelectorAll<HTMLElement>(".reveal-line");
    if (!inner.length) return;

    const ctx = gsap.context(() => {
      gsap.set(inner, { yPercent: 110 });

      /* A heading that's already on screen the moment it mounts (true on
         a fresh load, and now also true after a client-side route change
         that lands the visitor straight on a page whose hero is already
         above the fold) needs to just play — waiting on ScrollTrigger to
         notice "we're already past the start line" depends on it having
         re-measured the CURRENT page's layout, and across a route change
         that recalculation is one more thing that can race with mount
         instead of a plain, unconditional check done here against the
         DOM that's actually on screen right now. Anything genuinely
         below the fold still gets the real scroll-triggered version. */
      const alreadyInView = ref.current!.getBoundingClientRect().top < window.innerHeight * 0.82;
      const tweenVars: gsap.TweenVars = { yPercent: 0, duration: 0.85, ease: "power4.out", stagger: 0.09 };
      if (alreadyInView) {
        gsap.to(inner, tweenVars);
      } else {
        gsap.to(inner, { ...tweenVars, scrollTrigger: { trigger: ref.current, start: "top 82%" } });
      }
    }, ref);

    return () => ctx.revert();
  }, [reduced]);

  return (
    <Tag className={className} ref={ref}>
      {lines.map((line, i) => (
        <span className="reveal-line-mask" key={i}>
          <span className="reveal-line">{line}</span>
        </span>
      ))}
    </Tag>
  );
}
