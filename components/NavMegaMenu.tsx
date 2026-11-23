"use client";

import { useLayoutEffect, useRef } from "react";
import Link from "next/link";
import * as I from "./Icons";
import type { NavMegaMenu as NavMegaMenuT } from "@/lib/nav-data";

/* The dropdown panel — purely presentational, positioned and shown/hidden
   by its parent `.nav-item-wrap` in Nav.tsx (CSS :hover plus a JS-held
   `.open` class for keyboard/touch).

   Layout (same for every menu): a "start here" panel of featured entries,
   each an icon + title + one-line description; plain link columns beside
   it; and a footer row of arrow links. Data: lib/nav-data.ts. */
export default function NavMegaMenu({ menu, onNavigate }: { menu: NavMegaMenuT; onNavigate?: () => void }) {
  const ref = useRef<HTMLDivElement>(null);

  /* Keep the panel on screen. It opens under its trigger, but a panel from a right-hand trigger (Docs, Resources)
     is wider than the space left of the window's edge, so it slides left just enough to keep a 16px margin.
     Measured on mount, on resize and once fonts settle; the mid-width rule in site.css (centred panels) ignores it. */
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      const wrap = el.parentElement;
      if (!wrap) return;
      const viewport = document.documentElement.clientWidth;
      const naturalLeft = wrap.getBoundingClientRect().left - 16;
      const overflow = naturalLeft + el.offsetWidth - (viewport - 16);
      const shift = overflow > 0 ? Math.min(overflow, Math.max(0, naturalLeft - 16)) : 0;
      el.style.setProperty("--nav-mega-shift", `${-Math.round(shift)}px`);
    };
    fit();
    window.addEventListener("resize", fit);
    document.fonts?.ready.then(fit).catch(() => {});
    return () => window.removeEventListener("resize", fit);
  }, []);

  return (
    <div ref={ref} className="nav-mega" role="menu" style={{ ["--nav-mega-cols" as string]: menu.columns.length }}>
      <div className="nav-mega-body">
        <div className="nav-mega-featured">
          <span className="nav-mega-heading">{menu.featuredHeading}</span>
          {menu.featured.map((f) => {
            const Icon = I[f.icon];
            return (
              <Link key={f.href} href={f.href} className="nav-mega-feat" onClick={onNavigate}>
                <span className="nav-mega-feat-ico"><Icon className="ico" /></span>
                <span className="nav-mega-feat-text">
                  <span className="nav-mega-feat-t">{f.label}</span>
                  <span className="nav-mega-feat-d">{f.desc}</span>
                </span>
              </Link>
            );
          })}
        </div>
        <div className="nav-mega-grid">
          {menu.columns.map((col, i) => (
            <div className="nav-mega-col" key={i}>
              {col.groups.map((g) => (
                <div className="nav-mega-group" key={g.heading}>
                  <span className="nav-mega-heading">{g.heading}</span>
                  {g.items.map((it) => (
                    <Link key={it.href} href={it.href} className="nav-mega-link" onClick={onNavigate}>
                      {it.label}
                    </Link>
                  ))}
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
      <div className="nav-mega-footer">
        {menu.footer.map((it) => (
          <Link key={it.href} href={it.href} className="nav-mega-foot-link" onClick={onNavigate}>
            {it.label}
            <I.ArrowRight className="ico ico-xs" />
          </Link>
        ))}
      </div>
    </div>
  );
}
