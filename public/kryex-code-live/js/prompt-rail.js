/* ═══════════════════════════════════════════════════════════════════════
   KRYEX CODE — Prompt rail: a minimap of USER TURNS, not of scroll pixels.

   A vertical column of short horizontal dashes in the gutter left of the
   message column — one dash per user prompt, tightly and evenly spaced
   regardless of how much content each turn actually rendered. A
   conversation with three huge replies and one with thirty short ones
   both read as "where am I, turn-wise", not "how far down the page".

   Three behaviours:
     • Scroll-spy — whichever turn is currently in view gets the
       highlighted dash, via IntersectionObserver (never hand-rolled
       scroll-position math).
     • Dock-style magnify — the dash nearest the pointer grows WIDER from
       its own centre (both directions at once), tapering smoothly with
       distance.
     • Hover preview — a floating card with that turn's own text; click
       scrolls straight to it.

   ── Why this element lives in .center and not inside #stream ──
   Two independent reasons, both of which made every earlier attempt
   invisible in the real app no matter how many times it was restarted:
     1. activate() calls `streamEl.replaceChildren(cv.inner)` on every
        session switch — that deletes EVERY child of #stream, so a rail
        parked in there was destroyed the first time any session opened.
     2. #stream masks its own top 28px to transparent (the scroll fade),
        so anything positioned up there would be faded out anyway.
   Anchoring to .center (which is never replaceChildren'd and has no mask)
   avoids both. positionRail() below keeps it aligned to #stream's real
   box, so it still behaves as if it belonged to the stream.
   ═══════════════════════════════════════════════════════════════════════ */
(() => {
  // Version marker — printed once on load so a DevTools check can confirm
  // the file actually being served matches what's on disk, rather than a
  // stale cached copy (Electron caches by URL+query, so a changed file
  // with an unchanged ?v=N is served from cache even across restarts).
  const PROMPT_RAIL_VERSION = 'v8-peak-anchor';
  console.info(`[kryex] prompt-rail.js loaded — ${PROMPT_RAIL_VERSION}`);

  const streamEl = document.getElementById('stream');
  const railEl   = document.getElementById('prompt-rail');
  const centerEl = streamEl?.closest('.center');
  if (!streamEl || !railEl || !centerEl) {
    console.warn('[kryex] prompt-rail: #stream / #prompt-rail / .center missing — nothing to attach to.');
    return;
  }
  if (railEl.parentElement !== centerEl) {
    // Defensive: if index.html ever regresses to nesting the rail inside
    // #stream, relocate it rather than silently dying on the next
    // replaceChildren (see the header comment).
    centerEl.appendChild(railEl);
    console.warn('[kryex] prompt-rail: relocated #prompt-rail into .center (it must not live inside #stream).');
  }

  const DEBUG = false;  // low-frequency logging; turn on to debug the rail
  const log = (...a) => { if (DEBUG) console.debug('[kryex:prompt-rail]', ...a); };

  /* Resting/peak dash widths are RANGES here, clamped per-layout in
     positionRail() based on how much room the current window actually
     has. Wide window (dock closed, generous gutter): full 14->30 bulge.
     Squeezed window: everything scales down together so the rail never
     feels over-sized in a narrow chat. */
  const BASE_W_MAX = 14, BASE_W_MIN = 10;
  const PEAK_W_MAX = 30, PEAK_W_MIN = 18;

  // Falloff reach. Wide enough that several dashes either side of the
  // cursor are always in play - the shape reads as one elevation mountain
  // instead of a single dash popping out.
  const RADIUS  = 62;
  const GAP     = 9;    // px, spacing between capsules - FIXED, never
                        // compressed to fit. Overflow triggers scroll below.
  const MAX_RAIL_W = 44;// px, hit-area ceiling; the lane caps it further
  const MIN_RAIL_W = 20;// px, floor for the rail's own hit-area
  const INNER_PAD = 24; // px, .stream-inner's own left padding (--s-5) - the
                        // empty space the rail may safely borrow when the
                        // window is too narrow for a real gutter to exist
  const EDGE_GAP  = 12; // px, the least space between the rail and the chat column's left edge
  const MIN_LANE  = 22; // px, below this there is genuinely nowhere to sit
  const TEXT_GAP  = 16; // px, clear space kept between the rail's right
                        // edge and where message text starts - the user
                        // asked for more breathing room so capsules never
                        // crowd text. Yields on a tight lane (positionRail)
                        // rather than pushing the rail off-screen.
  const PAD_Y     = 12; // px, breathing room at the rail's top/bottom
  const SCROLL_INTO_VIEW_MARGIN = 24; // px, kept visible around the current
                        // dash when scroll-spy pulls a scrollable rail

  let currentCv = null;
  let ticks = [];       // [{ el, cellEl, top, text }]
  let observer = null;
  let previewEl = null;
  let trackEl = null;   // scrollable content box inside the rail
  let baseDashW = BASE_W_MAX;   // recomputed per layout - see positionRail()
  let peakDashW = PEAK_W_MAX;
  let railW = MAX_RAIL_W;
  let rafId = 0;
  let pendingY = null;  // latest pointer Y, consumed on the next frame
  let nearestIdx = -1;
  let scrollable = false;

  function ensurePreview() {
    if (previewEl) return previewEl;
    previewEl = document.createElement('div');
    previewEl.className = 'prail-preview';
    document.body.appendChild(previewEl);
    return previewEl;
  }

  // THE BUG THIS FIXES: a long prompt's text visibly overflowed the card
  // (cut off mid-word/mid-line instead of a clean truncation) for a real
  // long prompt — components.css's -webkit-line-clamp:4 is the only thing
  // that was ever capping it, and that alone isn't reliable enough for a
  // fixed-position card whose height (and thus its vertical-centering
  // transform) depends on that same clamp having already resolved. Cutting
  // the text itself, before it ever reaches the DOM, removes the ambiguity
  // entirely — the box can only ever need to hold what's already short
  // enough to fit, and a clean word-boundary "…" tells the user there's
  // more rather than an abrupt mid-word chop. The CSS clamp stays too, as
  // a second safety net for the rare single very-long word.
  const PREVIEW_MAX_CHARS = 175;
  function truncatePreviewText(raw) {
    const t = (raw || '').trim();
    if (!t) return '(empty prompt)';
    if (t.length <= PREVIEW_MAX_CHARS) return t;
    let cut = t.slice(0, PREVIEW_MAX_CHARS);
    const lastSpace = cut.lastIndexOf(' ');
    // Only back off to the last space if that doesn't throw away most of
    // the budget (a single freakishly long "word" with no spaces at all
    // would otherwise truncate to almost nothing).
    if (lastSpace > PREVIEW_MAX_CHARS * 0.6) cut = cut.slice(0, lastSpace);
    return cut.trimEnd() + '…';
  }

  function showPreviewFor(idx) {
    const t = ticks[idx];
    if (!t) return;
    const p = ensurePreview();
    // Only rewrite text when the target actually changes — re-setting it on
    // every pointer frame would thrash layout for no visible gain.
    if (nearestIdx !== idx) p.textContent = truncatePreviewText(t.text);
    const r = t.el.getBoundingClientRect();
    p.style.left = `${r.right + 12}px`;
    p.style.top  = `${r.top + r.height / 2}px`;
    p.classList.add('show');
  }
  const hidePreview = () => previewEl?.classList.remove('show');

  /* Smooth bell falloff — cosine, so influence eases in and out instead of
     ramping linearly. A linear ramp made each dash look like it was simply
     scaling on its own; this makes neighbouring dashes blend into a single
     continuous peak that slides with the cursor. 1 at the cursor, 0 at
     RADIUS, no hard edges anywhere between. */
  const influenceAt = (dist) =>
    dist >= RADIUS ? 0 : 0.5 * (1 + Math.cos(Math.PI * dist / RADIUS));

  function applyPeak(y) {
    let best = -1, bestDist = Infinity;
    for (let i = 0; i < ticks.length; i++) {
      const t = ticks[i];
      const dist = Math.abs(t.top - y);
      const infl = influenceAt(dist);
      const w = baseDashW + (peakDashW - baseDashW) * infl;
      t.el.style.width      = `${w}px`;
      t.el.style.marginLeft = `${-w / 2}px`;
      t.el.style.setProperty('--infl', infl.toFixed(3));
      if (dist < bestDist) { bestDist = dist; best = i; }
    }
    if (best !== -1) {
      // Mark THIS dash as the one whose text the preview card is showing.
      // Neighbouring bulged dashes stay in the same colour ramp so the
      // elevation shape still reads as one continuous peak - only this
      // single dash swaps to the bright highlight, which is the visual
      // cue that says "the card is for THIS turn, not any of the others".
      if (nearestIdx !== -1 && nearestIdx !== best && ticks[nearestIdx]) {
        ticks[nearestIdx].el.classList.remove('prail-peak');
      }
      ticks[best].el.classList.add('prail-peak');
      showPreviewFor(best);
      nearestIdx = best;
    }
  }

  function resetMagnify() {
    for (const t of ticks) {
      t.el.style.width      = `${baseDashW}px`;
      t.el.style.marginLeft = `${-baseDashW / 2}px`;
      t.el.style.setProperty('--infl', '0');
      t.el.classList.remove('prail-peak');
    }
    nearestIdx = -1;
  }

  function clearTicks() {
    railEl.innerHTML = '';
    trackEl = document.createElement('div');
    trackEl.className = 'prail-track';
    railEl.appendChild(trackEl);
    ticks = [];
    observer?.disconnect();
    observer = null;
  }

  function hide(why) {
    log(`hidden — ${why}`);
    railEl.classList.remove('visible');
    centerEl.classList.remove('has-prail');
  }

  function setupObserver() {
    observer = new IntersectionObserver((entries) => {
      // Among currently-intersecting cells, the one nearest the top of the
      // viewport is "what the user is looking at" — standard scroll-spy
      // tiebreak, keeps the highlight from flickering between two turns
      // that are both partly visible.
      let best = null;
      for (const e of entries) {
        if (e.isIntersecting && (!best || e.boundingClientRect.top < best.boundingClientRect.top)) best = e;
      }
      if (!best) return;
      const idx = ticks.findIndex(t => t.cellEl === best.target);
      if (idx === -1) return;
      ticks.forEach((t, i) => t.el.classList.toggle('prail-current', i === idx));
      // On a rail long enough to scroll, keep the in-view turn's own dash
      // visible - otherwise the highlight would silently sit somewhere the
      // user cannot see. Only nudges when off-screen (or in the fade zone
      // at the ends), so the rail is not constantly jumping.
      if (scrollable) {
        const t = ticks[idx];
        const viewTop    = railEl.scrollTop + SCROLL_INTO_VIEW_MARGIN;
        const viewBottom = railEl.scrollTop + railEl.clientHeight - SCROLL_INTO_VIEW_MARGIN;
        if (t.top < viewTop || t.top > viewBottom) {
          railEl.scrollTo({ top: t.top - railEl.clientHeight / 2, behavior: 'smooth' });
        }
      }
    }, { root: streamEl, threshold: [0, 0.5, 1], rootMargin: '-10% 0px -70% 0px' });
    ticks.forEach(t => observer.observe(t.cellEl));
  }

  /* Aligns the rail to #stream's real box and drops it into the empty lane
     left of the message text. Rects are read live rather than mirrored in
     CSS, so sidebar/dock resizing is tracked exactly.

     The lane is the gutter (.stream-inner is centred with a max-width, so
     a wide window leaves plenty) PLUS .stream-inner's own left padding,
     which is empty space in every layout. Folding the padding in is what
     keeps the rail working when the dock is open and the gutter collapses
     to zero — the earlier gutter-only rule made it silently vanish there.
     The bulge is then capped to the lane so a magnified dash can never
     reach the text. Returns the usable height, or 0 if there's truly no
     room. */
  function positionRail(streamInnerEl) {
    // While the rail shows, the transcript keeps a wider left lane for it (.center.has-prail), so the rail sits
    // with real space between it and the sidebar (or the window edge, sidebar collapsed) instead of flush against it.
    centerEl.classList.add('has-prail');
    const centerRect = centerEl.getBoundingClientRect();
    const streamRect = streamEl.getBoundingClientRect();
    const innerRect  = streamInnerEl.getBoundingClientRect();

    const gutter = Math.max(0, innerRect.left - streamRect.left);
    const pad    = parseFloat(getComputedStyle(streamInnerEl).paddingLeft) || INNER_PAD;
    const lane   = gutter + pad;
    if (lane < MIN_LANE) return 0;

    // Reserve clear breathing room between the rail and where message text
    // starts, so capsules never crowd the transcript. Scales the gap back
    // proportionally on a tight lane rather than shoving the rail off-screen.
    const textGap = Math.max(6, Math.min(TEXT_GAP, lane - MIN_RAIL_W));
    const usable  = Math.max(MIN_RAIL_W, lane - textGap);

    // Rail width - capped to the usable strip. The rail IS the hover
    // hit-area, so its width must never exceed that strip; any wider and it
    // would sit over the transcript and swallow clicks meant for messages.
    railW = Math.min(MAX_RAIL_W, usable);

    // Responsive capsule sizing. Wide window (lane roomy): full BASE/PEAK
    // range for the same premium feel as before. Squeezed window (dock open,
    // narrow chat): scaled down together so the rail never feels oversized.
    const scale = Math.max(0, Math.min(1, (usable - MIN_RAIL_W) / (MAX_RAIL_W - MIN_RAIL_W)));
    baseDashW = Math.round(BASE_W_MIN + (BASE_W_MAX - BASE_W_MIN) * scale);
    peakDashW = Math.round(PEAK_W_MIN + (PEAK_W_MAX - PEAK_W_MIN) * scale);
    peakDashW = Math.min(peakDashW, railW - 2);
    baseDashW = Math.min(baseDashW, peakDashW);

    // Right-align inside the usable strip: the rail's right edge lands
    // exactly `textGap` short of where text begins - EXCEPT when the
    // window is so wide (both side panels closed) that the transcript
    // centres itself far to the right. In that case following the text
    // would push the rail out into the middle of an empty area, which
    // looks like the rail is drifting rather than anchored. Cap the rail
    // to MAX_LEFT_OFFSET past the stream's own left edge - it stays near
    // the sidebar side, not chasing the centred text.
    const MAX_LEFT_OFFSET = 40;
    const laneRight = streamRect.left + lane;
    const rightAlignedLeft = laneRight - textGap - railW;
    let left = Math.min(rightAlignedLeft, streamRect.left + MAX_LEFT_OFFSET);
    // Never closer than EDGE_GAP to the chat column's own left edge (the side panel / window edge); give up rail
    // width rather than reach into the text.
    if (left < streamRect.left + EDGE_GAP) {
      left = streamRect.left + EDGE_GAP;
      railW = Math.max(MIN_RAIL_W - 6, Math.min(railW, laneRight - 4 - left));
      peakDashW = Math.min(peakDashW, railW - 2);
      baseDashW = Math.min(baseDashW, peakDashW);
    }
    railEl.style.width  = `${railW}px`;
    railEl.style.left   = `${left - centerRect.left}px`;
    railEl.style.top    = `${streamRect.top - centerRect.top}px`;
    railEl.style.height = `${streamRect.height}px`;
    return streamRect.height;
  }

  function refresh(cv) {
    if (!cv?.inner) return;
    currentCv = cv;
    clearTicks();

    // cv.inner IS the .stream-inner element (conv-store.js builds it with
    // that class), but tolerate either shape.
    const streamInnerEl = cv.inner.classList?.contains('stream-inner')
      ? cv.inner
      : (cv.inner.querySelector('.stream-inner') || cv.inner);

    const cells = [...cv.inner.querySelectorAll('.cell-user')];
    log(`refresh(${cv.convId}) — attached=${document.body.contains(streamInnerEl)}, turns=${cells.length}, streamW=${streamEl.clientWidth}`);

    if (cells.length < 2)                  return hide(`only ${cells.length} user turn(s), need 2+`);
    if (!document.body.contains(streamInnerEl)) return hide('conversation is not the attached/visible one');

    const railH = positionRail(streamInnerEl);
    if (!railH) return hide('no usable lane left of the message column');

    /* Fixed spacing at rest, exactly GAP between every capsule - the user
       explicitly asked for the gap NOT to shrink as more prompts arrive.
       Two regimes:
         1. Everything fits at GAP -> centre the group in the rail.
         2. Overflows -> stop centring, start the group at PAD_Y from the
            top, let the rail SCROLL instead. Older prompts scroll off the
            top (into the CSS mask fade), newer ones stay in the peak area
            near the bottom. */
    const n = cells.length;
    const totalH = GAP * (n - 1);
    scrollable = totalH + PAD_Y * 2 > railH;
    const startY = scrollable ? PAD_Y : (railH - totalH) / 2;
    const gap    = GAP;

    trackEl.style.height   = `${scrollable ? totalH + PAD_Y * 2 : railH}px`;
    railEl.style.overflowY = scrollable ? 'auto' : 'hidden';
    railEl.classList.toggle('scrollable', scrollable);

    cells.forEach((cellEl, i) => {
      const top = startY + i * gap;
      const tick = document.createElement('div');
      tick.className = 'prail-tick';
      tick.style.top        = `${top}px`;
      tick.style.width      = `${baseDashW}px`;
      tick.style.marginLeft = `${-baseDashW / 2}px`;
      tick.style.setProperty('--infl', '0');
      trackEl.appendChild(tick);
      ticks.push({
        el: tick, cellEl, top,
        text: cellEl.querySelector('.bubble')?.textContent || '',
      });
    });

    railEl.classList.add('visible');
    setupObserver();
    log(`shown - ${ticks.length} dashes, scrollable=${scrollable}, railH=${railH}, trackH=${scrollable ? totalH + PAD_Y * 2 : railH}`);
  }

  /* ── Pointer handling ────────────────────────────────────────────────
     Listened for on the RAIL, not on individual dashes. That distinction
     is the whole reason this now feels alive: a dash is 2px tall, so
     hanging the handler off the dashes meant the effect only fired in the
     rare frames where the cursor happened to land exactly on one — dead
     everywhere between them. The rail owns the pointer (dashes are
     pointer-events:none), so anywhere in the lane responds instantly and
     the peak tracks continuously as the cursor slides.

     Coalesced through requestAnimationFrame: mousemove can fire far more
     often than the screen refreshes, and writing every dash's style on
     each of those events is wasted layout work. One write per frame keeps
     it smooth under a long conversation. */
  function scheduleFrame() {
    if (rafId) return;
    rafId = requestAnimationFrame(() => {
      rafId = 0;
      if (pendingY !== null && ticks.length) applyPeak(pendingY);
    });
  }

  railEl.addEventListener('mousemove', (e) => {
    if (!ticks.length) return;
    railEl.classList.remove('settling');
    // + scrollTop maps the pointer into TRACK coordinates (what tick.top
    // is measured in) - otherwise the elevation peak would drift out of
    // alignment the moment a long, scrollable rail is scrolled.
    pendingY = e.clientY - railEl.getBoundingClientRect().top + railEl.scrollTop;
    scheduleFrame();
  });

  railEl.addEventListener('mouseleave', () => {
    pendingY = null;
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    railEl.classList.add('settling');   // slower easing back to flat
    resetMagnify();
    hidePreview();
  });

  // Clicking anywhere in the lane jumps to the nearest turn — not just a
  // direct hit on a 2px dash, which would be needlessly fussy to aim at.
  railEl.addEventListener('click', (e) => {
    if (!ticks.length) return;
    const y = e.clientY - railEl.getBoundingClientRect().top + railEl.scrollTop;
    let best = null, bestDist = Infinity;
    for (const t of ticks) {
      const d = Math.abs(t.top - y);
      if (d < bestDist) { bestDist = d; best = t; }
    }
    best?.cellEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });

  // Same resize signal that drives the rest of the layout (sidebar/dock
  // resizing changes #stream's box) — recomputes placement and visibility.
  new ResizeObserver(() => { if (currentCv) refresh(currentCv); }).observe(streamEl);

  // Fired by activate() on every session switch — see stream.js. Runs after
  // replaceChildren + hydration, so it always sees the final set of turns.
  window.addEventListener('kryex:conv-activated', (e) => {
    const cv = window.__kryexConvStore?.get(e.detail?.convId);
    if (cv) refresh(cv);
    else log(`conv-activated for ${e.detail?.convId} but Store.get() returned nothing`);
  });

  // A brand-new LIVE prompt has no event of its own — appendUserCell
  // (stream.js) calls this directly right after adding the cell.
  window.__kryexRefreshPromptRail = (cv) => {
    if (cv === currentCv || cv === window.__kryexConvStore?.active()) refresh(cv);
  };

  // Manual escape hatch for debugging from DevTools.
  window.__kryexPromptRailDebug = () => ({
    version: PROMPT_RAIL_VERSION,
    railInDom: document.body.contains(railEl),
    railParent: railEl.parentElement?.className,
    visible: railEl.classList.contains('visible'),
    tickCount: ticks.length,
    streamWidth: streamEl.clientWidth,
  });
})();
