"use client";

/* One shared, passive scroll/resize watcher for the /enterprise motion (Reveal, CountUp).
   An element "reaches" the screen once its top passes `line` (fraction of the viewport height) — and that
   also counts when it's already ABOVE the viewport, so a fast fling, the End key or a jump link (#start,
   #faq) can never leave anything stuck hidden. Each callback fires once, then unregisters. */
type Watch = { el: Element; line: number; done: () => void };
const watches = new Set<Watch>();
let ticking = false;

function check() {
  ticking = false;
  const h = window.innerHeight;
  for (const w of [...watches]) {
    if (w.el.getBoundingClientRect().top < h * w.line) {
      watches.delete(w);
      w.done();
    }
  }
  if (!watches.size) {
    window.removeEventListener("scroll", schedule);
    window.removeEventListener("resize", schedule);
  }
}

/* A short timer, not requestAnimationFrame: animation frames pause in background tabs, and a reveal must
   never depend on that. Scroll events already arrive at most once a frame; 32 ms keeps the work tiny. */
function schedule() {
  if (!ticking) {
    ticking = true;
    setTimeout(check, 32);
  }
}

export function onReach(el: Element, line: number, done: () => void): () => void {
  const w: Watch = { el, line, done };
  if (!watches.size) {
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });
  }
  watches.add(w);
  schedule();
  return () => {
    watches.delete(w);
  };
}

export const prefersReducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
