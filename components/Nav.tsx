"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import * as I from "./Icons";
import MobileNav from "./MobileNav";

/* Pricing had no destination — `/#pricing` pointed at a section that
   doesn't exist anywhere on the site, so the link was live-looking but
   dead on every page. `soon` renders it with the same disabled/"Soon"
   treatment docs.css already uses for not-yet-built pages, instead of
   a link that silently does nothing. */
const NAV_LINKS = [
  { href: "/#product", label: "Product" },
  { href: "/#deployment", label: "Deployment" },
  { href: "/security", label: "Security" },
  { href: "/#pricing", label: "Pricing", soon: true },
  { href: "/docs", label: "Docs" },
  { href: "/about", label: "About" },
];

export default function Nav() {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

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

  const toggleTheme = () => {
    const root = document.documentElement;
    const next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
    root.setAttribute("data-theme", next);
    try {
      localStorage.setItem("kryex-theme", next);
    } catch {
      /* private mode — the choice just won't persist */
    }
  };

  return (
    <nav className={`nav ${scrolled ? "scrolled" : ""}`}>
      <div className="wrap nav-inner">
        <Link className="brand" href="/">
          <I.KryexMark className="brand-mark" />
          Kryex
        </Link>

        <div className="nav-links">
          {NAV_LINKS.map((l) =>
            l.soon ? (
              <span key={l.href} className="nav-link-soon">
                {l.label}
                <em className="nav-soon-tag">Soon</em>
              </span>
            ) : (
              <Link key={l.href} href={l.href}>{l.label}</Link>
            ),
          )}
        </div>

        <div className="nav-right">
          <button className="theme-toggle" onClick={toggleTheme} aria-label="Toggle color theme">
            <I.Contrast className="ico" />
          </button>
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

      <MobileNav open={mobileOpen} onClose={() => setMobileOpen(false)} links={NAV_LINKS} />
    </nav>
  );
}
