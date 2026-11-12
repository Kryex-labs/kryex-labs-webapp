const COLORS = {
  background: "#f7f9fc",
  ink: "#061329",
  navy: "#0a1d44",
  navyLight: "#173668",
  blue: "#075dff",
  blueLight: "#39b9ff",
  cyan: "#6de7ff",
  white: "#ffffff",
  silver: "#dfe8f3",
  shadow: "rgba(9, 28, 66, 0.15)"
};

export const CODING_STATES = [
  "idle", "thinking", "reading", "coding", "running", "testing",
  "reviewing", "waiting", "success", "error", "offline"
];

export const ATTACHMENT_STATES = [
  "hanging", "startled", "falling", "waking", "throwing", "reattaching"
];

export const TECHNICAL_ACTIONS = [
  "laptop", "present-code", "explain-chart", "find-bug", "build-feature"
];

const ACTION_DURATIONS = {
  laptop: 6,
  "present-code": 5.5,
  "explain-chart": 7,
  "find-bug": 6.5,
  "build-feature": 7
};

export class PremiumCodingCompanion {
  constructor(canvas, options = {}) {
    if (!(canvas instanceof HTMLCanvasElement)) {
      throw new TypeError("PremiumCodingCompanion needs a canvas element.");
    }
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.background = options.background ?? COLORS.background;
    this.state = options.state ?? "idle";
    this.activity = options.activity ?? null;
    this.presence = options.presence === "free" ? "free" : "hanging";
    this.attachment = this.presence === "free" ? "free" : "hanging";
    this.size = clamp(options.size ?? 1, 0.3, 2.2);
    // KRYEX PATCH (see prototype/vendor/companion/README.md): additive,
    // backward-compatible — original callers who never pass `halo` keep
    // the vendor's default glow exactly as shipped. Kryex sets `halo:
    // false` because the radial gradient in drawBackground() below fills
    // almost the entire canvas with a visible blue tint even with
    // background:"transparent", which reads as "a separate box with its
    // own background" against a true-black host UI instead of a
    // transparent overlay.
    this.halo = options.halo ?? true;
    // KRYEX PATCH (see README.md) — additive, backward-compatible: default
    // 196 preserves the vendor's original click-to-disturb fall distance
    // exactly for anyone else using this package unmodified. This is the
    // ONE real lever for how far that fall travels — see getInteractionPose()
    // below, which used the literal number 196 in five places (all
    // replaced with this.fallDrop). Kryex sets it much larger: the fall's
    // landing depth in real screen pixels is (this.fallDrop × the CSS-
    // display-size ÷ backing-canvas-size ratio) — a fixed ratio, needed to
    // keep the character's on-screen SIZE from changing, means a taller
    // canvas alone can't make the landing point reach any further down the
    // page; only this constant can.
    this.fallDrop = options.fallDrop ?? 196;
    this.showMount = options.showMount ?? true;
    this.anchor = options.anchor ?? null;
    this.anchorElement = options.anchorElement ?? null;
    this.gripMode = ["auto", "left", "right"].includes(options.gripMode) ? options.gripMode : "auto";
    this.gripSwapInterval = clamp(options.gripSwapInterval ?? 5, 1, 120);
    this.swingSpeed = clamp(options.swingSpeed ?? 0.72, 0, 3);
    this.swingAmount = clamp(options.swingAmount ?? 0.32, 0, 0.95);
    this.ropeLength = clamp(options.ropeLength ?? 112, 55, 210);
    this.time = 0;
    this.lastTime = performance.now();
    this.sequenceStart = 0;
    this.sequenceOffset = 0;
    this.fallGripSide = -1;
    this.message = null;
    this.messageUntil = 0;
    this.messageSchedule = null;
    this.action = null;
    this.actionStart = 0;
    this.actionDuration = 0;
    this.actionLoop = false;
    this.actionReturnState = this.state;
    this.clickAction = TECHNICAL_ACTIONS.includes(options.clickAction) ? options.clickAction : null;
    this.clickActionOptions = options.clickActionOptions ?? {};
    this.raf = 0;
    this.listeners = new Set();
    this.boundPointer = (event) => this.handlePointer(event);
    this.canvas.addEventListener("pointerdown", this.boundPointer);
    this.canvas.style.cursor = "pointer";
    this.syncDataset();
  }

  start() {
    if (this.raf) return this;
    this.lastTime = performance.now();
    const tick = (now) => {
      const delta = Math.min(50, now - this.lastTime) / 1000;
      this.lastTime = now;
      this.time += delta;
      this.updateInteraction();
      this.draw();
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
    return this;
  }

  stop() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  destroy() {
    this.stop();
    this.canvas.removeEventListener("pointerdown", this.boundPointer);
    this.listeners.clear();
  }

  setState(state, options = {}) {
    if (ATTACHMENT_STATES.includes(state)) {
      return state === "hanging" ? this.resetAttachment() : this.startAttachmentAt(state);
    }
    if (!CODING_STATES.includes(state)) throw new RangeError(`Unknown coding state: ${state}`);
    this.state = state;
    if (Object.hasOwn(options, "activity")) this.activity = options.activity || null;
    if (options.swingSpeed !== undefined) this.setSwingSpeed(options.swingSpeed, false);
    if (options.swingAmount !== undefined) this.setSwingAmount(options.swingAmount, false);
    if (options.ropeLength !== undefined) this.setRopeLength(options.ropeLength, false);
    return this.notify();
  }

  setActivity(activity) {
    this.activity = activity || null;
    return this.notify();
  }

  setPresence(presence) {
    if (!new Set(["free", "hanging"]).has(presence)) throw new RangeError(`Unknown presence: ${presence}`);
    this.presence = presence;
    this.attachment = presence === "free" ? "free" : "hanging";
    this.sequenceStart = 0;
    this.sequenceOffset = 0;
    return this.notify();
  }

  setSize(value) {
    this.size = clamp(value, 0.3, 2.2);
    return this.notify();
  }

  resize(width, height) {
    this.canvas.width = clamp(width, 160, 4096);
    this.canvas.height = clamp(height, 160, 4096);
    return this.notify();
  }

  setBackground(value) {
    this.background = value ?? "transparent";
    return this.notify();
  }

  setAnchor(anchor, options = {}) {
    this.anchor = anchor ?? null;
    if (Object.hasOwn(options, "showMount")) this.showMount = Boolean(options.showMount);
    return this.notify();
  }

  attachTo(element, options = {}) {
    this.anchorElement = element ?? null;
    if (Object.hasOwn(options, "showMount")) this.showMount = Boolean(options.showMount);
    return this.notify();
  }

  setGripMode(mode, interval = this.gripSwapInterval) {
    if (!new Set(["auto", "left", "right"]).has(mode)) throw new RangeError(`Unknown grip mode: ${mode}`);
    this.gripMode = mode;
    this.gripSwapInterval = clamp(interval, 1, 120);
    return this.notify();
  }

  showMessage(text, options = {}) {
    const duration = clamp(options.duration ?? 3500, 250, 60000) / 1000;
    this.message = String(text ?? "").slice(0, options.maxLength ?? 180);
    this.messageUntil = this.time + duration;
    return this.notify();
  }

  clearMessage() {
    this.message = null;
    this.messageUntil = 0;
    return this.notify();
  }

  scheduleMessages(messages, options = {}) {
    const items = [...messages].map(String).filter(Boolean);
    this.messageSchedule = items.length ? {
      items,
      interval: clamp(options.interval ?? 10000, 500, 3600000) / 1000,
      duration: clamp(options.duration ?? 3500, 250, 60000) / 1000,
      loop: options.loop !== false,
      index: 0,
      nextAt: this.time + clamp(options.startDelay ?? 0, 0, 3600000) / 1000
    } : null;
    return this.notify();
  }

  clearMessageSchedule() {
    this.messageSchedule = null;
    return this.clearMessage();
  }

  playAction(action, options = {}) {
    if (!TECHNICAL_ACTIONS.includes(action)) throw new RangeError(`Unknown technical action: ${action}`);
    if (this.action && options.interrupt === false) return this.getSnapshot();
    this.action = action;
    this.actionStart = this.time;
    this.actionDuration = clamp(options.duration ?? ACTION_DURATIONS[action] * 1000, 800, 120000) / 1000;
    this.actionLoop = Boolean(options.loop);
    this.actionReturnState = options.returnState ?? this.state;
    if (options.message) this.showMessage(options.message, { duration: this.actionDuration * 1000 });
    return this.notify();
  }

  setClickAction(action, options = {}) {
    if (action !== null && !TECHNICAL_ACTIONS.includes(action)) {
      throw new RangeError(`Unknown click action: ${action}`);
    }
    this.clickAction = action;
    this.clickActionOptions = options;
    return this.notify();
  }

  stopAction(options = {}) {
    const previous = this.action;
    this.action = null;
    this.actionStart = 0;
    this.actionDuration = 0;
    this.actionLoop = false;
    if (options.restoreState !== false && this.actionReturnState) this.state = this.actionReturnState;
    const snapshot = this.notify();
    if (previous) this.canvas.dispatchEvent(new CustomEvent("premium-companion-action-complete", { detail: { action: previous, snapshot } }));
    return snapshot;
  }

  setSwingSpeed(value, notify = true) {
    this.swingSpeed = clamp(value, 0, 3);
    return notify ? this.notify() : this.getSnapshot();
  }

  setSwingAmount(value, notify = true) {
    this.swingAmount = clamp(value, 0, 0.95);
    return notify ? this.notify() : this.getSnapshot();
  }

  setRopeLength(value, notify = true) {
    this.ropeLength = clamp(value, 55, 210);
    return notify ? this.notify() : this.getSnapshot();
  }

  disturb() {
    if (this.presence !== "hanging" || this.attachment !== "hanging") return this.getSnapshot();
    if (this.action) this.stopAction({ restoreState: false });
    this.sequenceStart = this.time;
    this.sequenceOffset = 0;
    this.fallGripSide = this.getGripPose().side;
    this.attachment = "startled";
    return this.notify();
  }

  startAttachmentAt(state) {
    const offsets = { startled: 0, falling: 0.22, waking: 1.02, throwing: 3.42, reattaching: 4.62 };
    this.sequenceStart = this.time;
    this.sequenceOffset = offsets[state];
    this.attachment = state;
    return this.notify();
  }

  resetAttachment() {
    this.attachment = "hanging";
    this.sequenceStart = 0;
    this.sequenceOffset = 0;
    return this.notify();
  }

  updateInteraction() {
    this.updateMessages();
    this.updateAction();
    if (this.presence === "free" || this.attachment === "hanging") return;
    const elapsed = this.time - this.sequenceStart + this.sequenceOffset;
    const next = elapsed < 0.22
      ? "startled"
      : elapsed < 1.02
        ? "falling"
        : elapsed < 3.42
          ? "waking"
          : elapsed < 4.62
            ? "throwing"
            : elapsed < 6.12
              ? "reattaching"
              : "hanging";
    if (next !== this.attachment) {
      this.attachment = next;
      if (next === "hanging") {
        this.sequenceStart = 0;
        this.sequenceOffset = 0;
      }
      this.notify();
    }
  }

  updateAction() {
    if (!this.action) return;
    const elapsed = this.time - this.actionStart;
    if (elapsed < this.actionDuration) return;
    if (this.actionLoop) this.actionStart = this.time;
    else this.stopAction();
  }

  updateMessages() {
    if (this.message && this.time >= this.messageUntil) {
      this.message = null;
      this.syncDataset();
    }
    const schedule = this.messageSchedule;
    if (!schedule || this.time < schedule.nextAt) return;
    this.message = schedule.items[schedule.index];
    this.messageUntil = this.time + schedule.duration;
    this.syncDataset();
    schedule.index += 1;
    if (schedule.index >= schedule.items.length) {
      if (schedule.loop) schedule.index = 0;
      else {
        this.messageSchedule = null;
        return;
      }
    }
    schedule.nextAt = this.time + schedule.interval;
  }

  handlePointer(event) {
    const rect = this.canvas.getBoundingClientRect();
    const x = (event.clientX - rect.left) * this.canvas.width / rect.width;
    const y = (event.clientY - rect.top) * this.canvas.height / rect.height;
    if (x > 245 && x < 715 && y > 42 && y < 590) {
      if (this.clickAction) this.playAction(this.clickAction, this.clickActionOptions);
      else this.disturb();
    }
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  getSnapshot() {
    return {
      state: this.state,
      activity: this.activity,
      attachment: this.attachment,
      presence: this.presence,
      size: this.size,
      background: this.background,
      gripMode: this.gripMode,
      gripSwapInterval: this.gripSwapInterval,
      message: this.message,
      action: this.action,
      actionProgress: this.getActionProgress(),
      clickAction: this.clickAction,
      swingSpeed: this.swingSpeed,
      swingAmount: this.swingAmount,
      ropeLength: this.ropeLength
    };
  }

  syncDataset() {
    this.canvas.dataset.companionState = this.state;
    this.canvas.dataset.companionActivity = this.activity ?? "";
    this.canvas.dataset.companionAttachment = this.attachment;
    this.canvas.dataset.companionPresence = this.presence;
    this.canvas.dataset.companionSize = String(this.size);
    this.canvas.dataset.companionGripMode = this.gripMode;
    this.canvas.dataset.companionMessage = this.message ?? "";
    this.canvas.dataset.companionAction = this.action ?? "";
    this.canvas.dataset.companionClickAction = this.clickAction ?? "";
    this.canvas.dataset.companionSwingSpeed = String(this.swingSpeed);
  }

  getActionProgress() {
    if (!this.action || !this.actionDuration) return 0;
    return clamp((this.time - this.actionStart) / this.actionDuration, 0, 1);
  }

  notify() {
    this.syncDataset();
    const snapshot = this.getSnapshot();
    for (const listener of this.listeners) listener(snapshot);
    this.canvas.dispatchEvent(new CustomEvent("premium-companion-state", { detail: snapshot }));
    return snapshot;
  }

  draw() {
    const { ctx, canvas } = this;
    ctx.imageSmoothingEnabled = true;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    this.drawBackground();

    if (this.presence === "free") this.drawFreeCharacter();
    else {
      if (this.showMount && !this.anchorElement && !this.anchor) this.drawMountBar();
      this.drawHangingCharacter();
    }
  }

  drawMountBar() {
    const { ctx, canvas } = this;
    ctx.save();
    ctx.shadowColor = "rgba(4, 21, 52, 0.18)";
    ctx.shadowBlur = 15;
    ctx.shadowOffsetY = 5;
    const bar = ctx.createLinearGradient(0, 42, 0, 92);
    bar.addColorStop(0, "#132a53");
    bar.addColorStop(1, COLORS.ink);
    ctx.fillStyle = bar;
    roundedRect(ctx, 160, 38, canvas.width - 320, 54, 16);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "rgba(255,255,255,0.16)";
    roundedRect(ctx, 178, 49, canvas.width - 356, 5, 3);
    ctx.fill();
    ctx.fillStyle = COLORS.blue;
    roundedRect(ctx, canvas.width / 2 - 36, 79, 72, 12, 6);
    ctx.fill();
    ctx.restore();
  }

  resolveAnchor() {
    const { canvas } = this;
    if (this.anchorElement?.getBoundingClientRect) {
      const canvasRect = canvas.getBoundingClientRect();
      const elementRect = this.anchorElement.getBoundingClientRect();
      return {
        x: (elementRect.left + elementRect.width / 2 - canvasRect.left) * canvas.width / canvasRect.width,
        y: (elementRect.bottom - canvasRect.top) * canvas.height / canvasRect.height
      };
    }
    if (typeof this.anchor === "function") {
      const resolved = this.anchor(this.getSnapshot());
      if (resolved) return { x: Number(resolved.x), y: Number(resolved.y) };
    }
    if (this.anchor && Number.isFinite(Number(this.anchor.x)) && Number.isFinite(Number(this.anchor.y))) {
      return { x: Number(this.anchor.x), y: Number(this.anchor.y) };
    }
    return { x: canvas.width / 2, y: 91 };
  }

  drawFreeCharacter() {
    const { ctx, canvas } = this;
    const scale = 0.67 * this.size;
    const running = this.getRunningMotion();
    const hover = Math.sin(this.time * 1.65) * 7 + running.y;
    const drift = Math.sin(this.time * 0.82) * 5;
    const center = { x: canvas.width / 2 + drift, y: canvas.height / 2 + 34 + hover };
    ctx.save();
    ctx.translate(center.x, center.y);
    ctx.rotate(Math.sin(this.time * 0.65) * 0.018 + running.rotation);
    ctx.scale(scale * running.scaleX, scale * running.scaleY);
    this.drawShadow();
    this.applyTechnicalBodyPose();
    this.drawKMark();
    this.drawArmPod(-1, this.state, { side: 0, previousSide: 0, swap: 1 });
    this.drawArmPod(1, this.state, { side: 0, previousSide: 0, swap: 1 });
    this.drawBody();
    this.drawVisor(this.state);
    this.drawTaskCore(this.state);
    this.drawTechnicalAction();
    ctx.restore();
    this.drawMessageBubble(center, scale);
  }

  getRunningMotion() {
    if (this.state !== "running" || this.action) {
      this.canvas.dataset.companionRunY = "0.00";
      return { y: 0, rotation: 0, scaleX: 1, scaleY: 1 };
    }
    const phase = (this.time * 1.75) % 1;
    const hop = Math.max(0, Math.sin(phase * Math.PI));
    const landing = Math.exp(-Math.pow((phase - 0.03) / 0.055, 2));
    const anticipation = Math.exp(-Math.pow((phase - 0.92) / 0.08, 2));
    const motion = {
      y: -hop * 64 + landing * 8 + anticipation * 5,
      rotation: Math.sin(phase * Math.PI * 2) * 0.055,
      scaleX: 1 + landing * 0.11 + anticipation * 0.07 - hop * 0.025,
      scaleY: 1 - landing * 0.12 - anticipation * 0.08 + hop * 0.045
    };
    this.canvas.dataset.companionRunY = motion.y.toFixed(2);
    return motion;
  }

  getInteractionPose() {
    const elapsed = this.sequenceStart ? this.time - this.sequenceStart + this.sequenceOffset : 0;
    const hangAngle = Math.sin(this.time * Math.PI * 2 * this.swingSpeed) * this.swingAmount;
    this.canvas.dataset.companionSwingAngle = hangAngle.toFixed(3);
    const grip = this.getGripPose();
    if (this.attachment === "hanging") {
      return { angle: hangAngle, drop: 0, expression: this.state, mode: "attached", ...grip };
    }
    if (this.attachment === "startled") {
      return { angle: Math.sin(elapsed * 42) * 0.12, drop: 0, expression: "fear", mode: "attached", side: this.fallGripSide, previousSide: -this.fallGripSide, swap: 1 };
    }
    if (this.attachment === "falling") {
      const progress = easeIn(clamp((elapsed - 0.22) / 0.8, 0, 1));
      return { angle: 0, drop: progress * this.fallDrop, rotation: Math.sin(progress * Math.PI) * 0.34, expression: progress < 0.66 ? "fear" : "sad", mode: "loose", progress, side: this.fallGripSide, previousSide: -this.fallGripSide, swap: 1 };
    }
    if (this.attachment === "waking") {
      const progress = clamp((elapsed - 1.02) / 2.4, 0, 1);
      const expression = progress < 0.46 ? "sleep" : progress < 0.72 ? "awake" : "sad";
      return { angle: 0, drop: this.fallDrop, rotation: (1 - progress) * 0.12, expression, mode: "loose", progress: 1, side: this.fallGripSide, previousSide: -this.fallGripSide, swap: 1 };
    }
    if (this.attachment === "throwing") {
      const progress = easeOut(clamp((elapsed - 3.42) / 1.2, 0, 1));
      return { angle: 0, drop: this.fallDrop, rotation: -this.fallGripSide * Math.sin(progress * Math.PI) * 0.13, expression: progress < 0.45 ? "effort" : "hope", mode: "throwing", progress, side: this.fallGripSide, previousSide: -this.fallGripSide, swap: 1 };
    }
    const progress = easeOut(clamp((elapsed - 4.62) / 1.5, 0, 1));
    return { angle: (1 - progress) * 0.06, drop: (1 - progress) * this.fallDrop, rotation: 0, expression: "relief", mode: "attached", reel: progress, side: this.fallGripSide, previousSide: -this.fallGripSide, swap: 1 };
  }

  getGripPose() {
    if (this.gripMode === "left" || this.gripMode === "right") {
      const side = this.gripMode === "left" ? -1 : 1;
      this.canvas.dataset.companionGrip = this.gripMode;
      return { side, previousSide: side, swap: 1 };
    }
    const cycle = this.time / this.gripSwapInterval;
    const index = Math.floor(cycle);
    const side = index % 2 === 0 ? -1 : 1;
    const previousSide = -side;
    const swap = smoothstep(0, 0.13, cycle - index);
    this.canvas.dataset.companionGrip = side < 0 ? "left" : "right";
    return { side, previousSide, swap };
  }

  drawHangingCharacter() {
    const { ctx, canvas } = this;
    const pose = this.getInteractionPose();
    const running = this.getRunningMotion();
    const anchor = this.resolveAnchor();
    const anchorX = anchor.x;
    const anchorY = anchor.y;
    const scale = 0.67 * this.size;
    const supportSide = pose.previousSide + (pose.side - pose.previousSide) * pose.swap;
    const handLocal = { x: supportSide * 250, y: -132 };
    const ropeReach = this.ropeLength + (pose.reel !== undefined ? (1 - pose.reel) * this.fallDrop : 0);
    const ropeEnd = {
      x: anchorX + Math.sin(pose.angle) * ropeReach,
      y: anchorY + Math.cos(pose.angle) * ropeReach
    };
    const baseRotation = -supportSide * 0.105 + (pose.rotation ?? 0) + running.rotation * 0.45;
    const rotatedHand = rotatePoint({ x: handLocal.x * scale, y: handLocal.y * scale }, baseRotation);
    let center = { x: ropeEnd.x - rotatedHand.x, y: ropeEnd.y - rotatedHand.y };

    if (pose.mode !== "attached") {
      center = {
        x: anchorX - this.fallGripSide * 34 + Math.sin((pose.progress ?? 1) * Math.PI) * 24,
        y: anchorY + this.ropeLength + 88 + pose.drop
      };
    }
    const currentHandLocal = { x: pose.side * 250, y: -132 };
    const currentHandWorldOffset = rotatePoint({ x: currentHandLocal.x * scale, y: currentHandLocal.y * scale }, baseRotation);
    const handWorld = { x: center.x + currentHandWorldOffset.x, y: center.y + currentHandWorldOffset.y };

    if (pose.mode === "attached") this.drawRopeBetween({ x: anchorX, y: anchorY }, handWorld, true);
    else if (pose.mode === "loose") this.drawLooseRope(handWorld, pose.progress ?? 1, pose.side);
    else this.drawThrownRope(handWorld, { x: anchorX, y: anchorY }, pose.progress, pose.side);

    ctx.save();
    ctx.translate(center.x, center.y);
    ctx.rotate(baseRotation);
    ctx.translate(0, running.y * 0.22);
    ctx.scale(scale * running.scaleX, scale * running.scaleY);
    this.drawShadow();
    this.applyTechnicalBodyPose();
    this.drawKMark();
    this.drawArmPod(-1, pose.expression, pose);
    this.drawArmPod(1, pose.expression, pose);
    this.drawBody();
    this.drawVisor(pose.expression);
    this.drawTaskCore(pose.expression);
    this.drawTechnicalAction();
    ctx.restore();
    this.drawMessageBubble(center, scale);
  }

  drawMessageBubble(center, scale) {
    if (!this.message) return;
    const { ctx, canvas } = this;
    ctx.save();
    ctx.font = "600 18px Inter, ui-sans-serif, system-ui, sans-serif";
    ctx.textBaseline = "middle";
    const maxWidth = Math.min(330, canvas.width - 48);
    const lines = wrapText(ctx, this.message, maxWidth - 36, 3);
    const width = Math.min(maxWidth, Math.max(150, ...lines.map((line) => ctx.measureText(line).width + 36)));
    const height = 28 + lines.length * 24;
    const characterHalf = 215 * scale;
    const preferRight = center.x + characterHalf + width + 22 < canvas.width;
    const x = preferRight
      ? center.x + characterHalf + 18
      : Math.max(16, center.x - characterHalf - width - 18);
    const y = clamp(center.y - height * 0.76, 18, canvas.height - height - 18);

    ctx.shadowColor = "rgba(7, 29, 67, 0.16)";
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 7;
    ctx.fillStyle = "rgba(255, 255, 255, 0.98)";
    roundedRect(ctx, x, y, width, height, 12);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.shadowColor = "rgba(0, 0, 0, 0)";
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
    ctx.strokeStyle = "rgba(30, 77, 142, 0.2)";
    ctx.lineWidth = 2;
    ctx.stroke();

    const tailX = preferRight ? x : x + width;
    const tailDirection = preferRight ? -1 : 1;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.moveTo(tailX, y + height * 0.58);
    ctx.lineTo(tailX + tailDirection * 18, y + height * 0.69);
    ctx.lineTo(tailX, y + height * 0.78);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = COLORS.navy;
    lines.forEach((line, index) => ctx.fillText(line, x + 18, y + 25 + index * 24));
    ctx.restore();
  }

  drawRopeBetween(start, end, hooked) {
    const { ctx } = this;
    ctx.save();
    ctx.strokeStyle = "#18345e";
    ctx.lineWidth = 7;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.quadraticCurveTo((start.x + end.x) / 2 + Math.sin(this.time * 2.2) * 6, (start.y + end.y) / 2, end.x, end.y);
    ctx.stroke();
    ctx.strokeStyle = "rgba(105, 185, 255, 0.55)";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = COLORS.blue;
    if (hooked) {
      ctx.beginPath();
      ctx.arc(end.x, end.y, 9, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  drawLooseRope(hand, progress, side) {
    const tail = {
      x: hand.x - side * (38 + progress * 20),
      y: hand.y - 82 + progress * 106
    };
    this.drawRopeBetween(hand, tail, false);
    const { ctx } = this;
    ctx.save();
    ctx.strokeStyle = "#18345e";
    ctx.lineWidth = 7;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(tail.x, tail.y);
    ctx.quadraticCurveTo(tail.x - side * 62, tail.y + 34, tail.x - side * 24, tail.y + 74);
    ctx.stroke();
    ctx.restore();
  }

  drawThrownRope(hand, hook, progress, side) {
    const tip = {
      x: hand.x + (hook.x - hand.x) * progress,
      y: hand.y + (hook.y - hand.y) * progress - Math.sin(progress * Math.PI) * 118
    };
    this.drawRopeBetween(hand, tip, false);
    const { ctx } = this;
    ctx.save();
    ctx.fillStyle = COLORS.blue;
    ctx.shadowColor = COLORS.blue;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(tip.x, tip.y, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawBackground() {
    const { ctx, canvas } = this;
    if (this.background !== "transparent") {
      ctx.fillStyle = this.background;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    // KRYEX PATCH — see the `this.halo` comment in the constructor above.
    if (!this.halo) return;
    const halo = ctx.createRadialGradient(
      canvas.width / 2,
      canvas.height / 2,
      20,
      canvas.width / 2,
      canvas.height / 2,
      330
    );
    halo.addColorStop(0, "rgba(65, 142, 255, 0.10)");
    halo.addColorStop(0.56, "rgba(49, 193, 255, 0.035)");
    halo.addColorStop(1, "rgba(255, 255, 255, 0)");
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  drawShadow() {
    const { ctx } = this;
    ctx.save();
    ctx.filter = "blur(20px)";
    ctx.fillStyle = COLORS.shadow;
    ctx.beginPath();
    ctx.ellipse(0, 236, 188, 24, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawKMark() {
    const { ctx } = this;
    ctx.save();
    ctx.translate(18, -171);

    ctx.shadowColor = "rgba(5, 25, 60, 0.18)";
    ctx.shadowBlur = 12;
    const wedge = ctx.createLinearGradient(16, -10, 80, -83);
    wedge.addColorStop(0, COLORS.ink);
    wedge.addColorStop(1, COLORS.navyLight);
    ctx.fillStyle = wedge;
    ctx.beginPath();
    ctx.moveTo(18, 4);
    ctx.lineTo(18, -28);
    ctx.lineTo(58, -72);
    ctx.lineTo(106, -20);
    ctx.lineTo(106, 4);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;

    const cut = ctx.createLinearGradient(-72, -137, 45, -32);
    cut.addColorStop(0, COLORS.blueLight);
    cut.addColorStop(0.32, COLORS.blue);
    cut.addColorStop(1, "#0641d4");
    ctx.fillStyle = cut;
    ctx.shadowColor = "rgba(7, 93, 255, 0.2)";
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.moveTo(-47, -24);
    ctx.lineTo(-47, -72);
    ctx.lineTo(0, -121);
    ctx.lineTo(73, -121);
    ctx.lineTo(-28, -24);
    ctx.closePath();
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.fillStyle = "rgba(255, 255, 255, 0.28)";
    ctx.beginPath();
    ctx.moveTo(-35, -68);
    ctx.lineTo(7, -111);
    ctx.lineTo(27, -111);
    ctx.lineTo(17, -101);
    ctx.lineTo(-35, -48);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  drawArmPod(side, expression = this.state, pose = {}) {
    const { ctx } = this;
    const previousWeight = side === pose.previousSide ? 1 - (pose.swap ?? 1) : 0;
    const currentWeight = side === pose.side ? (pose.swap ?? 1) : 0;
    const gripWeight = Math.max(previousWeight, currentWeight);
    const shoulder = { x: side * 182, y: -12 };
    let freeHand = {
      x: side * 245,
      y: expression === "fear" ? -92 : expression === "sad" || expression === "sleep" ? 70 : 24
    };
    const laptopPose = this.getLaptopPerformancePose();
    if (laptopPose && gripWeight < 0.5) {
      const keyBeat = Math.sin(this.time * 18 + (side < 0 ? 0 : Math.PI));
      const typingHand = { x: side * (68 + keyBeat * 12), y: 176 + Math.max(0, keyBeat) * 8 };
      const presentingHand = { x: side * 137, y: 157 };
      freeHand = mixPoint(typingHand, presentingHand, laptopPose.present);
    }
    const gripHand = { x: side * 250, y: -132 };
    const hand = mixPoint(freeHand, gripHand, gripWeight);
    const dx = hand.x - shoulder.x;
    const dy = hand.y - shoulder.y;
    const distance = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);

    ctx.save();
    ctx.translate(shoulder.x, shoulder.y);
    ctx.rotate(angle);

    ctx.shadowColor = "rgba(9, 43, 100, 0.18)";
    ctx.shadowBlur = 14;
    const arm = ctx.createLinearGradient(0, -32, distance, 32);
    arm.addColorStop(0, COLORS.navyLight);
    arm.addColorStop(1, COLORS.ink);
    ctx.fillStyle = arm;
    roundedRect(ctx, -12, -31, distance + 24, 62, 30);
    ctx.fill();
    ctx.shadowBlur = 0;

    const cuff = ctx.createLinearGradient(distance - 43, -30, distance - 22, 30);
    cuff.addColorStop(0, COLORS.blueLight);
    cuff.addColorStop(0.5, COLORS.blue);
    cuff.addColorStop(1, "#063fc2");
    ctx.fillStyle = cuff;
    roundedRect(ctx, distance - 44, -31, 18, 62, 8);
    ctx.fill();

    ctx.fillStyle = "rgba(255, 255, 255, 0.18)";
    roundedRect(ctx, distance - 20, -21, 23, 7, 4);
    ctx.fill();

    ctx.fillStyle = COLORS.cyan;
    ctx.shadowColor = COLORS.cyan;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(distance + 1, 0, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawBody() {
    const { ctx } = this;
    ctx.save();
    ctx.shadowColor = "rgba(5, 27, 68, 0.22)";
    ctx.shadowBlur = 28;
    ctx.shadowOffsetY = 15;

    const shell = ctx.createLinearGradient(-160, -180, 150, 210);
    shell.addColorStop(0, "#17386e");
    shell.addColorStop(0.36, COLORS.navy);
    shell.addColorStop(1, COLORS.ink);
    ctx.fillStyle = shell;
    shieldPath(ctx);
    ctx.fill();
    ctx.restore();

    ctx.save();
    shieldPath(ctx);
    ctx.clip();

    const blueEdge = ctx.createRadialGradient(-165, -120, 0, -165, -120, 235);
    blueEdge.addColorStop(0, "rgba(43, 126, 255, 0.42)");
    blueEdge.addColorStop(0.55, "rgba(7, 93, 255, 0.09)");
    blueEdge.addColorStop(1, "rgba(7, 93, 255, 0)");
    ctx.fillStyle = blueEdge;
    ctx.fillRect(-250, -260, 500, 520);

    const lower = ctx.createLinearGradient(0, 55, 0, 235);
    lower.addColorStop(0, "rgba(1, 9, 24, 0)");
    lower.addColorStop(1, "rgba(0, 5, 17, 0.6)");
    ctx.fillStyle = lower;
    ctx.fillRect(-250, 45, 500, 210);
    ctx.restore();

    ctx.strokeStyle = "rgba(116, 180, 255, 0.22)";
    ctx.lineWidth = 3;
    shieldPath(ctx);
    ctx.stroke();

    ctx.fillStyle = COLORS.blue;
    ctx.beginPath();
    ctx.moveTo(-176, 91);
    ctx.lineTo(-153, 106);
    ctx.lineTo(-166, 123);
    ctx.lineTo(-188, 106);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = "rgba(255, 255, 255, 0.16)";
    ctx.lineWidth = 8;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-124, -137);
    ctx.quadraticCurveTo(-61, -179, 33, -165);
    ctx.stroke();
  }

  drawVisor(expression = this.state) {
    const { ctx } = this;
    ctx.save();
    ctx.translate(-5, -36);

    ctx.shadowColor = "rgba(0, 102, 255, 0.42)";
    ctx.shadowBlur = 22;
    const rim = ctx.createLinearGradient(-122, -105, 130, 116);
    rim.addColorStop(0, COLORS.blue);
    rim.addColorStop(0.32, COLORS.blueLight);
    rim.addColorStop(0.58, COLORS.silver);
    rim.addColorStop(1, "#0b51df");
    ctx.fillStyle = rim;
    ctx.beginPath();
    ctx.ellipse(0, 0, 137, 124, -0.05, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    const glass = ctx.createRadialGradient(-52, -58, 10, 0, 10, 140);
    glass.addColorStop(0, "#244879");
    glass.addColorStop(0.28, COLORS.navy);
    glass.addColorStop(0.76, "#050d1d");
    glass.addColorStop(1, "#020712");
    ctx.fillStyle = glass;
    ctx.beginPath();
    ctx.ellipse(0, 0, 123, 110, -0.05, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "rgba(157, 220, 255, 0.36)";
    ctx.lineWidth = 2;
    ctx.stroke();

    const shine = ctx.createLinearGradient(-105, -89, -40, -21);
    shine.addColorStop(0, "rgba(255, 255, 255, 0.78)");
    shine.addColorStop(1, "rgba(255, 255, 255, 0)");
    ctx.strokeStyle = shine;
    ctx.lineWidth = 11;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-98, -39);
    ctx.quadraticCurveTo(-87, -72, -55, -86);
    ctx.stroke();

    const eyePose = this.getEyePose(expression);
    this.drawEye(-47 + eyePose.x, 7 + eyePose.y, eyePose, -1);
    this.drawEye(47 + eyePose.x, 7 + eyePose.y, eyePose, 1);
    this.drawMouth(expression);
    ctx.restore();
  }

  getEyePose(expression) {
    const blinkWave = (this.time + 0.4) % 4.6;
    const blink = blinkWave > 4.36 ? Math.max(0.08, Math.abs(blinkWave - 4.48) / 0.12) : 1;
    this.canvas.dataset.companionBlink = blink.toFixed(2);
    const pose = { x: 0, y: 0, width: 22, height: 60 * blink, tilt: 0 };
    const laptopPose = this.getLaptopPerformancePose();
    if (laptopPose) {
      pose.y = laptopPose.bow * 18 - laptopPose.present * 7;
      pose.x = Math.sin(this.time * 11) * 3 * laptopPose.typing;
      pose.height = (48 - laptopPose.bow * 11 + laptopPose.present * 8) * blink;
      pose.width = 24 + laptopPose.present * 3;
      return pose;
    }
    if (["thinking", "coding"].includes(expression)) {
      pose.x = Math.sin(this.time * 2.6) * 7;
      pose.height = 42 * blink;
      pose.width = 29;
      pose.tilt = 0.13;
    } else if (["reading", "reviewing", "testing"].includes(expression)) {
      pose.x = Math.sin(this.time * 1.8) * 14;
      pose.height = 52 * blink;
    } else if (expression === "running") {
      pose.x = Math.sin(this.time * 7) * 5;
      pose.height = 48 * blink;
    } else if (expression === "waiting") {
      pose.y = 9;
      pose.height = 44 * blink;
    } else if (["success", "relief"].includes(expression)) {
      pose.y = -5;
      pose.height = 48 * blink;
      pose.tilt = -0.08;
    } else if (["error", "fear", "sad"].includes(expression)) {
      pose.y = expression === "fear" ? -8 : 2;
      pose.width = expression === "fear" ? 32 : 29;
      pose.height = expression === "fear" ? 72 : expression === "sad" ? 35 : 38;
      pose.tilt = expression === "sad" ? 0.12 : 0;
    } else if (expression === "sleep") {
      pose.height = 7;
      pose.width = 45;
      pose.y = 8;
    } else if (expression === "awake") {
      pose.height = 38 + Math.sin(this.time * 8) * 8;
      pose.width = 25;
    } else if (expression === "effort") {
      pose.height = 34;
      pose.width = 31;
      pose.tilt = 0.18;
    } else if (expression === "hope") {
      pose.y = -5;
      pose.height = 50;
      pose.width = 25;
    } else if (expression === "offline") {
      pose.height = 8;
      pose.width = 34;
    }
    return pose;
  }

  drawEye(x, y, pose, side) {
    const { ctx } = this;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(pose.tilt * side);
    ctx.shadowColor = COLORS.cyan;
    ctx.shadowBlur = 13;
    const eye = ctx.createLinearGradient(0, -pose.height / 2, 0, pose.height / 2);
    eye.addColorStop(0, COLORS.white);
    eye.addColorStop(1, COLORS.cyan);
    ctx.fillStyle = eye;
    roundedRect(ctx, -pose.width / 2, -pose.height / 2, pose.width, pose.height, Math.min(11, pose.height / 2));
    ctx.fill();
    ctx.restore();
  }

  drawMouth(expression) {
    const { ctx } = this;
    if (!new Set(["fear", "success", "error", "relief", "sleep", "sad", "effort", "hope"]).has(expression)) return;
    ctx.save();
    ctx.translate(0, 58);
    ctx.strokeStyle = COLORS.cyan;
    ctx.fillStyle = "rgba(3, 14, 32, 0.94)";
    ctx.shadowColor = COLORS.cyan;
    ctx.shadowBlur = 9;
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    if (expression === "fear") {
      ctx.beginPath();
      ctx.ellipse(0, 0, 22, 29, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (expression === "success" || expression === "relief") {
      ctx.beginPath();
      ctx.moveTo(-24, -5);
      ctx.quadraticCurveTo(0, 18, 24, -5);
      ctx.stroke();
    } else if (expression === "error" || expression === "sad") {
      ctx.beginPath();
      ctx.moveTo(-22, 8);
      ctx.quadraticCurveTo(0, -10, 22, 8);
      ctx.stroke();
    } else if (expression === "effort") {
      ctx.beginPath();
      ctx.moveTo(-19, 2);
      ctx.lineTo(19, -2);
      ctx.stroke();
    } else if (expression === "hope") {
      ctx.beginPath();
      ctx.moveTo(-17, 0);
      ctx.quadraticCurveTo(0, 8, 17, 0);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(-16, 0);
      ctx.lineTo(16, 0);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawTechnicalAction() {
    if (!this.action) return;
    const progress = this.getActionProgress();
    if (this.action === "laptop") this.drawLaptopAction(progress, false);
    else if (this.action === "present-code") this.drawLaptopAction(progress, true);
    else if (this.action === "explain-chart") this.drawChartAction(progress);
    else if (this.action === "find-bug") this.drawBugAction(progress);
    else if (this.action === "build-feature") this.drawFeatureAction(progress);
  }

  getLaptopPerformancePose() {
    if (this.action !== "laptop" && this.action !== "present-code") return null;
    const progress = this.getActionProgress();
    if (this.action === "present-code") {
      return { bow: 0, typing: 0, turn: 1, present: smoothstep(0.04, 0.22, progress) };
    }
    const enter = smoothstep(0.04, 0.16, progress);
    const present = smoothstep(0.58, 0.78, progress);
    return {
      bow: enter * (1 - present),
      typing: smoothstep(0.14, 0.24, progress) * (1 - smoothstep(0.53, 0.61, progress)),
      turn: smoothstep(0.58, 0.76, progress),
      present
    };
  }

  applyTechnicalBodyPose() {
    const pose = this.getLaptopPerformancePose();
    if (!pose) return;
    const typingRock = Math.sin(this.time * 8) * 0.012 * pose.typing;
    this.ctx.translate(pose.present * -4, pose.bow * 19 - pose.present * 10);
    this.ctx.rotate(pose.bow * 0.075 + typingRock - pose.present * 0.025);
    this.ctx.scale(1 + pose.present * 0.025, 1 - pose.bow * 0.035 + pose.present * 0.025);
  }

  drawLaptopAction(progress, present) {
    const { ctx } = this;
    const performance = this.getLaptopPerformancePose();
    const open = smoothstep(0.02, 0.18, progress);
    const turn = performance?.turn ?? 0;
    const presentation = performance?.present ?? 0;
    ctx.save();
    ctx.translate(0, 166 - presentation * 39);
    ctx.rotate(-presentation * 0.025);
    ctx.scale(1 + presentation * 0.18, 1 + presentation * 0.18);

    ctx.fillStyle = "#061229";
    roundedRect(ctx, -126, 24, 252, 24, 12);
    ctx.fill();
    ctx.fillStyle = COLORS.blue;
    roundedRect(ctx, -93, 29, 186, 5, 3);
    ctx.fill();

    ctx.save();
    ctx.translate(0, 25);
    ctx.scale(1, Math.max(0.05, open));
    const flipScale = present ? 1 : Math.max(0.08, Math.abs(Math.cos(turn * Math.PI)));
    const facingDeveloper = present || turn >= 0.5;
    ctx.scale(flipScale, 1);
    const screen = ctx.createLinearGradient(-105, -142, 105, 0);
    screen.addColorStop(0, "#17386e");
    screen.addColorStop(1, COLORS.ink);
    ctx.fillStyle = screen;
    roundedRect(ctx, -116, -150, 232, 150, 14);
    ctx.fill();
    ctx.strokeStyle = "rgba(86, 187, 255, 0.65)";
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.fillStyle = facingDeveloper ? "#081a33" : "#0b2148";
    roundedRect(ctx, -99, -130, 198, 111, 8);
    ctx.fill();
    const codeAlpha = facingDeveloper ? (present ? smoothstep(0.12, 0.3, progress) : smoothstep(0.64, 0.8, progress)) : 0;
    ctx.globalAlpha = codeAlpha;
    const lines = [74, 118, 89, 136, 66];
    lines.forEach((width, index) => {
      ctx.fillStyle = index % 2 ? COLORS.cyan : COLORS.blue;
      roundedRect(ctx, -79, -108 + index * 17, width, 5, 3);
      ctx.fill();
    });
    ctx.globalAlpha = 1;

    if (!facingDeveloper) {
      ctx.strokeStyle = "rgba(109, 231, 255, 0.68)";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(-22, -79);
      ctx.lineTo(0, -101);
      ctx.lineTo(22, -79);
      ctx.lineTo(0, -57);
      ctx.closePath();
      ctx.stroke();
    }

    if (present && presentation > 0.35) {
      ctx.shadowColor = COLORS.cyan;
      ctx.shadowBlur = 10;
      ctx.fillStyle = COLORS.white;
      ctx.font = "700 44px Inter, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("?", 66, -50);
      ctx.textAlign = "start";
      ctx.shadowBlur = 0;
    }
    ctx.restore();

    if (!present && performance?.typing > 0.05) {
      const pulse = (Math.sin(this.time * 13) + 1) / 2;
      ctx.fillStyle = `rgba(109, 231, 255, ${(0.35 + pulse * 0.65) * performance.typing})`;
      for (let index = 0; index < 5; index += 1) {
        roundedRect(ctx, -72 + index * 30, 30, 18, 7, 3);
        ctx.fill();
      }
    }
    this.drawLaptopHands(performance);
    ctx.restore();
  }

  drawLaptopHands(performance) {
    if (!performance) return;
    const { ctx } = this;
    const visible = Math.max(performance.typing, performance.present);
    if (visible < 0.02) return;
    ctx.save();
    ctx.globalAlpha = visible;
    [-1, 1].forEach((side) => {
      const tap = Math.max(0, Math.sin(this.time * 18 + (side < 0 ? 0 : Math.PI)));
      const typingX = side * 58 + Math.sin(this.time * 9 + side) * 9;
      const typingY = 13 + tap * 9;
      const x = typingX + (side * 119 - typingX) * performance.present;
      const y = typingY + (2 - typingY) * performance.present;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(side * (-0.12 + performance.present * 0.22));
      const hand = ctx.createLinearGradient(-20, -13, 20, 13);
      hand.addColorStop(0, COLORS.navyLight);
      hand.addColorStop(1, COLORS.ink);
      ctx.fillStyle = hand;
      ctx.shadowColor = "rgba(6, 35, 81, 0.28)";
      ctx.shadowBlur = 8;
      roundedRect(ctx, -22, -13, 44, 26, 13);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = COLORS.cyan;
      ctx.beginPath();
      ctx.arc(side * 12, 0, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });
    ctx.restore();
  }

  drawChartAction(progress) {
    const { ctx } = this;
    const reveal = smoothstep(0.05, 0.24, progress);
    ctx.save();
    ctx.translate(224, -40);
    ctx.scale(reveal, reveal);
    ctx.fillStyle = COLORS.white;
    roundedRect(ctx, -18, -128, 222, 214, 13);
    ctx.fill();
    ctx.strokeStyle = "#bfd0e6";
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.strokeStyle = "#7890ad";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(11, 54);
    ctx.lineTo(11, -94);
    ctx.moveTo(11, 54);
    ctx.lineTo(174, 54);
    ctx.stroke();
    const bars = [58, 94, 126, 156];
    bars.forEach((height, index) => {
      const build = smoothstep(0.22 + index * 0.08, 0.48 + index * 0.08, progress);
      ctx.fillStyle = index === 3 ? COLORS.cyan : COLORS.blue;
      roundedRect(ctx, 29 + index * 36, 51 - height * build, 23, height * build, 5);
      ctx.fill();
    });
    const point = 0.5 + Math.sin(this.time * 2.6) * 0.42;
    ctx.strokeStyle = COLORS.navy;
    ctx.lineWidth = 7;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-74, 92);
    ctx.lineTo(29 + point * 125, 8 - point * 86);
    ctx.stroke();
    ctx.fillStyle = COLORS.blue;
    ctx.beginPath();
    ctx.arc(29 + point * 125, 8 - point * 86, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawBugAction(progress) {
    const { ctx } = this;
    const scan = (Math.sin(this.time * 2.8) + 1) / 2;
    const found = progress > 0.58;
    ctx.save();
    ctx.translate(205, 55);
    ctx.strokeStyle = found ? "#ff5574" : COLORS.blue;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(0, 0, 55, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-38, 40);
    ctx.lineTo(-91, 96);
    ctx.stroke();
    ctx.fillStyle = found ? "#ff5574" : COLORS.navy;
    ctx.beginPath();
    ctx.ellipse(0, 5, 22, 29, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = COLORS.cyan;
    ctx.lineWidth = 4;
    [-1, 1].forEach((side) => {
      ctx.beginPath();
      ctx.moveTo(side * 15, -12);
      ctx.lineTo(side * 34, -29);
      ctx.moveTo(side * 19, 2);
      ctx.lineTo(side * 41, 1);
      ctx.moveTo(side * 15, 18);
      ctx.lineTo(side * 35, 34);
      ctx.stroke();
    });
    ctx.globalAlpha = 0.24;
    ctx.fillStyle = COLORS.cyan;
    ctx.fillRect(-48 + scan * 95, -50, 7, 100);
    ctx.globalAlpha = 1;
    if (found) {
      ctx.fillStyle = "#ff5574";
      ctx.font = "800 34px Inter, sans-serif";
      ctx.fillText("!", 64, -37);
    }
    ctx.restore();
  }

  drawFeatureAction(progress) {
    const { ctx } = this;
    const targets = [
      { x: -92, y: 126 }, { x: -30, y: 126 }, { x: 32, y: 126 },
      { x: -61, y: 184 }, { x: 1, y: 184 }, { x: 63, y: 184 }
    ];
    ctx.save();
    targets.forEach((target, index) => {
      const appear = smoothstep(index * 0.08, index * 0.08 + 0.28, progress);
      const originX = index % 2 ? 230 : -230;
      const originY = -80 + index * 18;
      const x = originX + (target.x - originX) * easeOut(appear);
      const y = originY + (target.y - originY) * easeOut(appear);
      ctx.shadowColor = index === targets.length - 1 ? COLORS.cyan : COLORS.blue;
      ctx.shadowBlur = 12 * appear;
      ctx.fillStyle = index === targets.length - 1 ? COLORS.cyan : COLORS.blue;
      roundedRect(ctx, x, y, 52, 45, 8);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = "rgba(255,255,255,0.5)";
      ctx.lineWidth = 3;
      ctx.stroke();
    });
    if (progress > 0.75) {
      ctx.strokeStyle = COLORS.cyan;
      ctx.lineWidth = 6;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-27, 166);
      ctx.lineTo(-5, 188);
      ctx.lineTo(39, 143);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawTaskCore(expression = this.state) {
    const { ctx } = this;
    ctx.save();
    ctx.translate(0, 153);

    ctx.fillStyle = "rgba(0, 8, 25, 0.82)";
    roundedRect(ctx, -48, -20, 96, 42, 21);
    ctx.fill();
    ctx.strokeStyle = "rgba(74, 145, 255, 0.32)";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.shadowColor = COLORS.cyan;
    ctx.shadowBlur = 14;
    ctx.fillStyle = expression === "error" || expression === "fear" ? "#ff5574" : COLORS.cyan;
    ctx.beginPath();
    ctx.arc(0, 1, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = COLORS.blue;
    ctx.beginPath();
    ctx.arc(-25, 1, 4, 0, Math.PI * 2);
    ctx.arc(25, 1, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

export const PixelCompanion = PremiumCodingCompanion;

function shieldPath(ctx) {
  ctx.beginPath();
  ctx.moveTo(-116, -175);
  ctx.bezierCurveTo(-184, -164, -216, -111, -210, -43);
  ctx.lineTo(-192, 83);
  ctx.bezierCurveTo(-184, 135, -143, 169, -83, 181);
  ctx.lineTo(-23, 218);
  ctx.quadraticCurveTo(0, 233, 24, 218);
  ctx.lineTo(84, 181);
  ctx.bezierCurveTo(145, 168, 185, 134, 193, 83);
  ctx.lineTo(211, -43);
  ctx.bezierCurveTo(218, -111, 184, -164, 116, -175);
  ctx.quadraticCurveTo(0, -190, -116, -175);
  ctx.closePath();
}

function roundedRect(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function rotatePoint(point, angle) {
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);
  return {
    x: point.x * cosine - point.y * sine,
    y: point.x * sine + point.y * cosine
  };
}

function mixPoint(first, second, amount) {
  return {
    x: first.x + (second.x - first.x) * amount,
    y: first.y + (second.y - first.y) * amount
  };
}

function clamp(value, min, max) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : min;
}

function easeIn(value) {
  return value * value * value;
}

function easeOut(value) {
  return 1 - Math.pow(1 - value, 3);
}

function smoothstep(edge0, edge1, value) {
  const amount = clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return amount * amount * (3 - 2 * amount);
}

function wrapText(ctx, text, maxWidth, maxLines) {
  const words = String(text).trim().split(/\s+/);
  const lines = [];
  let line = "";
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth || !line) line = candidate;
    else {
      lines.push(line);
      line = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (line && lines.length < maxLines) lines.push(line);
  if (lines.length === maxLines && words.join(" ") !== lines.join(" ")) {
    let last = lines[maxLines - 1];
    while (ctx.measureText(`${last}...`).width > maxWidth && last.length > 1) last = last.slice(0, -1);
    lines[maxLines - 1] = `${last.trim()}...`;
  }
  return lines.length ? lines : [""];
}
