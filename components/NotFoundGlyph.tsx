"use client";

import { useEffect, useRef } from "react";
import { useReducedMotion } from "./useReveal";

/* The 404 page's one distinct flourish — genuine CSS 3D, same honest
   technique as the footer wordmark (a graded, stepped text-shadow
   extrudes the numerals; no baked image, nothing WebGL). That page ties
   its tilt to scroll velocity; this page is too short to scroll, so
   here the tilt tracks the pointer instead — the numeral leans away
   from wherever the cursor is, like it's a real object sitting on the
   page. Idles back to flat the moment the pointer leaves, and never
   moves at all under prefers-reduced-motion — a static, correctly-lit
   404 rather than a frozen mid-tilt one. */

const EXTRUDE_STEPS = 34;
const BEVEL_LIGHT = "color-mix(in srgb, var(--accent-hover) 65%, #fff 25%)";
const BEVEL_DARK = "color-mix(in srgb, var(--accent) 20%, #000 80%)";
const EXTRUSION_SHADOW = Array.from({ length: EXTRUDE_STEPS }, (_, i) => {
  const t = i / (EXTRUDE_STEPS - 1);
  const dx = ((i + 1) * 0.0026).toFixed(4);
  const dy = ((i + 1) * 0.0042).toFixed(4);
  const color = `color-mix(in srgb, ${BEVEL_DARK} ${(t * 100).toFixed(1)}%, ${BEVEL_LIGHT} ${(100 - t * 100).toFixed(1)}%)`;
  return `${dx}em ${dy}em 0 ${color}`;
}).join(", ");

const MAX_TILT = 9; // degrees

export default function NotFoundGlyph() {
  const reduced = useReducedMotion();
  const stageRef = useRef<HTMLDivElement>(null);
  const glyphRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (reduced) return;
    const stage = stageRef.current;
    const glyph = glyphRef.current;
    if (!stage || !glyph) return;

    const onMove = (e: PointerEvent) => {
      const r = stage.getBoundingClientRect();
      const px = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
      const py = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
      const rx = Math.max(-1, Math.min(1, -py)) * MAX_TILT;
      const ry = Math.max(-1, Math.min(1, px)) * MAX_TILT;
      glyph.style.setProperty("--tilt-x", `${rx.toFixed(2)}deg`);
      glyph.style.setProperty("--tilt-y", `${ry.toFixed(2)}deg`);
    };
    const onLeave = () => {
      glyph.style.setProperty("--tilt-x", "0deg");
      glyph.style.setProperty("--tilt-y", "0deg");
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerleave", onLeave);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerleave", onLeave);
    };
  }, [reduced]);

  return (
    <div className="notfound-stage" ref={stageRef} aria-hidden="true">
      <div className="notfound-404" ref={glyphRef}>
        <span className="notfound-404-extrude" style={{ textShadow: EXTRUSION_SHADOW }}>
          404
        </span>
        <span className="notfound-404-face">404</span>
      </div>
    </div>
  );
}
