const TAU = Math.PI * 2;

export { ThoughtFormSignalBus, THOUGHT_FORM_STATES, stateToMotion } from './agent-signals.js';

const defaults = {
  size: 520, background: '#211f20', dot: '#e9e4dc', holeRadius: 57,
  rings: 16, dotsPerRing: 34, dotRadius: 1.75, seed: 17021,
  warp: 0.18, rotation: -0.28, opacity: 0.94, motionIntensity: 1,
  ringShear: 0.018
};

function clamp(value, min, max) { return Math.max(min, Math.min(max, value)); }
function easeInOut(value) { return value * value * (3 - 2 * value); }

function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state += 0x6D2B79F5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

// Seeded 2D Perlin noise: all rings sample the same angular field, so the
// organic limbs align radially instead of becoming unrelated dot noise.
function createPerlin(seed) {
  const random = seededRandom(seed);
  const permutation = Array.from({ length: 256 }, (_, index) => index);
  for (let index = 255; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1));
    [permutation[index], permutation[other]] = [permutation[other], permutation[index]];
  }
  const table = new Uint16Array(512);
  for (let index = 0; index < 512; index += 1) table[index] = permutation[index & 255];
  const fade = value => value * value * value * (value * (value * 6 - 15) + 10);
  const lerp = (a, b, amount) => a + (b - a) * amount;
  const grad = (hash, x, y) => {
    switch (hash & 7) {
      case 0: return x + y; case 1: return -x + y; case 2: return x - y; case 3: return -x - y;
      case 4: return x; case 5: return -x; case 6: return y; default: return -y;
    }
  };
  return (x, y) => {
    const xi = Math.floor(x) & 255, yi = Math.floor(y) & 255;
    const xf = x - Math.floor(x), yf = y - Math.floor(y);
    const u = fade(xf), v = fade(yf);
    const aa = table[table[xi] + yi], ab = table[table[xi] + yi + 1];
    const ba = table[table[xi + 1] + yi], bb = table[table[xi + 1] + yi + 1];
    return lerp(lerp(grad(aa, xf, yf), grad(ba, xf - 1, yf), u), lerp(grad(ab, xf, yf - 1), grad(bb, xf - 1, yf - 1), u), v) * 0.707;
  };
}

function angularNoise(angle, noise, seed) {
  const x = Math.cos(angle), y = Math.sin(angle);
  // The broad octave defines only a handful of major limbs. The smaller
  // octave merely roughens their contours; it cannot create a second scallop.
  const n1 = noise(x * 1.15 + seed * 0.00011, y * 1.15 - seed * 0.00007);
  const n2 = noise(x * 3.10 - seed * 0.00017, y * 3.10 + seed * 0.00013);
  return n1 * 0.78 + n2 * 0.22;
}

export function createThoughtForm(userOptions = {}) {
  const opts = { ...defaults, ...userOptions };
  const center = opts.size / 2, random = seededRandom(opts.seed + 91), noise = createPerlin(opts.seed), dots = [];
  for (let ring = 0; ring < opts.rings; ring += 1) {
    const t = ring / Math.max(1, opts.rings - 1);
    const nominalRadius = opts.holeRadius + 9 + t * (opts.size * 0.285);
    const count = Math.round(opts.dotsPerRing + t * opts.dotsPerRing * 1.45);
    const offset = (ring % 2 ? 0.5 : 0) * TAU / count;
    for (let index = 0; index < count; index += 1) {
      const shapeAngle = (index / count) * TAU + offset;
      // This slight, progressive shear turns radial spokes into gentle arcs.
      const angle = shapeAngle + ring * opts.ringShear;
      const ringStrength = 0.20 + 0.80 * easeInOut(t);
      const radius = nominalRadius * (1 + angularNoise(shapeAngle, noise, opts.seed) * opts.warp * ringStrength * 2.25) + (random() - 0.5) * 1.5;
      const sizeFalloff = 1.22 - t * 0.70, sizeJitter = 0.88 + random() * 0.24;
      dots.push({
        x: Math.cos(angle) * radius, y: Math.sin(angle) * radius,
        unitX: Math.cos(angle), unitY: Math.sin(angle), angle, t,
        r: opts.dotRadius * sizeFalloff * sizeJitter,
        alpha: clamp(opts.opacity * (1 - t * 0.42), 0.18, 1),
        phase: random(), duration: 1.65 + random() * 1.8,
        angularDelay: angle / TAU * 0.72 + random() * 0.18,
        motionAmount: 0.72 + random() * 0.42,
        motionRate: 0.45 + random() * 0.85,
        warpPhase: random() * 32
      });
    }
  }
  return { opts, center, noise, dots };
}

export function renderThoughtForm(userOptions = {}) {
  const { opts, center, dots } = createThoughtForm(userOptions);
  const circles = dots.map(dot => `<circle cx="${(center + dot.x).toFixed(2)}" cy="${(center + dot.y).toFixed(2)}" r="${dot.r.toFixed(2)}" fill-opacity="${dot.alpha.toFixed(3)}"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${opts.size} ${opts.size}" width="${opts.size}" height="${opts.size}" role="img" aria-label="Organic dotted thought form"><rect width="100%" height="100%" fill="${opts.background}"/><g fill="${opts.dot}">${circles}</g><circle cx="${center}" cy="${center}" r="${opts.holeRadius}" fill="${opts.background}"/><circle cx="${center}" cy="${center}" r="${opts.holeRadius}" fill="none" stroke="${opts.dot}" stroke-opacity="0.78" stroke-width="1.2"/></svg>`;
}

export function mountThoughtForm(element, userOptions = {}) {
  if (!element) throw new Error('mountThoughtForm requires a DOM element.');
  let current = { ...userOptions }, model = createThoughtForm(current), thinking = false, thinkingStartedAt = 0, frame = 0;
  const canvas = document.createElement('canvas');
  canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', 'Organic halftone thought form');
  canvas.style.display = 'block'; canvas.style.width = '100%'; canvas.style.height = 'auto'; canvas.style.aspectRatio = '1';
  element.replaceChildren(canvas);
  const context = canvas.getContext('2d');
  function resize() {
    const density = window.devicePixelRatio || 1;
    canvas.width = model.opts.size * density; canvas.height = model.opts.size * density;
  }
  function draw(timestamp = 0) {
    const density = window.devicePixelRatio || 1, { opts, center, dots, noise } = model;
    context.setTransform(density, 0, 0, density, 0, 0);
    context.fillStyle = opts.background; context.fillRect(0, 0, opts.size, opts.size);
    let flicker = 0;
    if (thinking) {
      const seconds = (timestamp - thinkingStartedAt) / 1000;
      // A slow, low-amplitude drift: alive, but never loader-like.
      flicker = (noise(seconds * 0.029, 13.7) * 0.006 + noise(seconds * 0.009, 31.2) * 0.003) * opts.motionIntensity;
    }
    context.save(); context.translate(center, center); context.rotate(opts.rotation * TAU + flicker); context.fillStyle = opts.dot;
    for (const dot of dots) {
      let scale = 1, x = dot.x, y = dot.y;
      if (thinking) {
        const seconds = (timestamp - thinkingStartedAt) / 1000;
        const cycle = ((seconds / dot.duration) + dot.phase + dot.angularDelay) % 1;
        const eased = easeInOut(0.5 - 0.5 * Math.cos(cycle * TAU));
        scale += (dot.t > 0.48 ? 1 : -0.58) * eased * 0.52 * dot.motionAmount * opts.motionIntensity;
        // Each dot gets its own slow noise path, so the warp shifts in small,
        // unsynchronised patches instead of expanding as a single uniform ring.
        const localWarp = noise(seconds * (0.024 + dot.motionRate * 0.018) + dot.warpPhase, dot.angle * 1.7 + dot.t * 5.2);
        const radialOffset = localWarp * (1.2 + dot.t * 5.2) * opts.motionIntensity;
        x += dot.unitX * radialOffset;
        y += dot.unitY * radialOffset;
      }
      context.globalAlpha = dot.alpha; context.beginPath(); context.arc(x, y, Math.max(0.16, dot.r * scale), 0, TAU); context.fill();
    }
    context.globalAlpha = 1; context.fillStyle = opts.background; context.beginPath(); context.arc(0, 0, opts.holeRadius, 0, TAU); context.fill();
    context.strokeStyle = opts.dot; context.globalAlpha = 0.78; context.lineWidth = 1.2; context.beginPath(); context.arc(0, 0, opts.holeRadius, 0, TAU); context.stroke();
    context.restore(); context.globalAlpha = 1;
    if (thinking) frame = requestAnimationFrame(draw);
  }
  function rebuild() { model = createThoughtForm(current); resize(); if (!thinking) draw(); }
  resize(); draw();
  return {
    update(next = {}) { current = { ...current, ...next }; rebuild(); },
    startThinking(state = {}) { current = { ...current, motionIntensity: clamp(Number(state.intensity ?? current.motionIntensity ?? 1), 0, 1) }; if (thinking) return; thinking = true; thinkingStartedAt = performance.now(); frame = requestAnimationFrame(draw); },
    stopThinking() { thinking = false; cancelAnimationFrame(frame); draw(); },
    // KRYEX PATCH (see NOTICE.md) — stopThinking() always ends with a
    // draw() that redraws the STATIC base pose, discarding whatever was
    // actually on screen the instant it was called. An approval gate
    // needs a third state neither startThinking nor stopThinking offers:
    // freeze exactly on the current frame, no redraw, then pick back up
    // later. Purely additive — every existing method above is untouched.
    pauseThinking() { if (thinking) { thinking = false; cancelAnimationFrame(frame); } },
    resumeThinking() { if (!thinking) { thinking = true; frame = requestAnimationFrame(draw); } },
    setThinkingState(state = {}) { if (state.active === false) this.stopThinking(); else this.startThinking(state); },
    receiveSignal(signal) {
      const state = typeof signal === 'string' ? signal : signal?.state;
      const profiles = {
        idle: { active: false, intensity: 0 }, 'reading-code': { active: true, intensity: 0.22 },
        searching: { active: true, intensity: 0.36 }, planning: { active: true, intensity: 0.44 },
        thinking: { active: true, intensity: 0.56 }, 'deep-thinking': { active: true, intensity: 0.82 },
        'thinking-more': { active: true, intensity: 0.82 }, 'editing-code': { active: true, intensity: 0.64 },
        'writing-file': { active: true, intensity: 0.72 }, 'terminal-execution': { active: true, intensity: 0.78 },
        'tool-execution': { active: true, intensity: 0.62 }, 'waiting-for-input': { active: true, intensity: 0.14 },
        error: { active: true, intensity: 0.9 }
      };
      const profile = profiles[state];
      if (!profile) throw new Error(`Unknown Thought Form state: ${state}`);
      this.setThinkingState({ ...profile, ...(typeof signal === 'object' ? signal : {}) });
    },
    connect(signalBus) {
      if (!signalBus?.on) throw new Error('connect requires a ThoughtFormSignalBus-compatible emitter.');
      return signalBus.on('state', signal => this.receiveSignal(signal));
    },
    destroy() { thinking = false; cancelAnimationFrame(frame); canvas.remove(); }
  };
}

export const thoughtFormDefaults = Object.freeze({ ...defaults });
