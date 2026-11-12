# Vendored: thought-form-library v0.1.0

`index.js` and `agent-signals.js` are copied verbatim from
`C:\Users\deepa\Documents\Codex\2026-09-03\hey-x20\outputs\thought-form-library\src\`
(MIT-licensed, see the accompanying `README.md`) — dependency-free, ESM,
canvas-only, no build step, so it's checked in directly rather than pulled
through npm, same reasoning as `../companion/`'s own README.

`prototype/js/ambient.js` is a thin wrapper around this library's own
public API (`mountThoughtForm`, `THOUGHT_FORM_STATES`) — it drives the
library through the "future motion" seam its own README documents
(`update({ warp, rotation, dotRadius, opacity, seed })`) rather than
reaching into these files for almost everything it needs.

## Deliberate patch: `pauseThinking()` / `resumeThinking()`

The library ships exactly two ways to stop motion — `startThinking()`
(begin) and `stopThinking()` (end, which always finishes with a `draw()`
that redraws the STATIC base pose, discarding whatever was actually on
screen the instant it was called). An approval gate needs a third
behavior neither offers: freeze exactly on the current frame — no redraw,
no reset — then resume later exactly from there. Search `index.js` for
`KRYEX PATCH` — two small, purely additive methods on the
`mountThoughtForm()` return object; every existing method (`startThinking`,
`stopThinking`, `setThinkingState`, `receiveSignal`, `update`, `connect`,
`destroy`) is completely untouched, so an unrelated caller of this
package still sees the exact same behavior it always did.

**Do not hand-edit these two files** beyond this one documented patch.
If the upstream package updates, replace them wholesale, then re-apply
this patch and re-verify `prototype/js/ambient.js` (the only file that
imports from here) still matches this library's public API —
particularly `mountThoughtForm()`'s returned instance shape and
`THOUGHT_FORM_STATES`' state names, both directly relied on there.

Kryex-specific integration (state-vocabulary translation from
`companion.js`'s existing `stateForTool()` output, the work "heartbeat"
scale pulse + occasional spin, the success/error one-shot impulse, and
the approval-gate pause/resume built on the patch above) all lives in
`prototype/js/ambient.js` — this folder is the vendored upstream library
plus that one documented patch.
