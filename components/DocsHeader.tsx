"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import * as I from "./Icons";
import { useDismiss } from "./useDismiss";
import { DOC_CATEGORIES, DOC_LANGS } from "@/lib/docs-nav";

/* Top-level docs header: category tabs + a language switcher. Sits below
   the site's global Nav (kept unchanged for consistency with every other
   route) — this is the docs-specific second-level chrome, same shape as
   Claude Docs' own category tab row.

   Language switcher is real structural readiness, not a decoration: it
   lists the language set, but only English currently links anywhere.
   The rest render as disabled with a "Soon" tag — no fabricated /docs/es
   route exists yet, so nothing here promises content that isn't there. */
export default function DocsHeader() {
  const pathname = usePathname(); // /docs/en/<slug> or /docs/en
  const parts = pathname.split("/").filter(Boolean); // ["docs","en", slug?]
  const activeSlug = parts[2];
  const [langOpen, setLangOpen] = useState(false);
  const langRef = useDismiss(langOpen, () => setLangOpen(false));

  return (
    <div className="docs-header">
      <div className="wrap docs-header-inner">
        <nav className="docs-tabs">
          {DOC_CATEGORIES.map((cat) => {
            const primary = cat.pages[0];
            const active = cat.pages.some((p) => p.slug === activeSlug);
            return (
              <Link key={cat.id} href={`/docs/en/${primary.slug}`} className={`docs-tab ${active ? "active" : ""}`}>
                {cat.label}
              </Link>
            );
          })}
        </nav>

        <div className="docs-lang" ref={langRef}>
          <button type="button" className="docs-lang-btn" onClick={() => setLangOpen((v) => !v)} aria-expanded={langOpen}>
            <I.Globe className="ico ico-sm" />
            English
            <I.ChevronDown className={`ico ico-xs ${langOpen ? "open" : ""}`} />
          </button>
          {langOpen && (
            <div className="docs-lang-menu" role="menu">
              {DOC_LANGS.map((l) =>
                l.available ? (
                  <Link key={l.code} href="/docs/en" className="docs-lang-item active" onClick={() => setLangOpen(false)}>
                    {l.label}
                    <I.Check className="ico ico-xs" />
                  </Link>
                ) : (
                  <span key={l.code} className="docs-lang-item disabled">
                    {l.label}
                    <span className="docs-lang-soon">Soon</span>
                  </span>
                ),
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
