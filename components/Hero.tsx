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
import { useDismiss } from "./useDismiss";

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

export default function Hero() {
  const reduced = useReducedMotion();
  /* Always renders "Windows" on first paint (server and client must
     agree, or React throws a hydration mismatch) and swaps to "Mac" right
     after mount if the visitor's own browser says so — the same
     per-visitor default the /download page itself picks, just arrived at
     client-side here since the hero isn't a server component. Either way
     the link always goes to /download, which offers both as one-click
     chips regardless of which one is pre-selected. */
  const [heroPlatform, setHeroPlatform] = useState<"windows" | "mac">("windows");
  useEffect(() => {
    const ua = navigator.userAgent;
    if (/Macintosh|Mac OS X/.test(ua) && !/iPhone|iPad|iPod/.test(ua)) setHeroPlatform("mac");
  }, []);
  /* The hero's sole CTA now that Request a demo (always on screen in the
     sticky nav) and Read the architecture (still reachable from the
     footer's Architecture link) are gone — download is the real
     self-serve path for a dev tool, so it gets the primary spot instead
     of living third in a row. It's a split button, not a plain link: the
     main half still goes straight to the OS-detected platform in one
     click, and the chevron opens a tiny menu for the other one (same
     pattern Linear/Raycast/Zoom use for exactly this problem) —
     nobody on the "wrong" OS has to notice a mismatched label and go
     hunting on /download for the real option. */
  const [platformMenuOpen, setPlatformMenuOpen] = useState(false);
  const platformMenuRef = useDismiss(platformMenuOpen, () => setPlatformMenuOpen(false));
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
            <div className="hero-dl-split hero-dl-split-primary" ref={platformMenuRef}>
              <Link className="hero-dl-main" href={`/download?platform=${heroPlatform}`}>
                {heroPlatform === "mac" ? (
                  <BI.Apple className="hero-platform-ico" />
                ) : (
                  <BI.WindowsColor className="hero-platform-ico" />
                )}
                Download for {heroPlatform === "mac" ? "Mac" : "Windows"}
              </Link>
              <button
                type="button"
                className="hero-dl-caret"
                aria-haspopup="menu"
                aria-expanded={platformMenuOpen}
                aria-label="Choose a different platform"
                onClick={() => setPlatformMenuOpen((v) => !v)}
              >
                <I.ChevronDown className="ico" />
              </button>
              {platformMenuOpen && (
                <div className="hero-dl-menu" role="menu">
                  {(["windows", "mac"] as const).map((p) => (
                    <Link
                      key={p}
                      role="menuitem"
                      href={`/download?platform=${p}`}
                      className="hero-dl-menu-item"
                      onClick={() => setPlatformMenuOpen(false)}
                    >
                      {p === "mac" ? <BI.Apple className="hero-platform-ico" /> : <BI.WindowsColor className="hero-platform-ico" />}
                      {p === "mac" ? "Mac" : "Windows"}
                      {p === heroPlatform && <span className="hero-dl-menu-tag">Detected</span>}
                    </Link>
                  ))}
                  <Link
                    role="menuitem"
                    href="/download"
                    className="hero-dl-menu-item hero-dl-menu-all"
                    onClick={() => setPlatformMenuOpen(false)}
                  >
                    All downloads &amp; checksums
                    <I.ArrowRight className="ico" />
                  </Link>
                </div>
              )}
            </div>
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
