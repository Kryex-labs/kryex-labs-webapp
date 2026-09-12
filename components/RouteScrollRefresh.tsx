"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger);
}

/* Every scroll-triggered reveal on the site (RevealText, Hero, Footer)
   computes its trigger position once, from the document's height at the
   moment it mounts. That was harmless while every navigation was a full
   page reload — GSAP always started from a clean slate. Now that Nav,
   Footer, and Krix's own confirmed navigation all move between pages
   with next/link (so the persistent voice floater survives the move),
   a route change no longer reloads the document: GSAP's cached scroll
   height and trigger coordinates are left over from the PREVIOUS page,
   so a differently-sized new page gets its "top 82%" boundaries
   computed against the wrong document — the trigger point ends up
   somewhere that was already scrolled past (heading stays hidden
   forever) or somewhere unreachable (never fires at all). Rendered once
   in the root layout, above the router, so it sees every route change
   and forces GSAP to remeasure the page it actually landed on. */
export default function RouteScrollRefresh() {
  const pathname = usePathname();

  useEffect(() => {
    /* useEffect (not useLayoutEffect) already runs after the browser has
       committed and painted the new route — no rAF hop needed, and one
       less thing that can get deferred by tab throttling. `true` forces
       a full recalculation instead of trusting any cached matrix from
       the page that was just replaced. Refreshed again once web fonts
       settle, since a late font swap can still shift layout after this
       first pass. */
    ScrollTrigger.refresh(true);
    document.fonts?.ready?.then(() => ScrollTrigger.refresh(true));
  }, [pathname]);

  return null;
}
