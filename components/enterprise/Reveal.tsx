"use client";

import { createElement, useEffect, useRef, useState, type ReactNode } from "react";
import { onReach, prefersReducedMotion } from "./onReach";

/* Scroll reveal for the /enterprise story, safe by default:
   • the server renders everything visible (search engines, no-JS readers, slow phones see it all);
   • after hydration, only elements still BELOW the fold are "armed" (faded + lowered 14px), then rise in
     when they reach the viewport; anything already on screen never blinks or moves;
   • prefers-reduced-motion: nothing is armed, nothing moves.
   `delay` staggers siblings (ms). Styles: .ent-r / .ent-r-armed in app/enterprise/enterprise.css. */
export default function Reveal({
  as = "div",
  delay = 0,
  className = "",
  children,
  ...rest
}: { as?: string; delay?: number; className?: string; children: ReactNode } & Record<string, unknown>) {
  const ref = useRef<HTMLElement>(null);
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || prefersReducedMotion()) return;
    if (el.getBoundingClientRect().top < window.innerHeight * 0.92) return; // already visible: leave it alone
    setArmed(true);
    return onReach(el, 0.9, () => setArmed(false));
  }, []);

  return createElement(
    as,
    {
      ref,
      className: `ent-r${armed ? " ent-r-armed" : ""}${className ? ` ${className}` : ""}`,
      style: delay ? { transitionDelay: `${delay}ms` } : undefined,
      ...rest,
    },
    children,
  );
}
