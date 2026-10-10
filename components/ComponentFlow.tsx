"use client";

import * as I from "./Icons";
import { useReducedMotion, useReveal } from "./useReveal";

/* A small, deliberately lightweight companion to SystemDiagram's full
   animated version — three chips and two arrows, no SVG, no GSAP. Used
   on Getting Started to set context before the diagram's own full guide
   (Architecture) without repeating that page's weight here too — variety
   in visual scale across the docs, not the same diagram at the same size
   on every page. */
const PIECES = [
  { label: "Kryex Desktop", sub: "the client", icon: I.Terminal },
  { label: "Kryex Server", sub: "the fulcrum", icon: I.Shield },
  { label: "Kryex Admin", sub: "the control plane", icon: I.BarChart },
];

export default function ComponentFlow() {
  const reduced = useReducedMotion();
  const reveal = useReveal<HTMLDivElement>(reduced);

  return (
    <div className={`docs-flow ${reveal.shown ? "shown" : ""}`} ref={reveal.ref}>
      {PIECES.map((p, i) => (
        <div className="docs-flow-item" key={p.label} style={{ display: "contents" }}>
          <div className="docs-flow-chip" style={{ ["--i" as string]: i }}>
            <span className="docs-flow-ico">
              <p.icon className="ico ico-sm" />
            </span>
            <span className="docs-flow-text">
              <strong>{p.label}</strong>
              <em>{p.sub}</em>
            </span>
          </div>
          {i < PIECES.length - 1 && <I.ArrowRight className="docs-flow-arrow" />}
        </div>
      ))}
    </div>
  );
}
