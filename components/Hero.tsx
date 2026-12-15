"use client";

import { useLayoutEffect, useRef } from "react";
import Link from "next/link";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import KryexCodeLive from "./KryexCodeLive";
import HeroBackground from "./HeroBackground";
import * as I from "./Icons";
import * as BI from "./BrandIcons";
import { useReducedMotion } from "./useReveal";
import type { Platform } from "@/lib/release";
import { WEB_APP_URL, TRY_LABEL } from "@/lib/web-app";

const PLATFORMS: { id: Platform; label: string; tag?: string; icon: (p: { className?: string }) => React.ReactElement }[] = [
  { id: "windows", label: "Windows", icon: BI.WindowsColor },
  { id: "mac", label: "Mac", icon: BI.Apple },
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

/* Both "Download for Windows" and "Download for Mac" (with its Early
   build tag) are always visible, in this fixed order, with their full
   real labels — a visitor never has to click anything to discover the
   other option exists, on any browser, before any JS has run. Both share
   the same quiet .btn-outline treatment on purpose: neither platform is
   singled out, and the pair reads as one matched set. */
export default function Hero() {
  const reduced = useReducedMotion();
  const rootRef = useRef<HTMLElement>(null);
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
        .set([subRef.current, ctaRef.current, noteRef.current], { opacity: 0, y: 14 })
        .set([line1Ref.current, line2Ref.current], { yPercent: 110 })
        .set(stageRef.current, { opacity: 0, y: 26, scale: 1.035 })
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
          <h1>
            <span className="reveal-line-mask">
              <span className="reveal-line" ref={line1Ref}>
                Give Kryex Code the whole job.
              </span>
            </span>
            <span className="reveal-line-mask">
              <span className="reveal-line hero-line-muted" ref={line2Ref}>
                Kryex Code builds it.
              </span>
            </span>
          </h1>

          <p className="hero-sub" ref={subRef}>
            It plans the work, writes and tests the code, and hands you the finished thing — on
            whichever model you choose.
          </p>

          <div className="hero-ctas" ref={ctaRef}>
            {/* Kryex Code is the desktop app: the downloads come first. The browser is Chat, for a first look or a
                computer you can't install on. */}
            {PLATFORMS.map(({ id, label, tag, icon: Icon }, i) => (
              <Link
                key={id}
                className={`btn ${i ? "btn-outline" : "btn-primary"} hero-dl`}
                href={`/download#${id}`}
              >
                <Icon className="hero-platform-ico" />
                Download for {label}
                {tag && <span className="hero-platform-tag">{tag}</span>}
              </Link>
            ))}
            <a className="btn btn-outline hero-try" href={WEB_APP_URL}>
              {TRY_LABEL}
              <I.ArrowRight className="ico" />
            </a>
            <a className="btn btn-primary hero-try-phone" href={WEB_APP_URL}>
              {TRY_LABEL}
              <I.ArrowRight className="ico" />
            </a>
          </div>

          <p className="hero-note" ref={noteRef}>
            <span className="hero-free">Free for Windows and Mac.</span>
            Bring your own model and start working — Kryex never marks up your
            provider&apos;s bill.
          </p>
        </div>

        <div className="stage" ref={stageRef}>
          <KryexCodeLive />
          <p className="stage-caption">
            <I.Shield className="ico" />
            A real session: Kryex Code sketches a landing page, builds it and serves
            it, then turns a CSV of invoices into a live revenue dashboard. Open the earlier sessions too.
          </p>
        </div>
      </div>
    </header>
  );
}
