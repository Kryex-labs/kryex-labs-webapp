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
  return (
    <div className="nav-mega" role="menu" style={{ ["--nav-mega-cols" as string]: menu.columns.length }}>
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
