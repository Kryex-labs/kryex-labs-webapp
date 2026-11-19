"use client";

/* Reports each page actually shown (first load and every client-side navigation) to /api/visit -> site analytics
   (lib/visit.ts, /privacy). Only the page, the referring site on the first load, and campaign tags from the link. */

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

let lastSent = { path: "", at: 0 };   // one view per page shown, even if an effect runs twice (React strict mode)

export default function VisitTracker() {
  const path = usePathname();
  const first = useRef(true);

  useEffect(() => {
    if (!path) return;
    const now = Date.now();
    if (lastSent.path === path && now - lastSent.at < 1500) return;
    lastSent = { path, at: now };
    const q = new URLSearchParams(window.location.search);
    const body = JSON.stringify({
      path,
      ref: first.current ? document.referrer : "",
      s: q.get("utm_source") || "", m: q.get("utm_medium") || "", c: q.get("utm_campaign") || "",
    });
    first.current = false;
    try {
      const blob = new Blob([body], { type: "application/json" });
      if (navigator.sendBeacon && navigator.sendBeacon("/api/visit", blob)) return;
    } catch {
      /* fall through to fetch */
    }
    fetch("/api/visit", { method: "POST", body, headers: { "Content-Type": "application/json" }, keepalive: true, credentials: "same-origin" })
      .catch(() => undefined);
  }, [path]);

  return null;
}
