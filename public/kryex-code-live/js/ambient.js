/* ═══════════════════════════════════════════════════════════════════════
   KRYEX CODE — Ambient state indicator (Settings > Avatar > Avatar style
   = "Ambient"). Thin wrapper around the vendored thought-form-library
   (prototype/vendor/thought-form/ — see its own NOTICE.md for provenance
   and the "do not hand-edit" rule) rather than a hand-rolled particle
   system: an earlier hand-built version approximated the target shape but
   never matched it (verified directly against a reference image — right
   idea, visibly less rich/structured than intended). This library IS the
   exact intended shape — confirmed by rendering its own demo — so this
   file's whole job is translating Kryex's existing state vocabulary into
   calls against its public API, not reimplementing the visual.

   DROP-IN INTERFACE: exposes the same minimal surface companion.js's
   mountInto() already expects from createPremiumCompanion() — `.canvas`,
   `.setState(name)`, `.playAction()`/`.stopAction()` (no-ops — the base
   motion IS the signal, no separate flourish layer), `.destroy()`. Zero
   changes needed anywhere else in companion.js.

   TWO THINGS ADDED ON TOP OF THE LIBRARY, NEITHER TOUCHING ITS SOURCE:
     - Work "heartbeat" + occasional spin: layered ONLY while a real
       state signal is active (thinking/tool/terminal/waiting — anything
       but idle), not at rest — idle stays genuinely still, matching the
       library's own static idle profile exactly. A plain CSS
       transform:scale pulse (collapses toward a point, springs back —
       see kx-ambient-heartbeat) plus a rare full rotation (kx-ambient-
       spin), both compositor-only, neither touching a single dot's real
       position — this is deliberately layered ON TOP of the library's
       own per-dot thinking motion, not a replacement for it.
     - Error/success impulses: the library has no built-in one-shot
       "reaction" state (only sustained thinking-intensity levels), so a
       brief scatter (error) / brief settle (success) is built here using
       its own documented "future motion" seam — `update({ warp,
       dotRadius })` — called across a short, bounded burst (not driven
       continuously; each update() call fully repositions every dot, so
       this is deliberately a rare, short-lived burst, never a per-frame
       loop).
   ═══════════════════════════════════════════════════════════════════════ */
import { mountThoughtForm, THOUGHT_FORM_STATES, thoughtFormDefaults } from '../vendor/thought-form/index.js?v=1';

// Translates companion.js's EXISTING state vocabulary (applyAgentEvent's
// stateForTool() output, plus 'waiting'/'idle') straight to this library's
// own state names — the only translation layer, so companion.js needs
// zero changes to drive either backend (see mountInto's branch there).
// 'error' and 'success' are handled separately, as impulses — see setState.
const STATE_MAP = {
  thinking: THOUGHT_FORM_STATES.THINKING,
  idle: THOUGHT_FORM_STATES.IDLE,
  reading: THOUGHT_FORM_STATES.READING_CODE,
  reviewing: THOUGHT_FORM_STATES.SEARCHING,
  coding: THOUGHT_FORM_STATES.EDITING_CODE,
  running: THOUGHT_FORM_STATES.TERMINAL_EXECUTION,
  waiting: THOUGHT_FORM_STATES.WAITING_FOR_INPUT,
};

// Motion keyframes injected once, globally, the first time any ambient
// field mounts — not per-instance, so N live fields never inject N copies.
//
// THE BUG THIS FIXES: the first heartbeat only ever bumped ABOVE scale(1)
// by a few percent — real feedback was "it should go fully small, like a
// dot, then bigger" — a genuine collapse-and-release, not a subtle bump.
// Redesigned as two beats (lub-dub): each one collapses toward near-zero
// scale (reads as "the whole field becomes a single point," the
// requested saturation case) before springing back out past 1 and
// settling, then a longer rest before the next cycle — much closer to
// an actual pulse than a wobble.
//
// "Circular dotation occasionally" — a slow full rotation, but RARE, not
// constant (a constantly-spinning glyph reads as a loading spinner,
// exactly what the vendored library's own README says this motion should
// never look like). Applied on a SEPARATE element from the heartbeat
// (see createAmbientField's spinWrapper/pulseWrapper split) so the two
// motions compose via nested transforms instead of fighting over the
// same CSS `animation` property on one element.
let ambientCssInjected = false;
function ensureAmbientCss() {
  if (ambientCssInjected) return;
  ambientCssInjected = true;
  const style = document.createElement('style');
  style.textContent = `
    @keyframes kx-ambient-heartbeat {
      0%   { transform: scale(1); }
      9%   { transform: scale(0.16); }
      20%  { transform: scale(1.07); }
      30%  { transform: scale(1); }
      40%  { transform: scale(0.3); }
      52%  { transform: scale(1.04); }
      62%  { transform: scale(1); }
      100% { transform: scale(1); }
    }
    @keyframes kx-ambient-spin {
      from { transform: rotate(0deg); }
      to   { transform: rotate(360deg); }
    }
  `;
  document.head.appendChild(style);
}

// ROUND 1 BUG (fixed, kept for history): scaling rings/dotsPerRing/
// dotRadius/holeRadius DOWN proportionally for the small live glyph broke
// on the library's small FIXED "+9" ring offset (see
// vendor/thought-form/index.js), which doesn't scale with size — at a
// small enough canvas the outermost ring's radius exceeded the canvas's
// own half-width and got clipped into a blocky/square silhouette.
//
// ROUND 2 BUG (fixed here): the naive fix — render EVERY size at the
// library's full 520 reference config and let CSS shrink the display
// size — traded that bug for a worse one. At a ~9x downscale (520 → 56),
// the individual dots (still their full 1.75px radius internally) pack
// so densely relative to the shrunk display that they blend into a
// smooth, nearly uniform ring — READS AS A PLAIN CIRCLE, exactly the
// complaint. Confirmed by direct A/B screenshots at several oversample
// ratios: a moderate ~5.5-6x oversample (not 9x) with dot size scaled
// DOWN to match keeps individual dots distinct and the irregular
// per-angle boundary actually visible, instead of smoothed away.
//
// Also: seed was `Math.random()`-generated per mount, i.e. pure luck
// whether a given mount looked characterful or landed on a flatter
// angular-noise region for that exact seed. Locked to the library's own
// demo seed (17021) — the one already proven, by direct comparison, to
// read well — so this never varies mount to mount again.
const SMALL_CONFIG = { threshold: 90, internalSize: 320, dotScale: 0.85, warp: 0.30 };
const LARGE_CONFIG  = { internalSize: 520, dotScale: 1,    warp: 0.18 };
const PROVEN_SEED = 17021;

function resolveDotColor(el) {
  el.style.color = 'var(--text-1, #f4f6fb)';
  return getComputedStyle(el).color;
}

function createAmbientField(target, opts = {}) {
  const cssSize = opts.size || 68;
  // Two nested elements, not one — a single element can only run ONE
  // `animation` shorthand cleanly; layering a scale pulse and an
  // occasional rotation as two separate keyframe animations on the SAME
  // element means whichever is listed last simply overwrites the other's
  // `transform` each frame instead of composing. Nested transforms
  // multiply naturally instead: `wrapper` owns the occasional spin,
  // `pulseWrapper` (its child) owns the heartbeat scale.
  const wrapper = document.createElement('span');
  wrapper.style.display = 'inline-block';
  wrapper.style.width = `${cssSize}px`;
  wrapper.style.height = `${cssSize}px`;
  wrapper.style.verticalAlign = 'middle';
  wrapper.style.transformOrigin = '50% 50%';
  target.appendChild(wrapper);

  const pulseWrapper = document.createElement('span');
  pulseWrapper.style.display = 'block';
  pulseWrapper.style.width = '100%';
  pulseWrapper.style.height = '100%';
  pulseWrapper.style.transformOrigin = '50% 50%';
  wrapper.appendChild(pulseWrapper);

  ensureAmbientCss();

  const cfg = cssSize <= SMALL_CONFIG.threshold ? SMALL_CONFIG : LARGE_CONFIG;
  const holeFrac = thoughtFormDefaults.holeRadius / thoughtFormDefaults.size;   // preserve the library's own hole-to-canvas proportion at whatever internal size we render at
  const dotFrac = thoughtFormDefaults.dotRadius / thoughtFormDefaults.size;
  const dotRadius = cfg.internalSize * dotFrac * cfg.dotScale;
  const baseWarp = cfg.warp;
  const dotColor = resolveDotColor(pulseWrapper);
  const form = mountThoughtForm(pulseWrapper, {
    size: cfg.internalSize,
    background: 'transparent',
    dot: dotColor,
    holeRadius: cfg.internalSize * holeFrac,
    dotRadius,
    warp: baseWarp,
    seed: PROVEN_SEED,
  });
  // THE BUG THIS FIXES: mountThoughtForm()'s returned instance does NOT
  // expose `.canvas` (unlike createPremiumCompanion()'s) — it builds the
  // canvas internally and appends it to the target element, but only
  // returns the motion-control methods. Read it back off `wrapper` (an
  // element THIS file owns and just handed to mountThoughtForm as its
  // target), not off `form` — verified directly: `form.canvas` throws
  // TypeError, this doesn't.
  const canvas = wrapper.querySelector('canvas');
  canvas.setAttribute('aria-label', 'Kryex agent');
  canvas.style.cursor = 'default';
  // Overrides mountThoughtForm's own `width:100%; height:auto` — that
  // 100% would resolve against `wrapper`'s box (already fixed to
  // `cssSize`px above), so this is belt-and-braces explicit rather than
  // relying on that chain of percentages resolving the way intended.
  canvas.style.width = `${cssSize}px`;
  canvas.style.height = `${cssSize}px`;

  // Live theme-switch support — cheap to just poll rather than wire an
  // explicit theme-change event: only calls update() (a real rebuild)
  // when the resolved color actually changed, not on every tick.
  let lastColor = dotColor;
  const colorTimer = setInterval(() => {
    const next = resolveDotColor(pulseWrapper);
    if (next !== lastColor) { lastColor = next; form.update({ dot: next }); }
  }, 1500);

  // THE BUG THIS FIXES: the heartbeat + occasional spin originally ran
  // WHILE IDLE (a "still feels alive at rest" idea) and stopped the
  // moment real work started. Direct correction: that's backwards — the
  // motion should read as "the agent is doing something" DURING actual
  // work (thinking/tool/terminal/waiting — anything the library's own
  // `receiveSignal` maps away from idle) and settle to genuinely still
  // the instant a turn actually finishes, not the other way around.
  // `setWorkMotion` is called with `mapped !== IDLE`, not `=== IDLE`, at
  // both call sites below — that inversion IS the fix.
  let workMotionOn = false;
  let spinInterval = null;
  function triggerSpinOnce() {
    // Remove-then-reflow-then-reapply so retriggering an animation that's
    // already finished actually restarts it — just re-adding the same
    // class name to an element that still has it (or ran it to
    // completion) is a no-op in CSS, it needs a real style recalculation
    // in between.
    wrapper.style.animation = 'none';
    void wrapper.offsetWidth;
    wrapper.style.animation = 'kx-ambient-spin 2.4s ease-in-out 1';
  }
  function setWorkMotion(on) {
    if (on === workMotionOn) return;
    workMotionOn = on;
    pulseWrapper.style.animation = on ? 'kx-ambient-heartbeat 2.1s ease-in-out infinite' : 'none';
    if (on) {
      // "Circular dotation... make that present more" — tighter interval
      // than an idle-only version would need: most tool calls don't run
      // long enough for a rare once-every-10-16s spin to ever actually
      // land inside them, so this fires sooner and more often specifically
      // because it only ever runs during real work now, not at rest.
      triggerSpinOnce();   // one right away — don't wait out the first interval before the very first sign of the "circular" motion shows up
      spinInterval = setInterval(triggerSpinOnce, 6000 + Math.random() * 4000);
    } else if (spinInterval) {
      clearInterval(spinInterval);
      spinInterval = null;
      wrapper.style.animation = 'none';
    }
  }

  // Approval gate — "stop the movement, right where it was, resume
  // instantly when the user acts (approve/deny/revise, doesn't matter
  // which)." Genuinely freezing on the current frame (not resetting to a
  // static base pose) needs the vendored library's own thinking loop
  // stopped WITHOUT its normal stopThinking() redraw — see
  // vendor/thought-form/NOTICE.md's documented pauseThinking()/
  // resumeThinking() patch. The CSS heartbeat/spin freeze the same way,
  // via animation-play-state (which holds the CURRENT computed frame,
  // unlike animation:none which resets to the unanimated base state) —
  // and the spin's own retrigger timer is stopped too, since it would
  // otherwise reassign `animation` outright every 6-10s regardless of
  // play-state and silently restart the spin out from under the pause.
  let paused = false;
  function pauseAll() {
    if (paused) return;
    paused = true;
    form.pauseThinking();
    if (spinInterval) { clearInterval(spinInterval); spinInterval = null; }
    wrapper.style.animationPlayState = 'paused';
    pulseWrapper.style.animationPlayState = 'paused';
  }
  function resumeAll() {
    if (!paused) return;
    paused = false;
    form.resumeThinking();
    wrapper.style.animationPlayState = 'running';
    pulseWrapper.style.animationPlayState = 'running';
    if (workMotionOn) spinInterval = setInterval(triggerSpinOnce, 6000 + Math.random() * 4000);
  }

  let impulseTimer = null;
  function clearImpulse() {
    if (impulseTimer) { clearInterval(impulseTimer); impulseTimer = null; }
  }
  // A brief, BOUNDED burst of update() calls — never a per-frame loop
  // (see the file header for why: each call fully repositions every dot).
  // Fast attack, slower release — same envelope shape as a real reaction,
  // not a metronome tick.
  function triggerImpulse(kind) {
    clearImpulse();
    const steps = 10, stepMs = 45, sign = kind === 'error' ? -1 : 1;
    let i = 0;
    impulseTimer = setInterval(() => {
      i++;
      const p = i / steps;
      const env = p < 0.3 ? p / 0.3 : Math.max(0, 1 - (p - 0.3) / 0.7);
      form.update({
        warp: baseWarp * (1 + sign * env * 0.9),
        dotRadius: dotRadius * (1 + sign * env * 0.35),
      });
      if (i >= steps) {
        clearImpulse();
        form.update({ warp: baseWarp, dotRadius });
      }
    }, stepMs);
  }

  return {
    canvas,
    // Same call shape applyAgentEvent already uses for the character
    // (`setState(name, opts)`) — `opts.gated` is new: companion.js sets
    // it specifically for an open approval gate, regardless of which
    // tool/state name accompanies it (the character re-uses that name to
    // pick which pose to hold; ambient ignores it entirely while gated —
    // "stop the movement, nothing should happen" means exactly that, not
    // "show a different frozen pose").
    setState(name, opts) {
      if (opts?.gated) { pauseAll(); return; }
      if (paused) resumeAll();   // any real, non-gated signal means the gate is over — resume immediately, whatever it turns out to be
      if (name === 'error' || name === 'success') {
        // The turn just ENDED — settling to idle, not starting work — so
        // this gets the one-shot reaction impulse (a real, deliberate
        // beat) but NOT the ongoing work motion. See setWorkMotion's own
        // comment: motion belongs to active work, not to "just finished."
        triggerImpulse(name);
        form.receiveSignal(THOUGHT_FORM_STATES.IDLE);
        setWorkMotion(false);
        return;
      }
      const mapped = STATE_MAP[name] || THOUGHT_FORM_STATES.IDLE;
      form.receiveSignal(mapped);
      setWorkMotion(mapped !== THOUGHT_FORM_STATES.IDLE);
    },
    // Companion.js's 'tool-done' path (a gate resolved WITHOUT a normal
    // follow-up setState call — e.g. a straight deny) calls this so the
    // freeze never outlives the gate it belonged to, even when nothing
    // else happens to re-signal a state right away. A no-op if nothing
    // was actually paused (character doesn't have this method at all —
    // companion.js calls it optional-chained).
    resumeMotion() { resumeAll(); },
    playAction() {},   // no separate flourish layer — see the file header
    stopAction() {},
    destroy() {
      clearImpulse();
      clearInterval(colorTimer);
      if (spinInterval) clearInterval(spinInterval);
      form.destroy();
      wrapper.remove();
    },
  };
}

window.__kryexAmbientField = { create: createAmbientField };
