/* ═══════════════════════════════════════════════════════════════════════
   KRYEX CODE — Interface hints, JS escape hatch (data-tip-js).

   THE BUG THIS FIXES: an earlier version of this file invented its OWN
   floating-tooltip element/style from scratch, not realizing this app
   already had one — shell.css's `.kryex-float-tip`, built for exactly
   this "the generic [data-tip]::after can't be used here" situation
   (originally for terminal.js's tabs, clipped by their own scroll
   container). Both fired on the same elements at once — a real, visible
   double-tooltip bug. Consolidated onto the existing component instead of
   running a second one: same visual language as terminal.js's tabs, one
   design for "needs smarter positioning than the plain version," not two.

   Scoped to `[data-tip-js]` specifically, NOT the bare `[data-tip]` shell.css
   already owns — this must never also intercept ws-badge or .term-tab,
   which already have their own correct handling (shell.css's own ::after
   for the badge, terminal.js's own delegated listener for tabs). Every
   control THIS file drives needs the escape hatch for one of two reasons:
   sits hard against a screen edge the plain always-below-left anchor can't
   avoid overflowing past (the titlebar icons, a popover already opened at
   that edge), or clips its own ::after outright via `overflow: hidden`
   (.mode-chip's shimmer effect) — see shell.css's own comment on
   `[data-tip][data-tip-js]::after { content: none; }` for the full list.

   `data-tip` (the text) / `data-tip-pos` (preferred side: top/bottom/left/
   right, default top) are set by every caller exactly as before; this
   file only reads and positions them. */
(() => {
  let el = null;
  function tipEl() {
    if (el) return el;
    el = document.createElement('div');
    el.className = 'kryex-float-tip';
    document.body.appendChild(el);
    return el;
  }

  function show(target) {
    if (window.__kryexUiTipsEnabled && !window.__kryexUiTipsEnabled()) return;
    if (targetBlocked(target)) return;
    const text = target.getAttribute('data-tip');
    if (!text) return;
    const card = tipEl();
    card.textContent = text;
    card.classList.remove('show');   // reset any in-flight transition before repositioning
    // Bypass permissions specifically — same amber "this is a real risk"
    // treatment as the retry tooltip elsewhere (#retry-tip's inset warn
    // ring), not the plain neutral card every other tooltip uses. Driven
    // by the target itself (permissions.js sets this only on the chip
    // while it's actually in Bypass), never a hardcoded text match.
    card.classList.toggle('warn', target.hasAttribute('data-tip-warn'));

    const rect = target.getBoundingClientRect();
    const gap = 7;   // same offset terminal.js's own float-tip already uses
    const cardW = card.offsetWidth || 200;
    const cardH = card.offsetHeight || 36;

    // Preferred side, then flip if it would overflow the viewport — this
    // is what the plain CSS version could never do, and the actual fix
    // for the Browser-icon-clipped-at-the-right-edge report.
    let side = target.getAttribute('data-tip-pos') || 'top';
    if (side === 'top' && rect.top - cardH - gap < 4) side = 'bottom';
    else if (side === 'bottom' && rect.bottom + cardH + gap > window.innerHeight - 4) side = 'top';
    else if (side === 'right' && rect.right + cardW + gap > window.innerWidth - 4) side = 'left';
    else if (side === 'left' && rect.left - cardW - gap < 4) side = 'right';

    let left, top;
    if (side === 'right')       { left = rect.right + gap; top = rect.top + rect.height / 2 - cardH / 2; }
    else if (side === 'left')   { left = rect.left - cardW - gap; top = rect.top + rect.height / 2 - cardH / 2; }
    else if (side === 'bottom') { top = rect.bottom + gap; left = rect.left + rect.width / 2 - cardW / 2; }
    else                        { top = rect.top - cardH - gap; left = rect.left + rect.width / 2 - cardW / 2; }

    // Clamp — top/bottom placements center on the target, which is
    // exactly what overflowed off the right edge for a titlebar icon;
    // this keeps the whole card on screen instead of trusting the
    // centered math blindly.
    left = Math.max(4, Math.min(left, window.innerWidth - cardW - 4));
    top = Math.max(4, Math.min(top, window.innerHeight - cardH - 4));
    card.style.left = `${Math.round(left)}px`;
    card.style.top = `${Math.round(top)}px`;
    card.classList.add('show');
  }
  function hide() { el?.classList.remove('show'); }

  // THE BUG THIS FIXES: paired mouseover/mouseout (the first version of
  // this listener) left the card stuck up after a click in some real
  // clicking sequences — same underlying class of bug stream.js's retry
  // tooltip already hit and fixed the same way (see that file's own
  // comment): a paired enter/leave pair can desync from what's actually
  // under the cursor. Rebuilt as a single self-correcting `mousemove`
  // handler instead — it re-evaluates the real hovered target on every
  // pixel of movement rather than trusting one enter event to still be
  // valid, so there's no separate state to fall out of sync in the first
  // place. `currentTarget` is this file's own record of what that
  // handler last decided was hovered; mousedown (below) clears it
  // immediately and unconditionally on click, which is now the ONLY
  // thing that has to reliably close it — no race with a stale timer.
  let currentTarget = null, showTimer = null;
  // THE BUG THIS FIXES: a trigger's tooltip kept showing even AFTER its own
  // click had already opened what it opens — confirmed live for BOTH kinds
  // of "thing a trigger opens" this app has: a popover (mode-menu) AND a
  // side pane (Compression history's #pane-memory). The popover check
  // alone (the ORIGINAL version of this function) covered the first case
  // but had never heard of the second — panes don't use the .popover class
  // at all, so a pane being open was invisible to it entirely.
  //   - popovers (mode-menu, dock-menu, …): share a `.popover.open` class.
  //   - side panes (Terminal/Browser/Compression, the dock-menu's own
  //     panes): prototype.js's syncPaneToggleActive() already toggles a
  //     `.pane-active` class on the TRIGGER BUTTON ITSELF the moment its
  //     own pane becomes visible — reused directly here instead of
  //     re-deriving pane visibility a second, possibly-drifting way.
  // An item genuinely INSIDE an open popover (target.closest('.popover')
  // is truthy — e.g. the dock menu's own Files/Background tasks/…) is NOT
  // a trigger and keeps its tooltip regardless of either check; that's the
  // one already confirmed working correctly.
  function targetBlocked(target) {
    if (target.closest('.popover')) return false;
    if (target.classList.contains('pane-active')) return true;
    return !!document.querySelector('.popover.open');
  }
  document.addEventListener('mousemove', (e) => {
    const target = e.target?.closest?.('[data-tip-js]');
    if (target === currentTarget) return;   // still the same element (or still nothing) — nothing to change
    clearTimeout(showTimer);
    currentTarget = target;
    if (!target || targetBlocked(target)) { hide(); return; }
    showTimer = setTimeout(() => { if (currentTarget === target) show(target); }, 350);
  });
  document.addEventListener('focusin', (e) => {
    const target = e.target?.closest?.('[data-tip-js]');
    if (target && !targetBlocked(target)) { currentTarget = target; show(target); }
  });
  document.addEventListener('focusout', (e) => {
    if (e.target?.closest?.('[data-tip-js]')) hide();
  });
  // Turning the capability off mid-hover shouldn't leave the card stuck up.
  window.addEventListener('kryex:ui-tips-changed', (e) => { if (!e.detail?.on) hide(); });
  // A scroll anywhere invalidates the anchored position instantly — hide
  // rather than let it float over content it no longer actually points at.
  document.addEventListener('scroll', hide, true);
  // Clicking the permission-mode chip opened its menu WHILE the hover card
  // stayed up, sitting on top of the menu's own rows (real report, live:
  // "Bypass permissions" was unreadable underneath it). A tooltip's entire
  // job is "you're considering hovering this, here's what it does" — the
  // instant it's actually clicked, that job is done and it must not linger
  // to fight whatever the click opened. Capture phase so this runs BEFORE
  // the click's own handler opens the menu/popover, same "mousedown hides
  // it" rule terminal.js's own float-tip already follows for its tabs.
  // Resets `currentTarget` too — without that, the mousemove handler above
  // sees no actual target CHANGE on the next move (cursor never left) and
  // would never reach the code path that hides anything.
  document.addEventListener('mousedown', () => { clearTimeout(showTimer); currentTarget = null; hide(); }, true);
  // THE ACTUAL FIX for "still doesn't vanish the instant I click, only
  // once I move away and back": mousedown hiding it depends on this
  // listener actually winning whatever event-ordering race exists against
  // the click's own handler in the real app — real report says that race
  // isn't reliably won there even though it always was in testing here.
  // Rather than keep tuning event timing, react to the thing that's
  // actually true the instant it becomes true: prototype.js's togglePane()
  // fires `kryex:pane-toggled` on EVERY pane open/close, unconditionally,
  // no matter what triggered it or how the mouse events around the click
  // were ordered. Hiding here needs no guessing — the pane state itself
  // just changed, so anything explaining "what does clicking this DO" is
  // now stale by definition. Resets `currentTarget` for the same reason
  // the mousedown handler above does.
  window.addEventListener('kryex:pane-toggled', () => { clearTimeout(showTimer); currentTarget = null; hide(); });
  // Same fix, same reasoning, for popovers (mode-menu, dock-menu, …) —
  // they don't dispatch an event on open the way panes do, but every one
  // of them opens by adding the shared `open` class (see prototype.js's
  // popovers array and panels.js's dock-menu handler). A MutationObserver
  // on `class` sees that the INSTANT it happens, same as kryex:pane-toggled
  // does for panes — reacting to the real state change directly instead of
  // trying to win a race against whatever click handler set it.
  // Scoped to .popover elements specifically (not any element that
  // happens to use the same "open" class name — side chat, the bypass
  // confirm scrim, etc. all do too, and aren't what a tooltip's trigger
  // opens) — attribute-only observation is cheap even at document scope,
  // but this keeps it from ever reacting to the wrong kind of "open".
  new MutationObserver((mutations) => {
    if (mutations.some(m => m.target.classList?.contains('popover') && m.target.classList.contains('open'))) {
      clearTimeout(showTimer); currentTarget = null; hide();
    }
  }).observe(document.body, { attributes: true, attributeFilter: ['class'], subtree: true });
})();
