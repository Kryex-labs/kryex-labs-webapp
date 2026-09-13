"use client";

import { useReducedMotion, useReveal } from "./useReveal";

/* Before/after wall-clock comparison for parallel delegate_task — the one
   fact this whole page hinges on, so it gets a real diagram rather than a
   sentence claiming it. The serial row's bars reveal one after another
   (increasing --i delay) so the stagger itself reads as "these happen in
   sequence." The parallel row's bars all share the same delay, timed to
   start right as the serial row finishes, so they visibly move together —
   the stagger pattern IS the argument, not a decoration on top of it. */
const CALLS = ["delegate_task #1", "delegate_task #2", "delegate_task #3"];

export default function SubagentParallel() {
  const reduced = useReducedMotion();
  const reveal = useReveal<HTMLDivElement>(reduced);

  return (
    <div className={`docs-parallel ${reveal.shown ? "shown" : ""}`} ref={reveal.ref}>
      <div className="docs-parallel-row">
        <span className="docs-parallel-row-label">Before — one thread, one at a time</span>
        <div className="docs-parallel-track docs-parallel-track-serial">
          {CALLS.map((c, i) => (
            <div className="docs-parallel-bar" style={{ ["--i" as string]: i }} key={c}>
              <span>{c}</span>
            </div>
          ))}
        </div>
        <span className="docs-parallel-caption">Three independent research threads, three sequential waits.</span>
      </div>

      <div className="docs-parallel-row">
        <span className="docs-parallel-row-label">Now — genuinely concurrent</span>
        <div className="docs-parallel-track docs-parallel-track-parallel">
          {CALLS.map((c) => (
            <div className="docs-parallel-bar" style={{ ["--i" as string]: CALLS.length }} key={c}>
              <span>{c}</span>
            </div>
          ))}
        </div>
        <span className="docs-parallel-caption">Same three threads, one wall-clock wait — each on its own worker thread.</span>
      </div>
    </div>
  );
}
