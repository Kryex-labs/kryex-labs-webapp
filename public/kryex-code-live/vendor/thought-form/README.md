# Thought Form Library

An organic halftone ring with a hollow center. The outline uses seeded multi-octave Perlin noise, so the limbs are irregular but stay coherent across every concentric ring.

## Use

```js
import { mountThoughtForm } from 'thought-form-library';
const form = mountThoughtForm(document.querySelector('#form'), { warp: 0.18 });
```

When an agent event arrives, the host can start or stop staggered thinking motion without coupling the library to a specific model or tool:

```js
form.setThinkingState({ active: true, intensity: 0.7 });
form.setThinkingState({ active: false });
```

## Agent-ready motion seam

The static renderer is intentionally deterministic. Future thinking/agent state can update `warp`, `rotation`, `dotRadius`, `opacity`, or `seed` through `mountThoughtForm(...).update(next)`. That keeps the visual identity stable while allowing motion to be driven by events later.

Run `npm run demo` to regenerate `demo.html`.

## Agent signal bus

```js
import { ThoughtFormSignalBus, THOUGHT_FORM_STATES } from 'thought-form-library';

const signals = new ThoughtFormSignalBus();
const disconnect = form.connect(signals);

// Agent-side receiver: accepts a state string or state payload.
signals.receive(THOUGHT_FORM_STATES.THINKING);
signals.receive({ state: THOUGHT_FORM_STATES.EDITING_CODE, intensity: 0.7 });
signals.receive('terminal-execution');

// Any host can also subscribe to state changes.
signals.on('state', ({ state }) => console.log('Thought Form state:', state));
```

Supported states: `idle`, `reading-code`, `searching`, `planning`, `thinking`, `deep-thinking` (or `thinking-more`), `editing-code`, `writing-file`, `terminal-execution`, `tool-execution`, `waiting-for-input`, and `error`.

In an active state, the visual adds slow reversible rotation, uneven local warp motion, and staggered per-dot size changes. The static Warp, Rotation, and Dot size controls remain the baseline that the motion returns to.
