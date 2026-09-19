"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import * as I from "./Icons";
import MobileNav from "./MobileNav";

const NAV_LINKS = [
  { href: "/#product", label: "Product" },
  { href: "/#deployment", label: "Deployment" },
  { href: "/security", label: "Security" },
  { href: "/pricing", label: "Pricing" },
  { href: "/docs", label: "Docs" },
  { href: "/about", label: "About" },
  { href: "/download", label: "Download" },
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

  return (
    <nav className={`nav ${scrolled ? "scrolled" : ""}`}>
      <div className="wrap nav-inner">
        <Link className="brand" href="/">
          <I.KryexMark className="brand-mark" />
          Kryex
        </Link>

        <div className="nav-links">
          {NAV_LINKS.map((l) => (
            <Link key={l.href} href={l.href}>{l.label}</Link>
          ))}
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

      <MobileNav open={mobileOpen} onClose={() => setMobileOpen(false)} links={NAV_LINKS} />
    </nav>
  );
}
