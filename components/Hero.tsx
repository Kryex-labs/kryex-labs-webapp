"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import AgentWindow from "./AgentWindow";
import HeroBackground from "./HeroBackground";
import * as I from "./Icons";
import * as BI from "./BrandIcons";
import { useReducedMotion } from "./useReveal";
import type { Platform } from "@/lib/release";

const PLATFORMS: { id: Platform; label: string; icon: (p: { className?: string }) => React.ReactElement }[] = [
  { id: "windows", label: "Windows", icon: BI.WindowsColor },
  { id: "mac", label: "Mac (early build)", icon: BI.Apple },
];

if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger);
}

/* ═══════════════════════════════════════════════════════════════════════
   Hero — proof-of-concept for the White Desert / Kong-influenced motion
   direction, applied to ONE section before it spreads anywhere else.
   Content, copy, and layout are UNCHANGED from what shipped before —
   this is entirely about how it arrives and how it responds to scroll,
   per the design bible's own instruction not to redesign the product or
   messaging, only the feel.

   THE SCENE: the headline is the focal point. It rises from behind a
   mask (design-bible §16 — overflow:hidden + translateY, not a fade;
   reads as editorial, not a template default), one line at a time with
   a small stagger (§17 — perceived as one composition unfolding, not
   separate animations). The eyebrow is small and quick (§98 — small
   metadata moves fast); the stage window is the largest visual mass on
   the page, so it moves slowest and settles last (§97/98 — motion
   physics, big objects are slower/heavier). Scroll adds one restrained
   effect: the stage recedes very slightly (scale + opacity, scrubbed to
   scroll position) as the hero leaves the viewport — depth, not
   spectacle (§22).

   GSAP is scoped to this component only (gsap.context + ScrollTrigger),
   torn down on unmount — this is the first GSAP usage in the codebase;
   every other section still uses the established IntersectionObserver +
   CSS-transition `useReveal` pattern until this direction is proven and
   rolled out further. Respects prefers-reduced-motion by skipping the
   entrance/scroll animation entirely and leaving content at its natural,
   fully-visible state — motion is never required to see or understand
   the page (§74). ═══════════════════════════════════════════════════ */

/* Both "Download for Windows" and "Download for Mac (early build)" are always visible,
   in this fixed order, with their full real labels — a visitor never has
   to click anything to discover the other option exists, on any browser,
   before any JS has run. `detected` only ever adds .btn-primary to
   whichever one matches the visitor's own browser (checked client-side,
   after mount); the home page stays statically generated rather than
   paying a per-request server cost just to color one of two buttons that
   are already fully visible either way — unlike /download, where the
   whole page's content is genuinely platform-specific and already has to
   be resolved server-side (see lib/platform.ts there). */
export default function Hero() {
  const reduced = useReducedMotion();
  const [detected, setDetected] = useState<Platform | null>(null);
  useEffect(() => {
    const ua = navigator.userAgent;
    setDetected(/Macintosh|Mac OS X/.test(ua) && !/iPhone|iPad|iPod/.test(ua) ? "mac" : "windows");
  }, []);
  const rootRef = useRef<HTMLElement>(null);
  const eyebrowRef = useRef<HTMLSpanElement>(null);
  const line1Ref = useRef<HTMLSpanElement>(null);
  const line2Ref = useRef<HTMLSpanElement>(null);
  const subRef = useRef<HTMLParagraphElement>(null);
  const ctaRef = useRef<HTMLDivElement>(null);
  const noteRef = useRef<HTMLParagraphElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (reduced || !rootRef.current) return;

    const ctx = gsap.context(() => {
      gsap
        .timeline({ defaults: { ease: "power3.out" } })
        .set([eyebrowRef.current, subRef.current, ctaRef.current, noteRef.current], { opacity: 0, y: 14 })
        .set([line1Ref.current, line2Ref.current], { yPercent: 110 })
        .set(stageRef.current, { opacity: 0, y: 26, scale: 1.035 })
        .to(eyebrowRef.current, { opacity: 1, y: 0, duration: 0.5 }, 0.05)
        .to(line1Ref.current, { yPercent: 0, duration: 0.9, ease: "power4.out" }, 0.16)
        .to(line2Ref.current, { yPercent: 0, duration: 0.9, ease: "power4.out" }, 0.28)
        .to(subRef.current, { opacity: 1, y: 0, duration: 0.6 }, 0.58)
        .to(ctaRef.current, { opacity: 1, y: 0, duration: 0.5 }, 0.7)
        .to(noteRef.current, { opacity: 1, y: 0, duration: 0.5 }, 0.8)
        .to(stageRef.current, { opacity: 1, y: 0, scale: 1, duration: 1.15, ease: "power3.out" }, 0.5);

      /* The stage is the heaviest object in the scene — it recedes
         gently as the hero scrolls away, never snapping, tied directly
         to scroll position (scrub) rather than a fixed-duration tween. */
      gsap.to(stageRef.current, {
        scale: 0.965,
        opacity: 0.82,
        ease: "none",
        scrollTrigger: {
          trigger: rootRef.current,
          start: "top top",
          end: "bottom top",
          scrub: true,
        },
      });
    }, rootRef);

    return () => ctx.revert();
  }, [reduced]);

  return (
    <header className="hero" ref={rootRef}>
      <HeroBackground />
      <div className="wrap">
        <div className="hero-head">
          <span className="eyebrow" ref={eyebrowRef}>
            <I.Server className="ico" />
            Self-hosted <span className="sep">·</span> air-gapped <span className="sep">·</span> bring your own
            model
          </span>

          <h1>
            <span className="reveal-line-mask">
              <span className="reveal-line" ref={line1Ref}>
                The most capable coding agent.
              </span>
            </span>
            <span className="reveal-line-mask">
              <span className="reveal-line" ref={line2Ref}>
                Structurally <span className="accent">incapable</span> of going around you.
              </span>
            </span>
          </h1>

          <p className="hero-sub" ref={subRef}>
            Kryex Code plans, delegates, and remembers — and still can&apos;t go around you.
          </p>

          <div className="hero-ctas" ref={ctaRef}>
            {PLATFORMS.map(({ id, label, icon: Icon }) => (
              <Link
                key={id}
                className={`btn ${id === detected ? "btn-primary" : "btn-outline"}`}
                href={`/download#${id}`}
              >
                <Icon className="hero-platform-ico" />
                Download for {label}
              </Link>
            ))}
          </div>

          <p className="hero-note" ref={noteRef}>
            Deploys into your VPC or fully air-gapped. Your models, your logs, your walls.
          </p>
        </div>

        <div className="stage" ref={stageRef}>
          <div className="stage-plinth" />
          <div className="stage-window">
            <AgentWindow />
          </div>
          <p className="stage-caption">
            <I.Shield className="ico" />
            Pick a task to watch it plan, write, and run the fix. Every call is authorized
            against your live grant — anything beyond it is denied with a stated reason, never
            run silently.
          </p>
        </div>
      </div>
    </header>
  );
}
