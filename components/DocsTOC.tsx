"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

type Item = { id: string; label: string };

/* "On this page" — scans #page-content's own <h2> elements rather than
   taking a hand-written list, so it can never drift out of sync with
   the headings a guide actually has. Re-scans on route change (the
   pathname dependency) since Next swaps #page-content's children without
   a full page reload. */
export default function DocsTOC() {
  const pathname = usePathname();
  const [items, setItems] = useState<Item[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);

  useEffect(() => {
    const scan = () => {
      const content = document.getElementById("page-content");
      if (!content) return;
      const heads = Array.from(content.querySelectorAll<HTMLHeadingElement>("h2[id]"));
      setItems(heads.map((h) => ({ id: h.id, label: h.textContent ?? "" })));
    };
    /* One microtask deferred so the new route's content is actually
       painted before we scan it. */
    const t = setTimeout(scan, 0);
    return () => clearTimeout(t);
  }, [pathname]);

  useEffect(() => {
    if (!items.length) return;
    const obs = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting);
        if (visible.length) setActiveId(visible[0].target.id);
      },
      { rootMargin: "-100px 0px -70% 0px" },
    );
    items.forEach((it) => {
      const el = document.getElementById(it.id);
      if (el) obs.observe(el);
    });
    return () => obs.disconnect();
  }, [items]);

  if (items.length < 2) return null;

  return (
    <nav className="docs-toc" aria-label="On this page">
      <span className="docs-toc-label">On this page</span>
      {items.map((it) => (
        <a key={it.id} href={`#${it.id}`} className={`docs-toc-link ${activeId === it.id ? "active" : ""}`}>
          {it.label}
        </a>
      ))}
    </nav>
  );
}
