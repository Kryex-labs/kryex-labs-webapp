# Vendored: premium-code-companion v0.5.2

`index.js` and `pixel-companion.js` are copied verbatim from
`coding-agent-0.5.2.zip` (see `../../../../symbiot and the agent  movemnt/coding agent 2d/`
in this project's parent folder) — dependency-free, canvas-only, no build
step needed, so it's checked in directly rather than pulled through npm.

**Do not hand-edit these two files** beyond the one deliberate patch below.
If the upstream package updates, replace them wholesale, then re-apply that
patch and re-verify `prototype/js/companion.js` (the only file that imports
from here) still matches its public API.

## Deliberate patch: `halo: false` option

`pixel-companion.js`'s `drawBackground()` draws a radial glow gradient on
every frame, unconditionally — it isn't gated by `background: "transparent"`
the way the flat fill is. Against Kryex's true-black theme that gradient
reads as a visible rounded box with its own background rather than a
transparent overlay, which is exactly what it looked like the first time
this shipped. Search both files for `KRYEX PATCH` — it's two small,
additive, backward-compatible changes: a new `halo` constructor option
(default `true`, so any other caller of this package is unaffected) and an
early return in `drawBackground()` when it's `false`. `companion.js` passes
`halo: false` for both Kryex mount points.

## Deliberate patch: `fallDrop` option

The click-to-disturb fall/reattach sequence (`getInteractionPose()`'s
"falling"/"waking"/"throwing"/"reattaching" branches) drops the character a
hardcoded `196` canvas-pixels — a constant, not proportional to canvas size.
That's a real constraint: the fall's landing depth in actual on-screen
pixels is `fallDrop × (CSS display size ÷ backing canvas size)`, and that
ratio also controls the character's apparent SIZE — so at a fixed size, a
taller canvas alone can never make the landing point reach further down the
real page; only this constant can. Kryex sets `fallDrop` much larger than
196 so the fall travels a real distance down the actual window while the
CSS/backing ratio (and therefore the character's on-screen size) stays the
one already tuned/approved. Default `196` preserves the original behavior
exactly for anyone else using this package unmodified. Search both files
for `KRYEX PATCH` — five literal `196`s in `getInteractionPose()` replaced
with `this.fallDrop`, plus the constructor option itself.

Kryex-specific integration (state mapping, mount points, event wiring) all
lives in `prototype/js/companion.js` — this folder is the vendored upstream
library plus these two documented patches.
