// KRYEX PATCH: ?v=2 cache-bust query added to both import specifiers below
// (see README.md's "Deliberate patch" section) — needed so Electron's
// module cache actually picks up pixel-companion.js's halo patch instead
// of silently keeping a stale cached copy. Bump alongside any future edit
// to pixel-companion.js, same as every other asset in this app.
import { PremiumCodingCompanion } from "./pixel-companion.js?v=3";

export { PremiumCodingCompanion, CODING_STATES, ATTACHMENT_STATES, TECHNICAL_ACTIONS } from "./pixel-companion.js?v=3";

export const PREMIUM_COMPANION_EVENT = "premium-companion:set";

export function createPremiumCompanion(options = {}) {
  const target = options.target ?? document.body;
  const canvas = options.canvas ?? document.createElement("canvas");
  if (!options.canvas) {
    canvas.width = options.width ?? 960;
    canvas.height = options.height ?? 640;
    canvas.setAttribute("aria-label", options.label ?? "Premium coding companion");
    target.append(canvas);
  }

  const companion = new PremiumCodingCompanion(canvas, options);
  const eventTarget = options.eventTarget ?? globalThis;
  const onEvent = (event) => {
    const { state, activity, presence, size, width, height, background, swingSpeed, swingAmount, ropeLength, gripMode, gripSwapInterval, anchor, message, messageOptions, action, actionOptions, stopAction, clickAction, clickActionOptions, disturb } = event.detail ?? {};
    if (state) companion.setState(state, { activity, swingSpeed, swingAmount, ropeLength });
    else {
      if (activity !== undefined) companion.setActivity(activity);
      if (swingSpeed !== undefined) companion.setSwingSpeed(swingSpeed);
      if (swingAmount !== undefined) companion.setSwingAmount(swingAmount);
      if (ropeLength !== undefined) companion.setRopeLength(ropeLength);
    }
    if (presence !== undefined) companion.setPresence(presence);
    if (size !== undefined) companion.setSize(size);
    if (width !== undefined || height !== undefined) companion.resize(width ?? canvas.width, height ?? canvas.height);
    if (background !== undefined) companion.setBackground(background);
    if (gripMode !== undefined) companion.setGripMode(gripMode, gripSwapInterval);
    if (anchor !== undefined) companion.setAnchor(anchor);
    if (message !== undefined) companion.showMessage(message, messageOptions);
    if (action !== undefined) companion.playAction(action, actionOptions);
    if (stopAction) companion.stopAction();
    if (clickAction !== undefined) companion.setClickAction(clickAction, clickActionOptions);
    if (disturb) companion.disturb();
  };
  eventTarget.addEventListener(PREMIUM_COMPANION_EVENT, onEvent);
  companion.start();

  return {
    canvas,
    companion,
    setState: (state, stateOptions) => companion.setState(state, stateOptions),
    setActivity: (activity) => companion.setActivity(activity),
    setSwingSpeed: (speed) => companion.setSwingSpeed(speed),
    setSwingAmount: (amount) => companion.setSwingAmount(amount),
    setRopeLength: (length) => companion.setRopeLength(length),
    setPresence: (presence) => companion.setPresence(presence),
    setSize: (size) => companion.setSize(size),
    resize: (width, height) => companion.resize(width, height),
    setBackground: (background) => companion.setBackground(background),
    setAnchor: (anchor, anchorOptions) => companion.setAnchor(anchor, anchorOptions),
    attachTo: (element, anchorOptions) => companion.attachTo(element, anchorOptions),
    setGripMode: (mode, interval) => companion.setGripMode(mode, interval),
    showMessage: (text, messageOptions) => companion.showMessage(text, messageOptions),
    clearMessage: () => companion.clearMessage(),
    scheduleMessages: (messages, scheduleOptions) => companion.scheduleMessages(messages, scheduleOptions),
    clearMessageSchedule: () => companion.clearMessageSchedule(),
    playAction: (action, actionOptions) => companion.playAction(action, actionOptions),
    stopAction: (actionOptions) => companion.stopAction(actionOptions),
    setClickAction: (action, actionOptions) => companion.setClickAction(action, actionOptions),
    disturb: () => companion.disturb(),
    resetAttachment: () => companion.resetAttachment(),
    getState: () => companion.getSnapshot(),
    subscribe: (listener) => companion.subscribe(listener),
    destroy() {
      eventTarget.removeEventListener(PREMIUM_COMPANION_EVENT, onEvent);
      companion.destroy();
      if (!options.canvas) canvas.remove();
    }
  };
}

export function sendPremiumCompanionState(detail, target = globalThis) {
  target.dispatchEvent(new CustomEvent(PREMIUM_COMPANION_EVENT, { detail }));
}
