import Link from "next/link";
import * as I from "./Icons";
import type { NavMegaMenu as NavMegaMenuT } from "@/lib/nav-data";

/* The dropdown panel content — purely presentational, positioned and
   shown/hidden by its parent `.nav-item-wrap` in Nav.tsx (CSS :hover plus
   a JS-held `.open` class for keyboard/touch). Every link here points at
   a real page or a real in-page section id (see lib/nav-data.ts) — this
   never invents destinations the site doesn't actually have.

   Column count is read straight off the data (`--nav-mega-cols`), not
   hardcoded — the grid and the divider lines between columns (site.css)
   both key off it, so a 2-column menu (Security) and a 3-column one
   (Product, Docs) get the same divided-column treatment automatically. */
export default function NavMegaMenu({ menu, onNavigate }: { menu: NavMegaMenuT; onNavigate?: () => void }) {
  return (
    <div className="nav-mega" role="menu" style={{ ["--nav-mega-cols" as string]: menu.columns.length }}>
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
