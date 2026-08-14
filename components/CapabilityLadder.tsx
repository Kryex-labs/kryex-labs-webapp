"use client";

import * as I from "./Icons";
import { useReducedMotion, useReveal } from "./useReveal";

/* The capability ladder, product doc §11.4: "every permission in Kryex
   resolves to one of four capability levels, in strict order: none <
   read < write < admin." Rendered as a real ordered progression (not a
   bare list) since the ordering IS the point — a grant is always a
   position on this one ladder, never an arbitrary label. */
const STEPS = ["None", "Read", "Write", "Admin"];

export default function CapabilityLadder() {
  const reduced = useReducedMotion();
  const reveal = useReveal<HTMLDivElement>(reduced);

  return (
    <div className={`docs-ladder ${reveal.shown ? "shown" : ""}`} ref={reveal.ref}>
      {STEPS.map((label, i) => (
        <div className="docs-ladder-inline" key={label} style={{ display: "contents" }}>
          <div className={`docs-ladder-step ${label === "Admin" ? "admin" : ""}`} style={{ ["--i" as string]: i }}>
            <span className="docs-ladder-dot">{label === "Admin" ? <I.Shield className="ico ico-xs" /> : i}</span>
            <span className="docs-ladder-label">{label}</span>
          </div>
          {i < STEPS.length - 1 && <I.ArrowRight className="docs-ladder-arrow" />}
        </div>
      ))}
    </div>
  );
}
