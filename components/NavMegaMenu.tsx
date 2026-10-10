import Link from "next/link";
import * as I from "./Icons";
import type { NavMegaMenu as NavMegaMenuT } from "@/lib/nav-data";

/* The dropdown panel content — purely presentational, positioned and
   shown/hidden by its parent `.nav-item-wrap` in Nav.tsx (CSS :hover plus
   a JS-held `.open` class for keyboard/touch). Every link here points at
   a real page or a real in-page section id (see lib/nav-data.ts) — this
   never invents destinations the site doesn't actually have. */
export default function NavMegaMenu({ menu, onNavigate }: { menu: NavMegaMenuT; onNavigate?: () => void }) {
  return (
    <div className="nav-mega" role="menu">
      <div className="nav-mega-grid">
        {menu.columns.map((col) => (
          <div className="nav-mega-col" key={col.heading}>
            <span className="nav-mega-heading">{col.heading}</span>
            {col.items.map((it) => (
              <Link key={it.href} href={it.href} className="nav-mega-link" onClick={onNavigate}>
                {it.label}
              </Link>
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
