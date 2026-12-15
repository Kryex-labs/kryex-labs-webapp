"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import * as I from "./Icons";
import MobileNav from "./MobileNav";
import NavMegaMenu from "./NavMegaMenu";
import EditionSwitch from "./EditionSwitch";
import { PRODUCT_MENU, SECURITY_MENU, DOCS_MENU, RESOURCES_MENU } from "@/lib/nav-data";
import { WEB_APP_URL } from "@/lib/web-app";
import { pageEdition, rememberEdition, rememberedEdition, type Edition } from "@/lib/edition";

/* Three items carry a real mega-menu (enough actual content underneath
   them to differentiate — see lib/nav-data.ts); the rest stay plain
   single-destination links, unchanged from before. `href` is still where
   clicking the label itself goes — the menu is an additive hover
   affordance, never a replacement for the direct link. */
type NavLinkDef = { href: string; label: string; menu?: typeof PRODUCT_MENU };

/* Each edition has its own nav (lib/edition.ts): Individual is about the
   agent on your machine; Enterprise about running it inside your walls. */
const NAV_LINKS: Record<Edition, NavLinkDef[]> = {
  individual: [
    { href: "/kryex-code", label: "Kryex Code" },
    { href: "/pricing", label: "Pricing" },
    { href: "/docs", label: "Docs", menu: DOCS_MENU },
    { href: "/blog", label: "Resources", menu: RESOURCES_MENU },
    { href: "/about", label: "About" },
  ],
  enterprise: [
    { href: "/enterprise", label: "Product", menu: PRODUCT_MENU },
    { href: "/kryex-admin", label: "Kryex Admin" },
    { href: "/security", label: "Security", menu: SECURITY_MENU },
    { href: "/enterprise#deployment", label: "Deployment" },
    { href: "/pricing", label: "Pricing" },
    { href: "/docs", label: "Docs", menu: DOCS_MENU },
    { href: "/blog", label: "Resources", menu: RESOURCES_MENU },
  ],
};

export default function Nav() {
  const path = usePathname() || "/";
  const fixed = pageEdition(path);
  const [stored, setStored] = useState<Edition | null>(null);
  const edition: Edition = fixed ?? stored ?? "individual";
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  /* Pages that belong to an edition record it; shared pages read it back. */
  useEffect(() => {
    if (fixed) rememberEdition(fixed);
    else setStored(rememberedEdition());
  }, [fixed]);

  const links = NAV_LINKS[edition];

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
        <Link className="brand" href={edition === "enterprise" ? "/enterprise" : "/"}>
          <I.KryexMark className="brand-mark" alt="" />
          Kryex
        </Link>
        <EditionSwitch edition={edition} className="nav-edition" />

        <div className="nav-links">
          {links.map((l) =>
            l.menu ? (
              <div
                key={l.href}
                className={`nav-item-wrap ${openMenu === l.label ? "open" : ""}`}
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
          {edition === "enterprise" ? (
            <Link className="btn btn-primary" href="/demo">Request a demo</Link>
          ) : (
            <>
              <a className="nav-dl" href={WEB_APP_URL}>Open Chat</a>
              {/* a phone can't run the desktop app: Chat is its button (site.css) */}
              <a className="btn btn-primary nav-chat-phone" href={WEB_APP_URL}>Open Chat</a>
              <Link className="btn btn-primary nav-get" href="/download">Download</Link>
            </>
          )}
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
        links={links.map(({ href, label }) => ({ href, label }))}
        edition={edition}
        menus={{ Product: PRODUCT_MENU, Security: SECURITY_MENU, Docs: DOCS_MENU, Resources: RESOURCES_MENU }}
      />
    </nav>
  );
}
