"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { categoryForSlug } from "@/lib/docs-nav";

type SubSection = { id: string; label: string };

/* Left sidebar — scoped to whichever category the current page belongs
   to (the top DocsHeader tabs are the site-wide index; this is "where am
   I inside this category"). The active page also expands inline to show
   its own h2 sub-sections, nested underneath it — a real two-level tree
   (category > page > sub-topic), not just a flat list of pages. Scans
   the same #page-content h2[id] elements DocsTOC does, so the two can
   never disagree about what a page's sections actually are. */
export default function DocsSidebar() {
  const pathname = usePathname();
  const parts = pathname.split("/").filter(Boolean);
  const activeSlug = parts[2];
  const category = categoryForSlug(activeSlug);
  const [subs, setSubs] = useState<SubSection[]>([]);

  useEffect(() => {
    const scan = () => {
      const content = document.getElementById("page-content");
      if (!content) return;
      const heads = Array.from(content.querySelectorAll<HTMLHeadingElement>("h2[id]"));
      setSubs(heads.map((h) => ({ id: h.id, label: h.textContent ?? "" })));
    };
    const t = setTimeout(scan, 0);
    return () => clearTimeout(t);
  }, [pathname]);

  if (!category) return null;

  return (
    <aside className="docs-sidebar">
      <nav className="docs-nav">
        <span className="docs-nav-label">{category.label}</span>
        {category.pages.map((p) => {
          const active = p.slug === activeSlug;
          return (
            <div key={p.slug} className="docs-nav-item">
              <Link href={`/docs/en/${p.slug}`} className={`docs-nav-link ${active ? "active" : ""}`}>
                {p.short}
              </Link>
              {active && subs.length > 1 && (
                <div className="docs-nav-sub">
                  {subs.map((s) => (
                    <a key={s.id} href={`#${s.id}`} className="docs-nav-sublink">
                      {s.label}
                    </a>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </nav>
    </aside>
  );
}
