"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import * as I from "./Icons";
import MobileNav from "./MobileNav";
import NavMegaMenu from "./NavMegaMenu";
import { PRODUCT_MENU, SECURITY_MENU, DOCS_MENU } from "@/lib/nav-data";

/* Three items carry a real mega-menu (enough actual content underneath
   them to differentiate — see lib/nav-data.ts); the rest stay plain
   single-destination links, unchanged from before. `href` is still where
   clicking the label itself goes — the menu is an additive hover
   affordance, never a replacement for the direct link. */
const NAV_LINKS = [
  { href: "/#product", label: "Product", menu: PRODUCT_MENU },
  { href: "/#deployment", label: "Deployment" },
  { href: "/security", label: "Security", menu: SECURITY_MENU },
  { href: "/pricing", label: "Pricing" },
  { href: "/docs", label: "Docs", menu: DOCS_MENU },
  { href: "/about", label: "About" },
  { href: "/download", label: "Download" },
];

/* Flattened for MobileNav, which renders a plain link list (no nested
   menu chrome at that size — see MobileNav's own accordion for the menu
   items specifically). */
const MOBILE_LINKS = NAV_LINKS.map(({ href, label }) => ({ href, label }));

/* The right-most dropdown (Docs) is wide; on mid-size screens it would run
   past the viewport edge — even while hidden, which made the whole page
   scroll sideways — so between the mobile breakpoint and ~1140px it opens
   leftward from its trigger instead (site.css .nav-item-end). */
const LAST_MENU = [...NAV_LINKS].reverse().find((l) => l.menu);

export default function Nav() {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);

  /* A route change while the panel is open (a link inside it was
     followed) should never leave it stuck open on the next page. */
  useEffect(() => {
    setMobileOpen(false);
  }, []);

  /* Small close delay so moving the mouse diagonally from the trigger
     word down into the panel doesn't momentarily cross a dead gap and
     snap the menu shut before the pointer arrives. */
  const scheduleClose = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => setOpenMenu(null), 150);
  };
  const openNow = (label: string) => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    setOpenMenu(label);
  };

  useEffect(() => {
    if (!openMenu) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenMenu(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openMenu]);

  return (
    <nav className={`nav ${scrolled ? "scrolled" : ""}`}>
      <div className="wrap nav-inner">
        <Link className="brand" href="/">
          <I.KryexMark className="brand-mark" alt="" />
          Kryex
        </Link>

        <div className="nav-links">
          {NAV_LINKS.map((l) =>
            l.menu ? (
              <div
                key={l.href}
                className={`nav-item-wrap ${l === LAST_MENU ? "nav-item-end" : ""} ${openMenu === l.label ? "open" : ""}`}
                onMouseEnter={() => openNow(l.label)}
                onMouseLeave={scheduleClose}
              >
                <Link href={l.href} className="nav-trigger" aria-expanded={openMenu === l.label}>
                  {l.label}
                  <I.ChevronDown className="ico ico-xs nav-trigger-chev" />
                </Link>
                <NavMegaMenu menu={l.menu} onNavigate={() => setOpenMenu(null)} />
              </div>
            ) : (
              <Link key={l.href} href={l.href}>{l.label}</Link>
            ),
          )}
        </div>

        <div className="nav-right">
          <Link className="btn btn-primary" href="/demo">Request a demo</Link>
          <button
            className="nav-hamburger"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <I.X className="ico" /> : <I.Menu className="ico" />}
          </button>
        </div>
      </div>

      <MobileNav
        open={mobileOpen}
        onClose={() => setMobileOpen(false)}
        links={MOBILE_LINKS}
        menus={{ Product: PRODUCT_MENU, Security: SECURITY_MENU, Docs: DOCS_MENU }}
      />
    </nav>
  );
}
