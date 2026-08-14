"use client";

import { useEffect, useRef, useState } from "react";

/* Shared scroll-reveal hook — up/left/right, not just vertical. Content is
   always in the DOM; reduced motion only skips the transition, never
   hides it. Pair with the `.reveal` / `.reveal-{up,left,right}` classes
   in site.css. */
export type RevealDir = "up" | "left" | "right";

export function useReveal<T extends HTMLElement>(reduced: boolean, threshold = 0.2) {
  const ref = useRef<T>(null);
  const [shown, setShown] = useState(reduced);
  useEffect(() => {
    if (reduced) return;
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setShown(true);
          obs.disconnect();
        }
      },
      { threshold },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [reduced, threshold]);
  return { ref, shown };
}

export function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const on = () => setReduced(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return reduced;
}
