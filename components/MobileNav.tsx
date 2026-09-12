"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import Link from "next/link";
import gsap from "gsap";
import { useReducedMotion } from "./useReveal";

type NavLink = { href: string; label: string; soon?: boolean };

/* Mobile nav panel — drops from below the top bar, each link staggered
   in one after another via GSAP (same technique as RevealText/
   ComponentFlow elsewhere on the site, not a new animation system).
   Inert-safe by construction: no CSS rule hides `.mobile-nav-item` by
   default, only the GSAP tween (skipped entirely under reduced motion)
   ever sets opacity — so a reduced-motion visitor sees the full menu
   immediately, never a stuck-invisible one. */
export default function MobileNav({ open, onClose, links }: { open: boolean; onClose: () => void; links: NavLink[] }) {
  const panelRef = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();

  useLayoutEffect(() => {
    if (!open || !panelRef.current || reduced) return;
    const items = panelRef.current.querySelectorAll<HTMLElement>(".mobile-nav-item");
    const ctx = gsap.context(() => {
      gsap.set(items, { opacity: 0, y: 14 });
      gsap.to(items, { opacity: 1, y: 0, duration: 0.45, ease: "power3.out", stagger: 0.055 });
    }, panelRef);
    return () => ctx.revert();
  }, [open, reduced]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="mobile-nav-overlay" onClick={onClose}>
      <div className="mobile-nav-panel" ref={panelRef} onClick={(e) => e.stopPropagation()}>
        <nav className="mobile-nav-links">
          {links.map((l) =>
            l.soon ? (
              <span key={l.href} className="mobile-nav-item disabled">
                {l.label}
                <em className="nav-soon-tag">Soon</em>
              </span>
            ) : (
              <Link key={l.href} href={l.href} className="mobile-nav-item" onClick={onClose}>
                {l.label}
              </Link>
            ),
          )}
        </nav>
        <div className="mobile-nav-actions mobile-nav-item">
          <Link className="btn btn-primary" href="/demo" onClick={onClose}>Request a demo</Link>
        </div>
      </div>
    </div>
  );
}
