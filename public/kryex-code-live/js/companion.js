/* ═══════════════════════════════════════════════════════════════════════
   KRYEX CODE — Agent companion (premium-code-companion, vendored unmodified
   under prototype/vendor/companion/ — see that folder's README).

   WHAT THIS IS: a small canvas character that visually reflects what the
   agent is actually doing, in exactly two places:

     1. THE DASHBOARD — hangs from a fixed spot near the window's top-right
        controls (layers/terminal/globe/⋮), only while the "New session"
        empty-state dashboard (home-dashboard.js) is the visible view.

     2. THE LIVE TURN — the moment a prompt is sent, the dashboard instance
        is hidden and a second, small instance takes over the `.spark`
        span in that turn's footer (see appendAssistantCell in stream.js —
        next to "Working · Ns"). It reacts to real signals for THAT turn
        only — thinking, which tool is running (including a TECHNICAL_ACTION
        flourish — see TOOL_ACTION_VARIANTS below, which uses all 5 of the
        library's actions), a retried-failed-call beat, waiting on a
        permission approval (looping the flourish for as long as the card
        sits unanswered) — then a brief success/error beat before settling.

        ONLY THE SINGLE MOST RECENT assistant turn in a conversation ever
        carries this instance — the SAME real animated character (not a
        static substitute), at the same size, whether it's still actively
        streaming or has already finished. Every older turn keeps the
        plain small spark it always had. Sending a new prompt tears this
        instance down and hands its cell back to the plain spark, then
        mounts a fresh one on the new cell — and reopening a session
        mounts one straight into whichever turn actually ended up last,
        settled at 'idle'. See mountInto/demoteActive below. There is
        still only ever ONE of these mounted at a time — the difference
        from an earlier version of this file is WHEN it gets torn down
        (the next turn starting, not this one finishing), not whether
        more than one can exist at once (it can't) — so this still
        respects the library's own performance guidance ("do not mount
        off-screen instances; animate only the focused view"): a long
        conversation never accumulates more than one live rAF loop for
        turn-meta glyphs, no matter how many turns it has.

   INTEGRATION POINTS (all optional-chained — if this file fails to load,
   every call site below silently no-ops and the app behaves exactly as it
   did before this feature existed):
     - home-dashboard.js  → window.__kryexCompanion.mountDashboard() / .unmountDashboard()
     - stream.js clearEmptyState()   → .onSessionStart()          (dashboard → hidden)
     - stream.js appendAssistantCell() → .onCellCreated(cell)     (mounts on the new turn, demotes the old one)
     - stream.js handleEvent()       → .onAgentEvent(cell, kind, toolName)
     - stream.js finalizeTurn()      → .onTurnFinalized(cell, ok, bubble) (settles to idle, stays mounted)
     - stream.js _renderHistoricalConvInner() → .onHistoryLoaded(span) (mounts on the last reopened turn)
     - stream.js activate()          → .onConvActivated(cv)         (re-derives the right thing on every conv switch)

   Loaded as a native ES module (`<script type="module">` in index.html) so
   it can `import` the vendored package directly — no bundler, matching
   this app's zero-build-step renderer. Module scripts are deferred by
   default, so load order relative to the classic (non-module) scripts
   below it doesn't matter — every call site is optional-chained anyway.
   ═══════════════════════════════════════════════════════════════════════ */
// Cache-bust query on the import specifier too — same discipline as every
// <script>/<link> tag in index.html (see its own comment): without it, an
// edit to the vendored files (like the halo patch above) can silently keep
// serving Electron's cached module instead of the new one.
import { createPremiumCompanion } from '../vendor/companion/index.js?v=3';

(() => {
  const REDUCED_MOTION = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ── Speech bubble — REAL HTML, not the library's own canvas-drawn
     showMessage()/drawMessageBubble(). That was the first attempt and it
     was wrong for a real reason: drawMessageBubble() draws its text at a
     fixed 18 canvas-pixel font size, and canvas text scales with the
     CSS-display ÷ backing-canvas ratio same as everything else drawn on
     it. The dashboard character's ratio (0.4) makes that legible-ish; the
     live-turn character's ratio (68÷290 ≈ 0.23) renders it at under 5
     real pixels — genuinely unreadable, not a styling choice. A plain
     HTML element sidesteps that entirely (real text, real font size,
     legible at any character size) while still NOT being a native
     title-attribute tooltip — styled to read as the character speaking,
     not the OS's own generic hover box.

     THE BUG THIS FIXES: an earlier version tracked the anchor's screen
     position via JS (a fixed-position element, re-measured on scroll/
     resize). That's fragile by construction — it depends on a scroll
     event actually reaching the right listener, and the live-turn
     character sits inside a scrolling transcript where that kept failing
     in practice (the bubble stayed frozen at its original screen spot
     while the real character scrolled out from under it). This version
     makes the bubble an actual DOM CHILD of the character it belongs to,
     positioned with plain CSS (`position:absolute` relative to the
     anchor). It scrolls with its anchor the exact same way any other
     element in that row already does — nothing to track, nothing that
     can miss an event, because there's no JS position math left to get
     wrong. One instance at a time (only one companion is ever the
     "focused" one — dashboard and live-turn are mutually exclusive
     views), rebuilt fresh whenever the anchor changes or gets detached
     (e.g. a demote/remount wiped it out along with the rest of that
     span's contents — see the .isConnected check below). ── */
  let bubbleEl = null;       // outer wrapper — positions the whole thing against the anchor
  let bubbleBoxEl = null;    // the visible rounded-rect box (text + close button + tail live here)
  let bubbleTailEl = null;
  let bubbleAnchor = null;
  let bubbleHideTimer = null;
  let bubbleShiftX = 0;      // current horizontal nudge (px) keeping the box inside its scroll container — see clampBubbleToContainer
  const BUBBLE_MIN_WIDTH = 96;   // "no need to show that big" on a narrow screen — this is how far it's allowed to actually shrink, not just clamp

  // The character sits low in a message, close to the LEFT edge of a
  // (sometimes narrow) transcript column — a bubble simply centered under
  // it can run past that column's own right edge into whatever pane is
  // docked next to it (terminal/browser), or off past the left edge
  // entirely once both side panels are open and the column is narrow. Real
  // report: exactly this, with both panels open. Finds the nearest
  // scrolling ancestor (the transcript pane itself, not the whole window —
  // clamping to the window would still let it run into a docked side pane
  // that's IN the window) and nudges the box left/right just enough to
  // stay inside it. Re-run on resize while a bubble is visible so this
  // stays correct as panels open/close or the window itself is resized,
  // not just at the moment it first appears.
  function scrollContainerOf(el) {
    let node = el?.parentElement;
    while (node && node !== document.body) {
      if (/(auto|scroll)/.test(getComputedStyle(node).overflowY)) return node;
      node = node.parentElement;
    }
    return document.documentElement;
  }
  function clampBubbleToContainer() {
    if (!bubbleEl || !bubbleBoxEl || !bubbleAnchor?.isConnected) return;
    const margin = 10;
    const container = scrollContainerOf(bubbleAnchor);
    ensureContainerObserved(container);
    const containerRect = container.getBoundingClientRect();
    // The CSS max-width alone only ever accounted for the whole window
    // being narrow — it had no idea the transcript column itself can be
    // narrower than the window while side panels are open, so a 220px-
    // capped box could still be wider than the column it has to fit
    // inside, and shifting it left/right can't rescue a box that's simply
    // bigger than the space available. Re-cap against the ACTUAL
    // container width every time, before measuring anything else — and
    // let it actually shrink down to BUBBLE_MIN_WIDTH rather than holding
    // a large floor on a small screen.
    const availableWidth = Math.max(BUBBLE_MIN_WIDTH, containerRect.width - margin * 2);
    bubbleBoxEl.style.maxWidth = `${Math.min(220, availableWidth)}px`;
    // Measure at shiftX:0 first — otherwise a shift computed on a PREVIOUS
    // (now-stale) container width would compound instead of re-centering.
    bubbleShiftX = 0;
    bubbleBoxEl.style.transform = 'translateX(calc(-50% + 0px))';
    const boxRect = bubbleBoxEl.getBoundingClientRect();
    const overflowRight = boxRect.right - (containerRect.right - margin);
    const overflowLeft = (containerRect.left + margin) - boxRect.left;
    if (overflowRight > 0) bubbleShiftX = -overflowRight;
    else if (overflowLeft > 0) bubbleShiftX = overflowLeft;
    bubbleBoxEl.style.transform = `translateX(calc(-50% + ${bubbleShiftX}px))`;
    // The tail has to keep pointing at the CHARACTER, not at wherever the
    // box's own center ended up after the shift above — those are the
    // same point only when shiftX is 0. Re-measure post-shift and place
    // the tail at the anchor's actual on-screen x, clamped so it never
    // slides past the box's own rounded corners.
    const anchorRect = bubbleAnchor.getBoundingClientRect();
    const anchorCenterX = anchorRect.left + anchorRect.width / 2;
    const finalBoxRect = bubbleBoxEl.getBoundingClientRect();
    const tailHalf = 6;
    const cornerInset = 12;
    const rawTailX = anchorCenterX - finalBoxRect.left;
    const tailX = Math.min(Math.max(rawTailX, cornerInset + tailHalf), Math.max(cornerInset + tailHalf, finalBoxRect.width - cornerInset - tailHalf));
    if (bubbleTailEl) bubbleTailEl.style.left = `${tailX}px`;
  }
  // THE BUG THIS FIXES: a plain `window.resize` listener only fires when
  // the OS WINDOW itself changes size — opening a side panel (compression
  // history, terminal, browser) resizes the TRANSCRIPT COLUMN via internal
  // flex/grid layout, without the window's own dimensions changing at all,
  // so `resize` never fired and a bubble already on screen stayed clamped
  // to its stale, now-wrong width until something else happened to
  // re-trigger it. Real report: opening a side panel left the bubble
  // clipped instead of shrinking. A ResizeObserver on the CONTAINER itself
  // catches every cause of it changing size — panel open/close, window
  // resize, font-size changes — with one mechanism instead of guessing at
  // which app-level events to also listen for. Re-observes only when the
  // container actually changes (a different anchor can live in a
  // different scroll ancestor), not on every clamp call.
  let bubbleObservedContainer = null;
  let bubbleResizeObserver = null;
  function ensureContainerObserved(container) {
    if (bubbleObservedContainer === container) return;
    bubbleResizeObserver?.disconnect();
    if (typeof ResizeObserver !== 'undefined') {
      bubbleResizeObserver = new ResizeObserver(() => {
        if (bubbleEl && bubbleEl.style.opacity === '1') clampBubbleToContainer();
      });
      bubbleResizeObserver.observe(container);
    }
    bubbleObservedContainer = container;
  }
  // Window resize is kept too — belt and braces for the OS-window-resize
  // case specifically, cheap, and harmless alongside the observer above.
  window.addEventListener('resize', () => {
    if (bubbleEl && bubbleEl.style.opacity === '1') clampBubbleToContainer();
  });

  // "Overfade" — the bubble sits ABOVE the character again (see
  // ensureBubbleFor), which means it can genuinely overlap the agent's own
  // response text right above it. Rather than move it out of the way
  // (tried, didn't read well — see the git history of this file's own
  // comments), this fades the bubble out from directly under the cursor
  // the instant the user is actually trying to read whatever's underneath
  // it, and back in the moment they're not. pointerEvents:none on the
  // bubble means mousemove already passes straight through to whatever's
  // behind it, so this needs no coupling to stream.js's DOM structure for
  // the bubble's OWN rectangle — but a real report showed hovering
  // anywhere else over the response card (e.g. right where the native
  // "Generated by X" title tooltip lives) should ALSO clear the bubble
  // out of the way, not just a pixel-perfect hover of the bubble box
  // itself — reading intent starts the moment the cursor is anywhere over
  // that turn's own card, not only the exact spot the bubble happens to
  // sit. `active.cell.root` (see stream.js's cell objects) is that whole
  // card; only available for the genuinely-live/most-recent turn (not the
  // dashboard hover or a merely-reopened history turn, where cell is
  // null) — falls back to just the bubble's own rect for those.
  //
  // THE BUG THIS FIXES: the whole-card check above is a superset that
  // ALSO includes the character/ambient glyph itself (it's a child
  // element inside that same card) — so hovering directly on the
  // companion to read its own message was tripping the SAME fade meant
  // for the response text underneath it, which read as the bubble
  // flickering/refusing to stay visible right when you were looking
  // straight at it. Hovering the anchor itself must never fade its own
  // bubble, regardless of whether that point also falls inside the wider
  // card — checked LAST, as an override, not blended into the same
  // boolean. One listener for the module's lifetime, same pattern as
  // resize.
  function pointIn(rect, e) {
    return e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom;
  }
  document.addEventListener('mousemove', (e) => {
    if (!bubbleBoxEl || !bubbleEl || bubbleEl.style.opacity !== '1') return;
    let fade = pointIn(bubbleBoxEl.getBoundingClientRect(), e);
    if (!fade && active?.cell?.root) fade = pointIn(active.cell.root.getBoundingClientRect(), e);
    if (fade && bubbleAnchor && pointIn(bubbleAnchor.getBoundingClientRect(), e)) fade = false;
    bubbleBoxEl.style.opacity = fade ? '0.12' : '1';
  });

  function ensureBubbleFor(anchorEl) {
    if (bubbleEl && bubbleAnchor === anchorEl && bubbleEl.isConnected) return bubbleEl;
    if (bubbleEl) bubbleEl.remove();
    bubbleAnchor = anchorEl;
    // The anchor needs SOME positioned ancestor for an absolute child to
    // anchor against — make it the anchor itself unless it already has
    // one (the dashboard's hotspot already sets its own position:absolute).
    if (getComputedStyle(anchorEl).position === 'static') anchorEl.style.position = 'relative';

    // Outer wrapper: ABOVE the anchor — the character lives in a turn's
    // footer, so this DOES sit over the last line of the response above
    // it; that overlap is now handled by the mousemove listener above
    // (fades out from under the cursor when it's actually in the way)
    // rather than by moving the bubble somewhere it doesn't visually
    // belong.
    bubbleEl = document.createElement('div');
    Object.assign(bubbleEl.style, {
      position: 'absolute', zIndex: '30',
      bottom: 'calc(100% + 10px)', left: '50%',
      transform: 'translateX(-50%)',
      pointerEvents: 'none',
      opacity: '0',
      transition: 'opacity 140ms ease',
    });

    bubbleBoxEl = document.createElement('div');
    Object.assign(bubbleBoxEl.style, {
      position: 'relative',
      // THE BUG THIS FIXES: with width left at its default `auto`, an
      // absolutely-positioned box's shrink-to-fit sizing is computed
      // against its CONTAINING BLOCK, not the text's own natural width —
      // and the containing block here (the character's own `.spark` span)
      // is only ~68px wide, so the bubble collapsed to that width and
      // wrapped into a tall narrow column instead of a normal rectangle.
      // `max-content` sizes to what the TEXT actually needs; `maxWidth`
      // still caps it so a long line wraps sanely rather than running
      // arbitrarily wide — see clampBubbleToContainer for keeping that
      // capped width inside whatever room is ACTUALLY available (a narrow
      // transcript column with both side panels open has far less than
      // 220px to give it).
      width: 'max-content', maxWidth: 'min(220px, calc(100vw - 32px))',
      padding: '7px 22px 7px 11px',
      borderRadius: '10px',
      background: 'var(--surface-3, #202636)',
      color: 'var(--text-1, #f4f6fb)',
      font: '500 12.5px/1.4 var(--font-ui, Inter, sans-serif)',
      boxShadow: 'var(--shadow-pop, 0 10px 30px rgba(0,0,0,0.4))',
      transform: 'translateX(calc(-50% + 0px))',   // clampBubbleToContainer owns the shift value; base stays centered until it runs
      transition: 'opacity 120ms ease',   // the "overfade" listener above animates through this, not a hard cut
    });
    const textEl = document.createElement('span');
    textEl.style.display = 'block';
    bubbleBoxEl.appendChild(textEl);
    bubbleEl._textEl = textEl;

    // Real speech-bubble tail (CSS triangle), pointing DOWN at the
    // character below it — replaces the earlier two-dot trail, which read
    // as a stray vertical dot rather than "pointing at something." Its
    // horizontal position is NOT fixed to the box's own center — see
    // clampBubbleToContainer, which re-aims it at the anchor's actual
    // screen position every time the box itself gets shifted to stay in
    // bounds, so the point always leads back to the real character even
    // when the box has slid off to one side of it.
    bubbleTailEl = document.createElement('span');
    Object.assign(bubbleTailEl.style, {
      position: 'absolute', bottom: '-6px', left: '50%',
      width: '0', height: '0',
      borderLeft: '6px solid transparent',
      borderRight: '6px solid transparent',
      borderTop: '7px solid var(--surface-3, #202636)',
      transform: 'translateX(-50%)',
    });
    bubbleBoxEl.appendChild(bubbleTailEl);

    // Close button — a bubble sitting on screen for 18s can genuinely be
    // in the way (e.g. covering real transcript text underneath it), so
    // it needs a manual dismiss, not just "wait it out." pointerEvents is
    // 'none' on the wrapper/box (never steals a hover/click meant for
    // whatever it's sitting over) EXCEPT this one button, which
    // deliberately re-enables it just for itself.
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.textContent = '×';
    closeBtn.setAttribute('aria-label', 'Dismiss');
    Object.assign(closeBtn.style, {
      position: 'absolute', top: '3px', right: '5px',
      width: '16px', height: '16px', padding: '0',
      border: 'none', background: 'transparent',
      color: 'var(--text-3, #9aa3b5)', font: '400 15px/1 var(--font-ui, Inter, sans-serif)',
      cursor: 'pointer', pointerEvents: 'auto',
    });
    closeBtn.addEventListener('click', (e) => { e.stopPropagation(); hideBubble(); });
    bubbleBoxEl.appendChild(closeBtn);

    bubbleEl.appendChild(bubbleBoxEl);
    anchorEl.appendChild(bubbleEl);
    return bubbleEl;
  }

  function showBubble(anchorEl, text, { duration } = {}) {
    // Single choke point for every bubble on screen (dashboard hover, live
    // hover, the auto-shown done/error aside, the terminal-watch escalation)
    // — one gate here covers all of them, so Settings > Avatar's "Speech
    // bubbles" switch doesn't need to be checked at each call site.
    if (!(window.__kryexAvatarBubblesEnabled ? window.__kryexAvatarBubblesEnabled() : true)) return;
    if (!anchorEl || !text) return;
    const el = ensureBubbleFor(anchorEl);
    el._textEl.textContent = text;
    bubbleBoxEl.style.opacity = '1';   // reset any leftover "overfade" dim from a previous showing of this same box
    requestAnimationFrame(() => {
      el.style.opacity = '1';
      clampBubbleToContainer();   // real width/position only exist once the text above is actually in the DOM
    });
    if (bubbleHideTimer) { clearTimeout(bubbleHideTimer); bubbleHideTimer = null; }
    if (duration) bubbleHideTimer = setTimeout(hideBubble, duration);
  }
  function hideBubble() {
    if (bubbleHideTimer) { clearTimeout(bubbleHideTimer); bubbleHideTimer = null; }
    if (!bubbleEl) return;
    bubbleEl.style.opacity = '0';
  }

  /* ── Real Kryex tool names → the library's CODING_STATES ────────────────
     Grounded in the actual tool vocabulary this app's backend emits (see
     stream.js's own TOOL_ICON/TOOL_VERB tables) — NOT the vendor package's
     own example tool names, which don't match this app. Kryex has no
     dedicated "run tests" tool distinct from run_command, so 'testing' is
     intentionally unused here rather than guessed at from a generic
     command string. search_code maps to 'reviewing', not 'reading' — it's
     hunting for something specific (a bug, a symbol), closer to review
     than passive reading. */
  const TOOL_STATE = {
    read_file: 'reading', list_files: 'reading', directory_tree: 'reading',
    read_background_output: 'reading', list_background_jobs: 'reading',
    read_document: 'reading',
    search_code: 'reviewing',
    edit_file: 'coding', write_file: 'coding', render_design: 'coding',
    run_command: 'running', stop_background: 'running', delegate_task: 'running',
    manage_todo: 'thinking', update_working_notes: 'thinking',
    ask_questions: 'waiting',
  };
  const stateForTool = (name) => TOOL_STATE[name] || 'coding';

  /* ── Real Kryex tool names → the library's TECHNICAL_ACTIONS ────────────
     A short animated "mini-scene" layered on top of the state above (see
     playAction() in the vendored source) — all 5 of the library's actions
     get a real, grounded use here, none forced onto a tool that doesn't
     actually describe it:
       - search_code / read_file / list_files / directory_tree /
         read_document: mostly 'find-bug' — the closest real match to
         "hunting for something" in this app's own tool set — but a
         MINORITY of the time 'laptop' instead, for variety, so reading
         doesn't look identical every single time. See TOOL_ACTION_VARIANTS
         and pickVariant() below.
       - write_file: 'build-feature' — creating something that didn't
         exist is "building," matching this app's own language for it.
       - edit_file: 'present-code' — modifying an existing file reads
         closer to "here's the change" than "building from scratch."
       - render_design: 'explain-chart' — a real, obvious 1:1 match; this
         app's only tool that produces a chart/diagram.
       - run_command / stop_background / delegate_task /
         read_background_output / list_background_jobs: 'laptop' — the
         generic "actively working" action; nothing in this app's tool set
         maps to it more specifically than "at the terminal/computer." */
  const TOOL_ACTION_VARIANTS = {
    read_file: ['find-bug', 'find-bug', 'laptop'],
    search_code: ['find-bug', 'find-bug', 'laptop'],
    list_files: ['find-bug', 'find-bug', 'laptop'],
    directory_tree: ['find-bug', 'find-bug', 'laptop'],
    read_document: ['find-bug', 'find-bug', 'laptop'],
    write_file: ['build-feature'],
    edit_file: ['present-code'],
    render_design: ['explain-chart'],
    run_command: ['laptop'],
    stop_background: ['laptop'],
    delegate_task: ['laptop'],
    read_background_output: ['laptop'],
    list_background_jobs: ['laptop'],
  };
  const pickVariant = (list) => list[Math.floor(Math.random() * list.length)];
  const actionForTool = (name) => {
    const variants = TOOL_ACTION_VARIANTS[name];
    return variants ? pickVariant(variants) : null;
  };

  /* ── Message pools — every pool goes through pickFrom() below, which
     tracks its OWN last-shown line (keyed by the pool object itself) so
     picking from the dashboard pool never affects anti-repetition on the
     live-turn or completion pools. Time-of-day is a real, always-
     available signal (no cross-module reach into home-dashboard.js's own
     state needed here) — not full contextual intelligence, but genuinely
     varies by when you're actually looking at it rather than one static
     string forever. */
  function timeBucket() {
    const h = new Date().getHours();
    if (h >= 5 && h < 11) return 'morning';
    if (h >= 11 && h < 18) return 'day';
    if (h >= 18 && h < 22) return 'evening';
    return 'night';
  }
  const lastShownByPool = new WeakMap();
  function pickFrom(pool) {
    const last = lastShownByPool.get(pool);
    const choices = pool.filter((m) => m !== last);
    const pick = (choices.length ? choices : pool)[Math.floor(Math.random() * (choices.length ? choices.length : pool.length))];
    lastShownByPool.set(pool, pick);
    return pick;
  }

  // Dashboard hover — a fresh-start greeting, matches the empty-session
  // context it's shown in.
  const DASH_HOVER_MESSAGES = {
    morning: ["Morning. Ready when you are.", "Hey, I'm Kryex — let's start the day off right."],
    day: ["Hey, I'm Kryex — let's keep building.", "Hey, I'm Kryex. How can I help?", "Got something for me?", "Ready when you are."],
    evening: ["Evening — still going strong?", "Hey, I'm Kryex. Need a hand with anything?"],
    night: ["Working late? I'm here for it.", "Night owl mode. What do you need?"],
  };
  const pickDashHover = () => pickFrom(DASH_HOVER_MESSAGES[timeBucket()]);

  // Live-turn hover — a mid/post-conversation flavor, not a fresh-start
  // one: this character only ever sits on a turn that already happened.
  const LIVE_HOVER_MESSAGES = [
    "Need anything else?", "Want me to keep going?", "Say the word if you want changes.",
    "Ready for the next one.", "Anything else on your mind?",
  ];
  const pickLiveHover = () => pickFrom(LIVE_HOVER_MESSAGES);
  // What hover actually shows — `active.lastBubble` is set once, in
  // onTurnFinalized, to whatever text was actually shown when this turn
  // completed (the model's own line, or the static-pool fallback pick —
  // whichever it really was). Every hover after that shows that exact
  // same text, never a fresh random one. Only falls through to a random
  // pick (itself then cached, so it too becomes "sticky" from then on)
  // for the genuine edge case of hovering before any turn in this session
  // has ever finished — e.g. right after reopening a session, before a
  // new prompt is sent. `active` is a live reference read at call time
  // (this function only ever runs from a real mouseenter, well after
  // module init), not a stale snapshot — safe despite being declared
  // above `active`'s own declaration further down this file.
  function liveHoverText() {
    if (!active) return '';
    if (!active.lastBubble) active.lastBubble = pickLiveHover();
    return active.lastBubble;
  }

  // Auto-shown once, right after a turn finalizes — no hover needed. Two
  // pools (not one generic line) so a failure genuinely reads as a
  // failure, not the same cheerful "done!" regardless of outcome.
  //
  // This is the right home for AGENT-voiced, conversational phrasing
  // ("Want me to go deeper on that?") — it's the character talking, not
  // text that goes anywhere the user would send as their own message. The
  // composer's follow-up placeholder (backend's _suggest_followup, see
  // code_agent.py) is the opposite voice on purpose — something the USER
  // would type — and the two must never swap roles: a user-voiced line
  // here would read like the character is asking itself a question, and
  // an agent-voiced line in the composer would read like broken output if
  // sent as-is.
  const DONE_MESSAGES_OK = [
    "Done! Let me know if you need anything else.", "All set — what's next?", "Finished. Want me to keep going?",
    "Want me to go deeper on any part of that?", "Anything else you want to know?", "Want a shorter summary of the key points?",
  ];
  const DONE_MESSAGES_ERR = ["Hit a snag — want me to try again?", "That didn't go through. Should I retry?"];
  const pickDoneMessage = (ok) => pickFrom(ok ? DONE_MESSAGES_OK : DONE_MESSAGES_ERR);

  /* ── Terminal watch — a long-running (or long CHAIN of) run_command
     calls gets an autonomous, escalating "this is taking a while" bubble
     instead of the earlier inline text swap (removed — it made the row's
     width jump every time the text changed, which read as broken rather
     than polished). Mirrors the existing THINK_PHRASES escalation pattern
     in stream.js (the "Thinking… → Thinking more… → Still thinking…"
     ladder) but for shell time instead of LLM time, and lives here
     because it drives the companion's own bubble, not turn-meta text.

     CUMULATIVE, not per-command: "execution multiple terminal tools in a
     single loop" was the explicit ask — a streak of several run_command
     calls back-to-back keeps ONE running clock, not a reset-to-zero timer
     per call, so 5 short commands in a row that add up to a genuine wait
     escalate the same way 1 long one would. The clock only resets when
     something genuinely NON-terminal happens next (a different tool, a
     fresh thinking burst, a retry, or the turn finalizing) — see
     onAgentEvent's 'tool'/'thinking'/'retrying' handling and
     onTurnFinalized below for where endTerminalWatch() actually gets
     called; 'tool-done' deliberately does NOT end it, since that fires
     after EVERY individual command in a loop, which would reset the
     clock between each one instead of letting it accumulate. */
  const TERMINAL_WAIT_MESSAGES = [
    { at: 8,  text: "Still running — hang tight." },
    { at: 18, text: "This is taking a bit longer than expected." },
    { at: 35, text: "Still going — didn't expect this one to take this long." },
    { at: 60, text: "Really still running. Hang in there." },
  ];
  function terminalPhraseFor(elapsedSec) {
    let chosen = null;
    for (const p of TERMINAL_WAIT_MESSAGES) { if (elapsedSec >= p.at) chosen = p.text; else break; }
    return chosen;
  }
  let terminalStart = 0;
  let terminalTimer = null;
  let terminalAnchor = null;
  function beginTerminalWatch(span) {
    if (!terminalStart) terminalStart = Date.now();  // don't reset an already-running streak
    terminalAnchor = span;
    if (terminalTimer) return;
    terminalTimer = setInterval(() => {
      const text = terminalPhraseFor((Date.now() - terminalStart) / 1000);
      if (text && terminalAnchor) showBubble(terminalAnchor, text);
    }, 1000);
  }
  function endTerminalWatch() {
    if (terminalTimer) { clearInterval(terminalTimer); terminalTimer = null; }
    if (terminalStart) hideBubble();
    terminalStart = 0;
    terminalAnchor = null;
  }

  /* ── Dashboard instance — one persistent, hidden/shown, never destroyed
     and recreated on every dashboard repaint (home-dashboard.js's paint()
     re-renders its own innerHTML often; this lives OUTSIDE that container,
     fixed to the window, so tab/filter clicks never touch it). ── */
  let dash = null; // { host, instance }

  function ensureDashHost() {
    let host = document.getElementById('companion-dash-mount');
    if (host) return host;
    host = document.createElement('div');
    host.id = 'companion-dash-mount';
    // Fixed, top-right, clear of the titlebar's own icon row (panel/
    // terminal/globe/⋮ sit at the very top edge) — inline styles here
    // rather than a components.css rule since this element has exactly
    // one owner (this file) and nothing else ever needs to target it.
    //
    // Sized deliberately generous: a <canvas> hard-clips to its own pixel
    // buffer — there is no CSS overflow fix for content drawn past a
    // canvas's own edge, unlike a normal DOM element. The library's own
    // hanging-pose math anchors the rope at a FIXED canvas point
    // (canvas.width/2, y=91 — see resolveAnchor()/drawHangingCharacter()
    // in the vendored source), then swings the character out from there by
    // an amount that depends on rope length and an internal "reel" motion.
    //
    // The CSS size here versus the canvas backing size below (256÷640 =
    // 0.4) is the character's whole apparent on-screen SIZE — that ratio
    // is deliberately fixed at 0.4 and must stay that way; an earlier
    // version of this box grew to 340×505 to make the click-to-disturb
    // fall travel further, which raised this ratio to 0.53 as a side
    // effect and made the character visibly bigger than intended — not
    // requested, not noticed until it shipped. The fall now travels much
    // further via a real vendor patch instead (fallDrop, see
    // mountDashboard below and vendor/companion/README.md) — the constant
    // the library itself uses for that motion — so the ratio here can go
    // back to the approved 0.4 and the fall can STILL reach real depth.
    // Deliberately allowed to overlap the dashboard card below it — the
    // whole point is "on top of the coding screen," not squeezed into its
    // own tile — and pointerEvents:none (kept on always, including the
    // canvas itself — see the click-hotspot comment in mountDashboard)
    // means none of that overlap can ever block a click meant for
    // whatever real content sits underneath it.
    Object.assign(host.style, {
      position: 'fixed', top: '56px', right: '16px',
      width: '256px', height: '700px',
      zIndex: 40,          // above panes, below modals (--z-overlay is 80+)
      pointerEvents: 'none',
      display: 'none',
    });
    document.body.appendChild(host);
    return host;
  }

  function dashboardAvatarOn() {
    return window.__kryexAvatarDashboardEnabled ? window.__kryexAvatarDashboardEnabled() : true;
  }
  function liveAvatarOn() {
    return window.__kryexAvatarLiveEnabled ? window.__kryexAvatarLiveEnabled() : true;
  }

  function mountDashboard() {
    if (!dashboardAvatarOn()) return;   // Settings > Avatar — "Dashboard companion" off
    if (dash) { dash.host.style.display = ''; return; }
    const host = ensureDashHost();
    host.style.display = '';
    const instance = createPremiumCompanion({
      target: host,
      // Matches the host box's 256x700 aspect ratio at a fixed 0.4 CSS-to-
      // backing ratio (256/640 = 0.4, 700/1750 = 0.4) — see the
      // host-sizing comment above for why that ratio must not change.
      width: 640, height: 1750,
      presence: 'hanging',
      background: 'transparent',
      halo: false,        // KRYEX PATCH option (see vendor/companion/README.md) — no glow box, must read as native to the app's own true-black background
      showMount: false,   // no drawn anchor bar — "hang it off the top bar only, that's enough"
      state: 'idle',
      size: 0.5,
      swingSpeed: REDUCED_MOTION ? 0 : 0.5,
      swingAmount: REDUCED_MOTION ? 0 : 0.3,
      ropeLength: 190,
      // KRYEX PATCH option (see vendor/companion/README.md) — the vendor's
      // own click-to-disturb fall is a hardcoded 196 canvas-pixel drop, a
      // constant, not a proportion of canvas size. At the fixed 0.4 ratio
      // above (needed to keep the character's SIZE as approved), that
      // constant is the ONLY thing that controls how far the fall reads
      // as reaching on the real screen — a taller canvas alone just adds
      // unused space below the landing point (that's exactly what
      // happened last time: taller box, same 196, same real-pixel depth,
      // looked like it stopped short every time). 1100 lands at roughly
      // anchorY(91) + ropeLength(190) + 88 + 1100 ≈ 1469 canvas-px ×
      // 0.4 ratio ≈ 588 real px below this box's top — close to the
      // bottom of a typical window, without hardcoding an exact window
      // height (this app's window is user-resizable).
      fallDrop: 1100,
    });
    instance.canvas.style.width = '100%';
    instance.canvas.style.height = '100%';
    // The canvas stays pointer-events:none ALWAYS — it's tall enough that
    // turning on the whole rectangle would make a large, mostly-
    // transparent area block clicks to real dashboard content underneath
    // it, which is exactly the kind of regression we avoided by keeping
    // the host pointer-events:none in the first place.
    //
    // Click-to-disturb still works — just not through the canvas's own
    // built-in hit-testing. That hit-test is a hardcoded pixel rectangle
    // (see handlePointer() in the vendored source) calibrated for the
    // library's own demo canvas size; on OUR custom, much taller canvas it
    // doesn't even cover the fallen position, only part of the idle one.
    // Rather than fight that, a small transparent overlay div — sized and
    // positioned to roughly match where the character actually sits at
    // rest — is the real click target, and its handler calls the
    // instance's own publicly-exposed disturb() directly. Same built-in
    // ~6s startled → falls → wakes → throws the rope → reattaches
    // sequence as before, triggered on OUR terms instead of the vendor's
    // hardcoded coordinates.
    instance.canvas.setAttribute('aria-label', 'Kryex agent, idle');
    const hotspot = document.createElement('div');
    Object.assign(hotspot.style, {
      position: 'absolute',
      // The character's steady resting center sits roughly (canvas-space)
      // at (anchorX≈320, ~321) — anchorX = canvas width/2, anchorY = 91
      // (both fixed by the library). Converted to this box's CSS space at
      // its 0.4 display scale (see the host-sizing comment above), then
      // centered on a reasonably generous hit target so it doesn't have
      // to be pixel-perfect.
      left: '73px', top: '73px', width: '110px', height: '110px',
      borderRadius: '50%',
      pointerEvents: 'auto',
      cursor: 'pointer',
    });
    hotspot.setAttribute('role', 'button');
    hotspot.setAttribute('aria-label', 'Kryex agent — click to disturb it');
    hotspot.addEventListener('click', () => instance.disturb());
    // Hover greeting — real HTML bubble (see showBubble's own comment for
    // why), not the canvas-drawn showMessage(). No fixed duration —
    // hideBubble() on mouseleave is what decides when it goes away, so it
    // can't flicker off mid-hover.
    hotspot.addEventListener('mouseenter', () => showBubble(hotspot, pickDashHover()));
    hotspot.addEventListener('mouseleave', hideBubble);
    host.appendChild(hotspot);
    dash = { host, instance, hotspot };
  }

  function unmountDashboard() {
    if (!dash) return;
    hideBubble();   // dash.hotspot.remove() below would otherwise take a still-showing bubble (its DOM child) with it, leaving a stale pending timer
    dash.instance.destroy();
    dash.hotspot.remove();
    dash.host.style.display = 'none';
    dash = null;
  }

  /* ── "Most recent" — the SAME real animated character (not a swapped-in
     static icon — that was a wrong call, reverted) stays mounted in
     exactly ONE cell across the whole conversation: the single most
     recent assistant turn, whether it's still actively streaming or
     already finished. Every older turn keeps the plain small spark it
     always had. Sending a new prompt tears down whichever cell held that
     status and hands it back to the plain spark, then mounts a fresh
     instance on the new cell — so there's still only ever ONE live
     rAF loop for turn-meta glyphs at a time, it just isn't destroyed the
     moment a turn finishes any more; it's destroyed the moment the NEXT
     one starts. ── */
  // THE BUG THIS FIXES: every OLDER turn's resting glyph used to be the
  // plain #i-spark icon, colored via the shared `.turn-meta .spark {
  // color: var(--accent) }` CSS rule — a solid blue sparkle that reads as
  // a generic AI-product mark (real report: "that's actually [a
  // competitor's] logo"). Replaced with a small STATIC dot-ring — kin to
  // the live Ambient indicator's own look without paying for one: this is
  // a plain inline SVG, not a canvas/rAF instance, so a long conversation
  // with many past turns still never costs more than the ONE live
  // instance the block comment above already guarantees. The inline
  // `style` (not a class) is deliberate — inline styles win over that
  // shared `.spark` rule's color regardless of style choice or theme, so
  // this never renders blue again no matter what CSS elsewhere assumes
  // about `.spark`'s default color.
  const PLAIN_SPARK_HTML = `<svg class="ico ico-sm" viewBox="0 0 24 24" style="fill:currentColor;stroke:none;color:var(--text-4)" aria-hidden="true">
    <circle cx="12" cy="4" r="1.3"/><circle cx="18.5" cy="7" r="1.1"/><circle cx="20" cy="13" r="1.3"/>
    <circle cx="17" cy="19" r="1.1"/><circle cx="11" cy="21" r="1.3"/><circle cx="5" cy="18" r="1.1"/>
    <circle cx="4" cy="11" r="1.3"/><circle cx="7" cy="5" r="1"/>
  </svg>`;

  // The one mounted instance — `cell` is null for one mounted via
  // onHistoryLoaded (a reopened session's last turn, which has no live
  // `cell` object to compare against; onAgentEvent/onTurnFinalized simply
  // never match a null cell, which is correct — a merely-reopened turn
  // has no further events coming).
  let active = null; // { cell, span, instance }

  function demoteActive() {
    endTerminalWatch();   // defensive — a turn that gets torn down mid-flight (aborted) should never leave a stray watch/bubble running past it
    // A still-showing bubble is a CHILD of active.span (see
    // ensureBubbleFor) — about to be wiped out along with everything else
    // in that span by the innerHTML reset just below. Clear its pending
    // timer/module state explicitly rather than leaving a stale timeout
    // that eventually fires hideBubble() on an already-detached node.
    hideBubble();
    if (active) {
      active.instance.destroy();
      if (active.span.isConnected) active.span.innerHTML = PLAIN_SPARK_HTML;
    }
    active = null;
  }

  // Shared by mountLive (a genuinely live turn) and onHistoryLoaded (a
  // reopened session's last turn, mounted directly into its settled
  // 'idle' pose — same character, just never having been "in flight").
  function avatarStyleIsAmbient() {
    return (window.__kryexAvatarStyle ? window.__kryexAvatarStyle() : 'character') === 'ambient';
  }

  function mountInto(span, initialState) {
    demoteActive();
    span.innerHTML = '';

    // Settings > Avatar > Avatar style — "Ambient" swaps in the dot-field
    // state indicator (ambient.js) instead of the animated character.
    // Deliberately branches HERE and nowhere else: ambient.js's instance
    // exposes the exact same `.canvas`/`.setState()`/`.playAction()`/
    // `.stopAction()`/`.destroy()` surface createPremiumCompanion()
    // returns, so every caller below this point (applyAgentEvent,
    // onTurnFinalized, the bubble system, its responsive clamping and
    // overfade behavior) already works against either backend with zero
    // further changes — they only ever talk to `instance`, never to
    // companion-library internals.
    if (avatarStyleIsAmbient()) {
      // Smaller than the character's own 68px — asked for directly ("reduce
      // its size, may be it may look good"), and it does: at this size the
      // dot-field reads as a tighter, denser cluster instead of a thin
      // scattered ring. See ambient.js's SMALL_CONFIG for the matching
      // geometry tuned specifically for a glyph this size.
      const instance = window.__kryexAmbientField.create(span, { size: 44, state: initialState });
      instance.canvas.style.verticalAlign = 'middle';
      instance.canvas.style.cursor = 'default';
      instance.canvas.addEventListener('mouseenter', () => showBubble(span, liveHoverText()));
      instance.canvas.addEventListener('mouseleave', hideBubble);
      return instance;
    }

    const instance = createPremiumCompanion({
      target: span,
      width: 290, height: 290,  // bumped alongside the 68px CSS display size below, keeping the same ~4.3x oversampling for a crisp render
      presence: 'free',        // no rope here — it's sitting inline in a text row, not hanging in open space
      background: 'transparent',
      halo: false,        // KRYEX PATCH option (see vendor/companion/README.md) — no glow box around an inline status glyph
      showMount: false,
      state: initialState,
      // The real bug behind an earlier "there's a box around it" report:
      // at size:1, the character's own body draws at roughly ±144px
      // half-width (the vendored drawFreeCharacter()'s scale = 0.67 ×
      // size, applied to a ~215px reference half-width) — wider than a
      // 180px canvas's own 90px half-width, hard-clipping on every side.
      // 0.62 against this 290px canvas keeps a real margin (~145px half-
      // width vs ~89px character half-width) — this row is no longer a
      // tucked-away corner glyph (it only ever shows on the newest turn,
      // lower in the transcript), so there's real room to size it up
      // further without it fighting anything else on screen.
      size: 0.62,
      swingSpeed: 0, swingAmount: 0,   // presence:'free' already has no rope; keep it still, only its own expression animates
    });
    instance.canvas.style.width = '68px';
    instance.canvas.style.height = '68px';
    instance.canvas.style.verticalAlign = 'middle';
    // Status glyph, not a button — the library's constructor unconditionally
    // sets a pointer cursor for its own click-to-disturb feature, which we
    // deliberately decided against for this spot: a clickable-looking
    // cursor sitting mid-sentence in a plain status row would read as
    // broken UI, not a feature. Overridden back to the normal cursor here.
    // pointerEvents stays 'auto' (not 'none') so HOVER still registers for
    // the speech-bubble greeting below — a click landing on it is harmless
    // either way: disturb() is a deliberate no-op for presence:'free'
    // characters (see pixel-companion.js), so there's no accidental
    // "hanging fall" interaction to worry about here.
    instance.canvas.style.cursor = 'default';
    instance.canvas.setAttribute('aria-label', 'Kryex agent');
    // Hover shows the SAME text every time — whatever the model actually
    // said (or, failing that, whatever the fallback pool already settled
    // on) when this turn finished — not a fresh random pick per hover.
    // See liveHoverText() below and its "sticky" caching onto
    // active.lastBubble.
    // Anchored to `span` (not `instance.canvas`) — the SAME element
    // onTurnFinalized anchors the auto-shown bubble to, so hovering right
    // after a bubble auto-appears reuses it instead of tearing down and
    // rebuilding a second one on a different anchor.
    instance.canvas.addEventListener('mouseenter', () => showBubble(span, liveHoverText()));
    instance.canvas.addEventListener('mouseleave', hideBubble);
    return instance;
  }

  // THE BUG THIS FIXES: "Live agent avatar" OFF correctly tore down
  // whatever the PREVIOUS turn had mounted (demoteActive()) — but a
  // BRAND NEW cell was never mounted into in the first place while off,
  // so it was left showing whatever stream.js's own markup for a fresh
  // `.spark` span already is: the raw blue `#i-spark` icon (see
  // appendAssistantCell in stream.js), the exact "blue magic logo" this
  // was supposed to have removed everywhere. demoteActive() only ever
  // touches the span it already knows about; a never-touched new span
  // needs the SAME plain-glyph treatment applied to it explicitly.
  function forcePlainSpark(span) {
    if (span && span.isConnected && span.innerHTML !== PLAIN_SPARK_HTML) {
      span.innerHTML = PLAIN_SPARK_HTML;
      console.log('[companion-diag] forcePlainSpark: applied');
    }
  }

  function mountLive(cell) {
    console.log('[companion-diag] mountLive called', JSON.stringify({ liveAvatarOn: liveAvatarOn(), hasSpan: !!cell?.meta?.querySelector('.spark') }));
    if (!liveAvatarOn()) {
      demoteActive();
      forcePlainSpark(cell?.meta?.querySelector('.spark'));
      return;
    }
    const span = cell?.meta?.querySelector('.spark');
    if (!span) { console.log('[companion-diag] mountLive: NO SPAN FOUND — degrading silently, spark left as-is'); return; }             // companion.js loaded but markup missing/changed — degrade silently
    const instance = mountInto(span, 'thinking');
    active = { cell, span, instance };
  }

  // Shared by onConvActivated (switching TO a conv whose last turn is
  // already finished) and the "Live agent avatar" switch coming back on
  // mid-conversation with nothing currently running (see the
  // 'kryex:avatar-settings-changed' listener below) — both cases boil down
  // to "find this conv's most recent assistant turn and mount idle into
  // it." Returns false (mounts nothing) if this conv has no finished
  // assistant turn yet, so the caller can decide what "nothing to show"
  // means for its own context.
  function mountIdleForConv(cv) {
    const cells = cv.inner?.querySelectorAll?.('.cell-assistant');
    const lastCell = cells && cells.length ? cells[cells.length - 1] : null;
    const span = lastCell?.querySelector('.spark');
    if (!span) return false;
    const instance = mountInto(span, 'idle');
    active = { cell: null, span, instance };
    return true;
  }

  /* ── Settings > Avatar preview — a THIRD, fully independent instance
     (never touches `dash` or `active`) mounted into that settings page's
     own preview box while it's open. Sits idle at rest; clicking it plays
     a short guided tour through every real state/action this file ever
     drives during an actual turn (thinking, searching, writing code,
     building, charting, running a command, success) — using the SAME 5
     vendor actions and state vocabulary as the real live avatar (see
     TOOL_ACTION_VARIANTS' own comment for why these specific 5), not a
     fabricated demo pose. This is the one place in the app where showing
     off every state at once is actually the point. ── */
  let preview = null; // { instance }
  let previewTimers = [];   // pending setTimeout ids for the click demo — cleared on re-click or unmount so a stale callback never touches a destroyed instance

  // Backend-agnostic on purpose — ambient.js's setState() understands the
  // exact same state strings via its own AMBIENT_STATE_MAP, and its
  // playAction()/stopAction() are harmless no-ops, so this ONE list demos
  // either backend correctly without a parallel copy. 'waiting' and
  // 'error' included specifically so Ambient's waiting_on_permission
  // breathing-highlight and its error scatter both actually get a beat in
  // the tour, not just the states the character's own tool-action demo
  // happened to already cover.
  const PREVIEW_DEMO_STEPS = [
    { state: 'thinking',  action: null },              // reading the request
    { state: 'reviewing', action: 'find-bug' },         // searching the codebase
    { state: 'coding',    action: 'present-code' },     // typing an edit
    { state: 'coding',    action: 'build-feature' },    // building something new
    { state: 'coding',    action: 'explain-chart' },    // rendering a chart/diagram
    { state: 'waiting',   action: null },               // waiting on your approval
    { state: 'running',   action: 'laptop' },           // running a command
    { state: 'error',     action: null },               // a call failed, retrying
    { state: 'success',   action: null },               // done
  ];
  const PREVIEW_DEMO_STEP_MS = 2200;

  function clearPreviewTimers() {
    previewTimers.forEach(clearTimeout);
    previewTimers = [];
  }

  function playPreviewDemo() {
    if (!preview) return;
    clearPreviewTimers();   // re-clicking mid-demo restarts clean rather than layering a second chain on top
    PREVIEW_DEMO_STEPS.forEach((step, i) => {
      previewTimers.push(setTimeout(() => {
        if (!preview) return;
        preview.instance.stopAction();
        preview.instance.setState(step.state, step.action ? { activity: step.action } : undefined);
        if (step.action) preview.instance.playAction(step.action);
      }, i * PREVIEW_DEMO_STEP_MS));
    });
    previewTimers.push(setTimeout(() => {
      if (!preview) return;
      preview.instance.stopAction();
      preview.instance.setState('idle');   // back to rest — the demo is a one-shot tour, not a loop
    }, PREVIEW_DEMO_STEPS.length * PREVIEW_DEMO_STEP_MS));
  }

  function mountPreview(targetEl) {
    if (!targetEl) return;
    unmountPreview();
    // Follows Settings > Avatar's own style choice — the preview IS a
    // preview of what you're about to get, not always the character.
    const instance = avatarStyleIsAmbient()
      ? window.__kryexAmbientField.create(targetEl, { size: 140, state: 'idle' })
      : createPremiumCompanion({
          target: targetEl,
          width: 400, height: 400,
          presence: 'free',
          background: 'transparent',
          halo: false,
          showMount: false,
          state: 'idle',
          size: 0.6,
          swingSpeed: 0, swingAmount: 0,
        });
    instance.canvas.style.width = '140px';
    instance.canvas.style.height = '140px';
    // Unlike the live-turn spark (mountInto, above), a click here IS a
    // real interaction on purpose — "click me" is the whole discoverability
    // story for a settings preview nobody's told about otherwise.
    instance.canvas.style.cursor = 'pointer';
    instance.canvas.setAttribute('aria-label', 'Kryex agent preview — click to see it react to work');
    instance.canvas.setAttribute('role', 'button');
    instance.canvas.addEventListener('click', playPreviewDemo);
    preview = { instance };
  }

  function unmountPreview() {
    if (!preview) return;
    clearPreviewTimers();
    preview.instance.destroy();
    preview = null;
  }

  /* ── Public API — every call site is optional-chained, so a missing or
     failed-to-load companion.js is invisible to the rest of the app. ── */
  window.__kryexCompanion = {
    mountDashboard,
    unmountDashboard,
    mountPreview,
    unmountPreview,

    // clearEmptyState() in stream.js — fires the instant a prompt is sent.
    onSessionStart() { unmountDashboard(); },

    // appendAssistantCell() in stream.js — one live instance per streaming turn.
    onCellCreated(cell) { mountLive(cell); },

    // _renderHistoricalConvInner() in stream.js — fires once after a
    // reopened session finishes rebuilding its transcript, with the
    // `.spark` span of whichever cell actually ended up last on screen.
    // Mounts the real character directly into its settled 'idle' pose —
    // same as any other finished turn's resting state, just arriving
    // there without ever having been "in flight" this session.
    onHistoryLoaded(span) {
      console.log('[companion-diag] onHistoryLoaded called', JSON.stringify({ liveAvatarOn: liveAvatarOn(), hasSpan: !!span }));
      if (!liveAvatarOn()) { demoteActive(); forcePlainSpark(span); return; }   // Settings > Avatar — "Live agent avatar" off
      if (!span) return;
      const instance = mountInto(span, 'idle');
      active = { cell: null, span, instance };
    },

    // activate() in stream.js — fires on EVERY conversation switch, not
    // just the first time a conversation's history loads. Without this,
    // switching between two already-loaded conversations left the one
    // shared companion instance wherever it was last mounted — sometimes
    // present, sometimes not, purely by accident of which conv most
    // recently triggered a mount, not which one you're actually looking
    // at. Every conversation is independent: this re-derives the RIGHT
    // thing to show for whichever conv just became active, every time.
    onConvActivated(cv) {
      if (!cv) return;
      if (!liveAvatarOn()) {
        demoteActive();
        // Same fix as mountLive/onHistoryLoaded above, for the "switched
        // to a conv whose most recent turn was never mounted at all"
        // case — find that turn's span the same way mountIdleForConv
        // would and force it off the raw blue default too.
        const cells = cv.inner?.querySelectorAll?.('.cell-assistant');
        const lastCell = cells && cells.length ? cells[cells.length - 1] : null;
        console.log('[companion-diag] onConvActivated (avatar off)', JSON.stringify({ cellCount: cells?.length || 0, hasLastSpan: !!lastCell?.querySelector('.spark') }));
        forcePlainSpark(lastCell?.querySelector('.spark'));
        return;
      }
      console.log('[companion-diag] onConvActivated (avatar on)', JSON.stringify({ sameCellStillActive: active?.cell?.conv === cv }));
      // Already correctly showing THIS conv's own live/in-flight turn —
      // don't tear down and remount a genuinely-streaming turn just
      // because the user switched to look at it.
      if (active?.cell?.conv === cv) return;
      // A turn is genuinely still running here, but we've lost the live
      // JS reference to its cell (the user navigated away mid-turn and
      // came back) — mounting a falsely-settled 'idle' pose would be
      // actively misleading, worse than the plain spark this conv
      // already has. Leave it as-is; a NEW turn on this conv will mount
      // correctly via onCellCreated, same as always.
      if (cv.running) { demoteActive(); return; }
      if (!mountIdleForConv(cv)) demoteActive();
    },

    // handleEvent()'s switch (plus addApprovalCard's resolve()/session-
    // approved branch) in stream.js. `kind` is 'thinking' | 'tool' |
    // 'waiting' | 'executing' | 'tool-done' | 'retrying'. `toolName` is
    // present for 'tool'/'executing' always, and for 'waiting' when a
    // specific tool triggered the approval gate (vs. e.g. ask_questions).
    // Ignored if it's not for the currently-active cell (a backgrounded
    // conv can keep streaming after the user switches away).
    onAgentEvent(cell, kind, toolName) {
      // Recorded UNCONDITIONALLY — even while "Live agent avatar" is off
      // and nothing is mounted — so that switch coming back on mid-turn
      // (see the 'kryex:avatar-settings-changed' listener below) can
      // immediately re-apply the REAL current state instead of defaulting
      // to a generic 'thinking' pose until the next event happens to fire.
      lastEventForCell.set(cell, { kind, toolName });
      if (!active || active.cell !== cell) return;
      applyAgentEvent(kind, toolName);
    },

    // finalizeTurn() in stream.js. Brief success/error beat, then settles
    // to 'idle' — but the instance stays MOUNTED (this is now "the most
    // recent turn," which keeps showing the real character, at the same
    // size, until a new prompt starts — see mountLive/demoteActive, not a
    // static fallback icon and not torn down here).
    onTurnFinalized(cell, ok, bubble) {
      if (!active || active.cell !== cell) {
        console.log('[companion-diag] onTurnFinalized: EARLY RETURN — nothing was mounted for this cell', JSON.stringify({ hasActive: !!active, spanHtml: cell?.meta?.querySelector('.spark')?.innerHTML?.slice(0, 60) }));
        return;
      }
      endTerminalWatch();   // belt and braces — guarantees the watch never survives past its own turn even if some in-between event was missed
      active.instance.stopAction();
      active.instance.setState(ok ? 'success' : 'error');
      // A bubble appears automatically here — once, right as the turn
      // actually finishes, not on a repeating timer and not requiring a
      // hover to ever see it. Prefers the model's OWN aside for this
      // specific turn (backend's _extract_and_strip_markers — genuinely
      // written by the LLM in the same generation, not templated) and
      // only falls back to the static pool when the model didn't include
      // one. Cached onto lastBubble — every hover from now until the NEXT
      // turn finishes shows this exact same text, not a fresh random pick
      // (see liveHoverText() above). 18s, not the original 4.2s — long
      // enough to actually read without needing to hover for it, still
      // fades out on its own rather than sitting there forever.
      active.lastBubble = bubble || pickDoneMessage(ok);
      showBubble(active.span, active.lastBubble, { duration: 18000 });
      setTimeout(() => {
        if (active && active.cell === cell) active.instance.setState('idle');
      }, 1100);
    },
  };

  // Kept as a standalone function (not inlined into onAgentEvent above) so
  // the settings-changed listener can re-apply a REMEMBERED event the same
  // way a live one would be applied, without duplicating this whole
  // state/action table a second time.
  const lastEventForCell = new WeakMap();
  function applyAgentEvent(kind, toolName) {
    if (!active) return;
    if (kind === 'thinking') {
        endTerminalWatch();   // back to LLM reasoning between tool calls — the terminal streak (if any) is over
        active.instance.setState('thinking');
        active.instance.stopAction();   // a lingering technical-action flourish from the PREVIOUS tool call shouldn't keep playing into a fresh thinking burst
      } else if (kind === 'tool') {
        // A DIFFERENT tool breaks a run_command streak — but another
        // run_command right after one doesn't: that's exactly the
        // "multiple terminal tools in a single loop" case the cumulative
        // clock exists for, so this deliberately does NOT touch it.
        if (toolName !== 'run_command') endTerminalWatch();
        active.instance.setState(stateForTool(toolName), { activity: toolName });
        const action = actionForTool(toolName);
        // One-shot here — this fires the instant the call is recognized,
        // before we know whether it's even gated. The looping version
        // below is what actually covers "the user hasn't clicked Allow
        // yet" (see the THE BUG THIS FIXES comment).
        if (action) active.instance.playAction(action);
      } else if (kind === 'waiting') {
        // THE BUG THIS FIXES (round 1): this used to unconditionally
        // reset to the generic 'waiting' state/no-action, which fired
        // right after the 'tool' event above had JUST set e.g.
        // 'reviewing'+'find-bug' for the tool now asking for approval —
        // erasing that state in the exact instant the approval card
        // appears, which is the one moment the user is actually looking
        // at it. A gate WITH a known tool (ev.tool_name, forwarded as
        // toolName here) re-applies that same tool's state/action.
        //
        // THE BUG THIS FIXES (round 2): a technical action plays once
        // (its own fixed ~6-7s duration) and stops — but an approval card
        // can sit unanswered far longer than that if the user doesn't
        // click right away, and the flourish stopping made it look like
        // nothing was happening any more, mid-request. `loop: true` here
        // keeps it repeating for as long as the card is actually up;
        // 'tool_result'/resolve() (see stream.js) both send 'tool-done'
        // the moment it's answered, which stops the loop below.
        // `gated: true` on both branches — an open approval gate, any
        // tool or none. The CHARACTER reads `stateForTool`/the loop to
        // decide which pose to hold; ambient.js instead uses `gated`
        // itself to freeze exactly where it already was, ignoring the
        // rest of the payload — see that file's own comment on
        // setState() for why "stop the movement" means literally that,
        // not "switch to a different frozen pose."
        if (toolName) {
          active.instance.setState(stateForTool(toolName), { activity: toolName, gated: true });
          const action = actionForTool(toolName);
          if (action) active.instance.playAction(action, { loop: true });
        } else {
          active.instance.setState('waiting', { gated: true });
          active.instance.stopAction();
        }
      } else if (kind === 'executing') {
        // A gate just got Allowed (or was already session-approved) — the
        // tool is genuinely running now, not just being proposed/waited
        // on. Always 'laptop' regardless of which tool, on purpose: the
        // more specific flourish (present-code/build-feature/find-bug)
        // already did its job during the propose/wait phase above — this
        // is deliberately the generic "actually doing the work right now"
        // signal, the same one run_command already used the whole time
        // (nothing terminal-specific needed — see TOOL_ACTION_VARIANTS'
        // own comment). Loops until 'tool-done' (tool_result, or the next
        // gate's own resolve()) confirms it's actually finished.
        active.instance.setState(stateForTool(toolName), { activity: toolName });
        active.instance.playAction('laptop', { loop: true });
        if (toolName === 'run_command') beginTerminalWatch(active.span);
      } else if (kind === 'tool-done') {
        active.instance.stopAction();   // stops a looping flourish from 'waiting'/'executing' above the moment it's actually answered/finished
        // Belt-and-braces resume: APPROVE already resumes naturally (it
        // sends 'executing' next, a normal non-gated setState call that
        // un-pauses ambient on its own) — but a straight DENY routes
        // through 'tool-done' with no further setState call at all, which
        // would otherwise leave ambient frozen until whatever the model
        // happens to do next. Optional-chained — the character has no
        // such method and doesn't need one; a no-op there.
        active.instance.resumeMotion?.();
        // Deliberately NOT endTerminalWatch() here — this fires after
        // EVERY individual tool_result, including each command inside a
        // run_command loop. Ending the watch here would reset the
        // cumulative clock between every command in that loop instead of
        // letting it accumulate — see the terminal-watch comment above.
        // The watch ends on whatever comes NEXT: another run_command
        // extends it, anything else (a different tool, fresh thinking,
        // a retry, or the turn finishing) ends it.
      } else if (kind === 'retrying') {
        endTerminalWatch();
        // Mirrors the existing amber ".turn-meta.retrying" text treatment
        // (a failed call automatically retrying, with a live countdown) —
        // the closest real CODING_STATE for "something just went wrong,
        // trying again" is 'error', not a fabricated new state. No
        // technical action here: an attempted-and-failed API call isn't a
        // "tool doing something" moment, it's the model connection itself
        // hiccupping — a flourish would misrepresent what's happening.
        active.instance.setState('error');
        active.instance.stopAction();
      }
  }

  // Settings > Avatar's switches can be flipped while something is already
  // on screen — react immediately rather than waiting for the next natural
  // mount/bubble call.
  // Shared by the 'live' toggle coming back ON and by an 'style' change
  // while something is already mounted — both boil down to the same
  // question: "given whatever's really happening in the active
  // conversation right now, what SHOULD be mounted?" re-derived fresh
  // rather than trying to patch the existing instance in place (a style
  // switch needs a real remount anyway — ambient.js and the character are
  // two different rendering backends, there's no in-place conversion
  // between them).
  function remountLiveNow() {
    const cv = window.__kryexActiveConv?.();
    if (!cv) return;
    if (cv.running && cv.liveCell) {
      // A turn is genuinely in flight — mount fresh (starts at the
      // generic 'thinking' pose) then IMMEDIATELY re-apply whatever the
      // real most-recent event for this exact cell was, so it reads as
      // "was on the whole time," not "just woke up confused."
      mountLive(cv.liveCell);
      const last = lastEventForCell.get(cv.liveCell);
      if (last) applyAgentEvent(last.kind, last.toolName);
    } else {
      mountIdleForConv(cv);
    }
  }

  window.addEventListener('kryex:avatar-settings-changed', (e) => {
    const { key, on } = e.detail || {};
    if (key === 'dashboard') {
      if (!on) unmountDashboard();
      else if (document.querySelector('.home-dash')) mountDashboard();   // dashboard is the visible view right now — bring it back without waiting for the next navigation
    } else if (key === 'live') {
      if (!on) { demoteActive(); return; }
      remountLiveNow();   // coming back ON — re-derive the right thing to show right now instead of leaving nothing mounted until the next event
    } else if (key === 'style') {
      if (liveAvatarOn()) remountLiveNow();   // swap character <-> ambient immediately if something's already showing; a no-op if live is off (nothing mounted to swap)
    } else if (key === 'bubbles') {
      if (!on) hideBubble();
    }
  });
})();
