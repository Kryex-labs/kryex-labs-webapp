"use client";

import { useEffect, useState } from "react";

/* "checked 2 min ago", worked out in the visitor's browser (the page itself is cached for 30 s) and kept fresh. */
function say(iso: string): string {
  const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  return h < 48 ? `${h} h ago` : `${Math.round(h / 24)} days ago`;
}

export default function TimeAgo({ iso, prefix = "" }: { iso: string | null | undefined; prefix?: string }) {
  const [text, setText] = useState("");
  useEffect(() => {
    if (!iso) return;
    const tick = () => setText(say(iso));
    tick();
    const t = setInterval(tick, 30_000);
    return () => clearInterval(t);
  }, [iso]);
  if (!iso) return null;
  return <span suppressHydrationWarning>{text ? `${prefix}${text}` : ""}</span>;
}
