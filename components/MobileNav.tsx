"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import gsap from "gsap";
import { useReducedMotion } from "./useReveal";
import * as I from "./Icons";
import EditionSwitch from "./EditionSwitch";
import type { NavMegaMenu as NavMegaMenuT } from "@/lib/nav-data";
import type { Edition } from "@/lib/edition";
import { WEB_APP_URL, TRY_LABEL } from "@/lib/web-app";

type NavLink = { href: string; label: string; soon?: boolean };

/* Mobile nav panel — drops from below the top bar, each link staggered
   in one after another via GSAP (same technique as RevealText/
   ComponentFlow elsewhere on the site, not a new animation system).
   Inert-safe by construction: no CSS rule hides `.mobile-nav-item` by
   default, only the GSAP tween (skipped entirely under reduced motion)
   ever sets opacity — so a reduced-motion visitor sees the full menu
   immediately, never a stuck-invisible one.

   `menus` (keyed by link label) turns the matching row into an accordion:
   the label itself still navigates straight to `href`, a separate chevron
   button expands the real sub-content in place — same underlying content
   as the desktop mega-menu (lib/nav-data.ts), just stacked for touch
   instead of laid out in hover columns. */
export default function MobileNav({
  open,
  onClose,
  links,
  menus,
  edition,
}: {
  open: boolean;
  onClose: () => void;
  links: NavLink[];
  menus?: Record<string, NavMegaMenuT>;
  edition: Edition;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const [expanded, setExpanded] = useState<string | null>(null);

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

  /* A freshly reopened panel should never remember a previous session's
     expanded section. */
  useEffect(() => {
    if (open) setExpanded(null);
  }, [open]);

  if (!open) return null;

  return (
    <div className="mobile-nav-overlay" onClick={onClose}>
      <div className="mobile-nav-panel" ref={panelRef} onClick={(e) => e.stopPropagation()}>
        <div className="mobile-nav-item mobile-nav-edition" onClick={onClose}>
          <EditionSwitch edition={edition} />
        </div>
        <nav className="mobile-nav-links">
          {links.map((l) => {
            const menu = menus?.[l.label];
            if (l.soon) {
              return (
                <span key={l.href} className="mobile-nav-item disabled">
                  {l.label}
                  <em className="nav-soon-tag">Soon</em>
                </span>
              );
            }
            if (!menu) {
              return (
                <Link key={l.href} href={l.href} className="mobile-nav-item" onClick={onClose}>
                  {l.label}
                </Link>
              );
            }
            const isOpen = expanded === l.label;
            return (
              <div key={l.href} className="mobile-nav-group mobile-nav-item">
                <div className="mobile-nav-row">
                  <Link href={l.href} className="mobile-nav-row-label" onClick={onClose}>
                    {l.label}
                  </Link>
                  <button
                    type="button"
                    className="mobile-nav-row-toggle"
                    aria-expanded={isOpen}
                    aria-label={isOpen ? `Collapse ${l.label}` : `Expand ${l.label}`}
                    onClick={() => setExpanded(isOpen ? null : l.label)}
                  >
                    <I.ChevronDown className={`ico ico-sm ${isOpen ? "flipped" : ""}`} />
                  </button>
                </div>
                {isOpen && (
                  <div className="mobile-nav-sub">
                    {[{ heading: menu.featuredHeading, items: menu.featured }, ...menu.columns.flatMap((col) => col.groups)].map((g) => (
                      <div className="mobile-nav-sub-col" key={g.heading}>
                        <span className="mobile-nav-sub-heading">{g.heading}</span>
                        {g.items.map((it) => (
                          <Link key={it.href} href={it.href} className="mobile-nav-sub-link" onClick={onClose}>
                            {it.label}
                          </Link>
                        ))}
                      </div>
                    ))}
                    <div className="mobile-nav-sub-footer">
                      {menu.footer.map((it) => (
                        <Link key={it.href} href={it.href} className="mobile-nav-sub-link foot" onClick={onClose}>
                          {it.label}
                          <I.ArrowRight className="ico ico-xs" />
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </nav>
        <div className="mobile-nav-actions mobile-nav-item">
          {edition === "enterprise" ? (
            <Link className="btn btn-primary" href="/demo" onClick={onClose}>Request a demo</Link>
          ) : (
            <>
              <a className="btn btn-primary" href={WEB_APP_URL} onClick={onClose}>{TRY_LABEL}</a>
              <Link className="btn btn-outline" href="/download" onClick={onClose}>Download for Windows or Mac</Link>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
