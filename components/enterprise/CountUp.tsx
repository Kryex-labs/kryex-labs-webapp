"use client";

import { useEffect, useRef, useState } from "react";
import { onReach, prefersReducedMotion } from "./onReach";

/* A survey number that counts up once, when it reaches the screen ("84%" → 0…84%).
   The server renders the real value; the count only runs for numbers still below the fold, takes 900 ms
   with an ease-out (fast start, gentle landing), and never runs under prefers-reduced-motion.
   Tabular figures keep the width steady while it counts. */
export default function CountUp({ value, className = "" }: { value: string; className?: string }) {
  const m = value.match(/^(\D*)(\d+)(\D*)$/);
  const target = m ? Number(m[2]) : 0;
  const [shown, setShown] = useState(value);
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || !m || prefersReducedMotion()) return;
    if (el.getBoundingClientRect().top < window.innerHeight * 0.92) return;
    const [, pre, , post] = m;
    setShown(`${pre}0${post}`);
    let raf = 0;
    let land = 0;
    const stop = onReach(el, 0.85, () => {
      // Safety net: if animation frames never come (some screenshot tools and bots report "visible" but run
      // none), the real number is set after a second anyway — the page must never show 0%.
      land = window.setTimeout(() => setShown(value), 1000);
      // Background tab (no animation frames): land on the real value at once instead of waiting.
      if (document.visibilityState !== "visible") return setShown(value);
      const start = performance.now();
      const tick = (now: number) => {
        const t = Math.min(1, (now - start) / 900);
        const eased = 1 - Math.pow(1 - t, 3);
        setShown(`${pre}${Math.round(target * eased)}${post}`);
        if (t < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    });
    return () => {
      stop();
      cancelAnimationFrame(raf);
      clearTimeout(land);
      setShown(value);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  return (
    <span ref={ref} className={className} aria-label={value}>
      {shown}
    </span>
  );
}
