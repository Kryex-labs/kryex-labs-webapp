/* ═══════════════════════════════════════════════════════════════════════
   The hero's atmospheric environment — a planetary horizon low in the
   section, soft orbital rings, and a sparse field of technical points.
   Pure presentation, no state: motion runs entirely on CSS keyframes
   gated by prefers-reduced-motion in site.css, so this never needs to be
   a client component or carry a reduced-motion hook of its own.

   Rendered as the FIRST child inside <header class="hero">, before
   .wrap — the same tree-order trick .hero::before already relies on
   (see site.css's own comment on it): a positioned element earlier in
   the tree paints behind later positioned siblings/descendants within
   the same stacking context, with no z-index arithmetic needed. Two
   fixed arrays of scattered points stand in for "distant stars" —
   hand-placed, irregular coordinates rather than a generated grid, so
   it doesn't read as a repeating CSS pattern. ═══════════════════════ */

const POINTS_LEFT = [
  { x: 4, y: 58, s: 2, o: 0.3 },
  { x: 9, y: 71, s: 1.5, o: 0.18 },
  { x: 3, y: 82, s: 1.5, o: 0.22 },
  { x: 14, y: 64, s: 1, o: 0.16 },
  { x: 18, y: 88, s: 2, o: 0.26 },
  { x: 7, y: 93, s: 1, o: 0.14 },
  { x: 22, y: 76, s: 1.5, o: 0.2 },
  { x: 12, y: 55, s: 1, o: 0.12 },
];

const POINTS_RIGHT = [
  { x: 96, y: 60, s: 1.5, o: 0.24 },
  { x: 90, y: 73, s: 2, o: 0.3 },
  { x: 82, y: 66, s: 1, o: 0.14 },
  { x: 93, y: 85, s: 1.5, o: 0.2 },
  { x: 86, y: 92, s: 1, o: 0.16 },
  { x: 77, y: 80, s: 1.5, o: 0.18 },
  { x: 97, y: 95, s: 2, o: 0.22 },
  { x: 88, y: 54, s: 1, o: 0.12 },
];

const SIGNALS = [
  { x: 16, y: 68 },
  { x: 84, y: 62 },
  { x: 27, y: 90 },
  { x: 72, y: 94 },
  { x: 6, y: 46 },
];

/* Thin vertical "infrastructure" struts, peripheral only (x stays clear
   of the centered ~880px headline column at every width this renders
   at) — deliberately irregular lengths/positions/opacity rather than a
   repeating grid, and only some carry a tick or a signal dot, per the
   brief's "not every line the same" instruction. `blur` stands in for
   depth: a strut with a touch of blur reads as further back in the
   scene than a crisp one. */
/* Interleaved left/right (not grouped by side) so the mobile media
   query's simple ":nth-child(n+3)" cutoff keeps one strut per side
   instead of two from the same one — see the responsive rule in
   site.css for why the ORDER here matters, not just the values. */
/* `sig` is the signal point's position as a % down its OWN strut (not
   the page) — deliberately irregular per strut (top/mid/low, never the
   same value twice) so the glows read as scattered telemetry rather
   than a repeating pattern. `false` means that strut stays just the
   faint bare line, no glow at all. */
const STRUTS = [
  { x: 5, y: 10, h: 130, o: 0.16, tick: "top" as const, sig: 22 as number | false, blur: 0 },
  { x: 95, y: 14, h: 100, o: 0.12, tick: false, sig: false as number | false, blur: 0.5 },
  { x: 9.5, y: 34, h: 80, o: 0.1, tick: false, sig: 62 as number | false, blur: 0.6 },
  { x: 90.5, y: 32, h: 150, o: 0.15, tick: "bottom" as const, sig: false as number | false, blur: 0 },
  { x: 3, y: 50, h: 170, o: 0.13, tick: "bottom" as const, sig: 48 as number | false, blur: 0 },
  { x: 97, y: 58, h: 75, o: 0.09, tick: false, sig: 30 as number | false, blur: 0.7 },
  { x: 12, y: 78, h: 95, o: 0.09, tick: false, sig: 74 as number | false, blur: 0.8 },
  { x: 88, y: 72, h: 120, o: 0.13, tick: "top" as const, sig: false as number | false, blur: 0 },
  { x: 6.5, y: 92, h: 60, o: 0.11, tick: "top" as const, sig: 40 as number | false, blur: 0.4 },
  { x: 93.5, y: 90, h: 85, o: 0.1, tick: false, sig: false as number | false, blur: 0.5 },
];

export default function HeroBackground() {
  return (
    <div className="hero-bg" aria-hidden="true">
      <div className="hero-center-glow" />

      <div className="hero-orbit a" />
      <div className="hero-orbit b" />
      <div className="hero-orbit c" />

      <div className="hero-points">
        {POINTS_LEFT.map((p, i) => (
          <span
            key={`l${i}`}
            className="hero-point"
            style={{ left: `${p.x}%`, top: `${p.y}%`, width: p.s, height: p.s, opacity: p.o }}
          />
        ))}
        {POINTS_RIGHT.map((p, i) => (
          <span
            key={`r${i}`}
            className="hero-point"
            style={{ left: `${p.x}%`, top: `${p.y}%`, width: p.s, height: p.s, opacity: p.o }}
          />
        ))}
        {SIGNALS.map((p, i) => (
          <span key={`s${i}`} className="hero-signal" style={{ left: `${p.x}%`, top: `${p.y}%` }} />
        ))}
      </div>

      <div className="hero-struts">
        {STRUTS.map((s, i) => (
          <div
            key={i}
            className="hero-strut"
            style={{ left: `${s.x}%`, top: `${s.y}%`, height: s.h, opacity: s.o, filter: s.blur ? `blur(${s.blur}px)` : undefined }}
          >
            <span className="hero-strut-line" />
            {s.tick === "top" && <span className="hero-strut-tick" style={{ top: 0 }} />}
            {s.tick === "bottom" && <span className="hero-strut-tick" style={{ bottom: 0 }} />}
            {s.sig !== false && (
              <>
                <span className="hero-strut-glow" style={{ top: `${s.sig}%` }} />
                <span className="hero-strut-signal" style={{ top: `${s.sig}%` }} />
              </>
            )}
          </div>
        ))}
      </div>

      <div className="hero-horizon">
        <div className="hero-horizon-ambient" />
        <div className="hero-horizon-body" />
        <div className="hero-horizon-center" />
      </div>
    </div>
  );
}
