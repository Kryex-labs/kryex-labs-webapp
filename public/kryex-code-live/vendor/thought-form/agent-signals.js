export const THOUGHT_FORM_STATES = Object.freeze({
  IDLE: 'idle',
  READING_CODE: 'reading-code',
  SEARCHING: 'searching',
  PLANNING: 'planning',
  THINKING: 'thinking',
  DEEP_THINKING: 'deep-thinking',
  EDITING_CODE: 'editing-code',
  WRITING_FILE: 'writing-file',
  TERMINAL_EXECUTION: 'terminal-execution',
  TOOL_EXECUTION: 'tool-execution',
  WAITING_FOR_INPUT: 'waiting-for-input',
  ERROR: 'error'
});

const aliases = Object.freeze({
  'thinking-more': THOUGHT_FORM_STATES.DEEP_THINKING,
  'editing': THOUGHT_FORM_STATES.EDITING_CODE,
  'writing': THOUGHT_FORM_STATES.WRITING_FILE,
  'terminal': THOUGHT_FORM_STATES.TERMINAL_EXECUTION,
  'executing-tool': THOUGHT_FORM_STATES.TOOL_EXECUTION
});

export const stateToMotion = Object.freeze({
  [THOUGHT_FORM_STATES.IDLE]: { active: false, intensity: 0 },
  [THOUGHT_FORM_STATES.READING_CODE]: { active: true, intensity: 0.22 },
  [THOUGHT_FORM_STATES.SEARCHING]: { active: true, intensity: 0.36 },
  [THOUGHT_FORM_STATES.PLANNING]: { active: true, intensity: 0.44 },
  [THOUGHT_FORM_STATES.THINKING]: { active: true, intensity: 0.56 },
  [THOUGHT_FORM_STATES.DEEP_THINKING]: { active: true, intensity: 0.82 },
  [THOUGHT_FORM_STATES.EDITING_CODE]: { active: true, intensity: 0.64 },
  [THOUGHT_FORM_STATES.WRITING_FILE]: { active: true, intensity: 0.72 },
  [THOUGHT_FORM_STATES.TERMINAL_EXECUTION]: { active: true, intensity: 0.78 },
  [THOUGHT_FORM_STATES.TOOL_EXECUTION]: { active: true, intensity: 0.62 },
  [THOUGHT_FORM_STATES.WAITING_FOR_INPUT]: { active: true, intensity: 0.14 },
  [THOUGHT_FORM_STATES.ERROR]: { active: true, intensity: 0.9 }
});

export class ThoughtFormSignalBus {
  #listeners = new Map();

  on(event, listener) {
    const listeners = this.#listeners.get(event) ?? new Set();
    listeners.add(listener);
    this.#listeners.set(event, listeners);
    return () => this.off(event, listener);
  }

  once(event, listener) {
    const off = this.on(event, payload => { off(); listener(payload); });
    return off;
  }

  off(event, listener) { this.#listeners.get(event)?.delete(listener); }

  emit(event, payload = {}) {
    for (const listener of this.#listeners.get(event) ?? []) listener(payload);
  }

  receive(signal) {
    const rawState = typeof signal === 'string' ? signal : signal?.state;
    const state = aliases[rawState] ?? rawState;
    if (!stateToMotion[state]) throw new Error(`Unknown Thought Form state: ${rawState}`);
    const payload = typeof signal === 'string' ? { state } : { ...signal, state };
    this.emit('state', payload);
    this.emit(state, payload);
    return payload;
  }
}
