"use client";

import { useEffect, useState } from "react";

/* In-post contents with scroll-spy: the section currently being read is
   highlighted. The active section is the last heading that has scrolled
   above a line ~30% down the viewport, so it switches as each section
   becomes the one you're reading — not when its heading first peeks in. */
export default function TocNav({ items }: { items: { id: string; label: string }[] }) {
  const [active, setActive] = useState(items[0]?.id);

  useEffect(() => {
    const heads = items.map((i) => document.getElementById(i.id)).filter((e): e is HTMLElement => !!e);
    if (!heads.length) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      const line = window.innerHeight * 0.3;
      let current = heads[0].id;
      for (const h of heads) {
        if (h.getBoundingClientRect().top - line <= 0) current = h.id;
        else break;
      }
      // At the very bottom, the last section is the one being read.
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) current = heads[heads.length - 1].id;
      setActive(current);
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [items]);

  return (
    <nav>
      {items.map((t) => (
        <a key={t.id} href={`#${t.id}`} className={active === t.id ? "active" : undefined} aria-current={active === t.id ? "location" : undefined}>
          {t.label}
        </a>
      ))}
    </nav>
  );
}
