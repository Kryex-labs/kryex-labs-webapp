/* ═══════════════════════════════════════════════════════════════════════
   KRYEX CODE — "How is Kryex doing this session?  Bad · Fine · Good  ×"   (window.__kryexRating)

   Once per session, under a finished reply:
     • after the Nth reply of the session (Kryex staff choose N; 3 by default), or right after a reply that failed
       or was stopped (also staff-switchable) — whichever comes first;
     • never while Kryex is still working, never twice in one session: answering, × or simply sending the next
       message all count as "asked" (remembered across restarts);
     • one click sends the rating (Kryex Cloud /v1/ratings via the backend's /account/rating): the session's own id,
       how many replies it had, the model and effort, the app version, and the person's clock and time zone.
       Never the conversation itself. Who, which device and which network are added by Kryex Cloud.
     • then a small "Tell us more?" box: a few optional words, or "Add a screenshot and logs…", which opens the usual
       report dialog already linked to this rating.

   Text goes through the phrase translator (i18n.js), so it follows the UI language. No-op outside Electron.
   ═══════════════════════════════════════════════════════════════════════ */
(() => {
  'use strict';
  if (typeof window.kryex === 'undefined' && !window.__kryexRatingForceEnable) return;
  const STORE = 'kryex.sessionRating.v1';
  const CONFIG_TTL = 60 * 60 * 1000;
  const MAX_REMEMBERED = 800;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const CHOICES = [{ id: 'bad', label: 'Bad' }, { id: 'fine', label: 'Fine' }, { id: 'good', label: 'Good' }];

  let config = { enabled: true, after_replies: 3, on_error: true, at: 0, signedOut: false };
  let configLoading = null;

  /* ── memory: which sessions were already asked ─────────────────────── */
  function readStore() {
    try { const v = JSON.parse(localStorage.getItem(STORE) || '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; }
  }
  function remember(convId, state) {
    if (!convId) return;
    const all = readStore();
    all[convId] = { s: state, t: Date.now() };
    const keys = Object.keys(all);
    if (keys.length > MAX_REMEMBERED) keys.sort((a, b) => (all[a].t || 0) - (all[b].t || 0)).slice(0, keys.length - MAX_REMEMBERED).forEach((k) => delete all[k]);
    try { localStorage.setItem(STORE, JSON.stringify(all)); } catch { /* storage full or blocked: worst case we ask again */ }
  }
  const asked = (convId) => !!readStore()[convId];

  /* ── when to ask (Kryex staff decide) ──────────────────────────────── */
  function loadConfig(force) {
    if (!force && Date.now() - config.at < CONFIG_TTL) return Promise.resolve(config);
    if (configLoading) return configLoading;
    configLoading = (async () => {
      try {
        const { body } = await window.__rpc('POST', '/account/rating-config', {});
        config = { enabled: body.enabled !== false, after_replies: Math.max(1, Number(body.after_replies) || 3),
                   on_error: body.on_error !== false, at: Date.now(), signedOut: !!body.signed_out };
      } catch { config.at = Date.now() - CONFIG_TTL + 5 * 60 * 1000; }   // backend not ready: try again in 5 min
      configLoading = null;
      return config;
    })();
    return configLoading;
  }

  /* ── facts about the session (small, plain; never the content) ─────── */
  function facts(cv, trigger) {
    let model = null, effort = '';
    try { model = window.__kryexActiveModelInfo?.() || null; } catch { /* models.js not loaded */ }
    try { effort = (model?.id && window.__kryexEffortFor?.(model.id, cv?.convId)) || ''; } catch { /* no effort levels */ }
    let tz = '';
    try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch { /* old runtime */ }
    const now = new Date();
    const off = -now.getTimezoneOffset();
    const pad = (n) => String(Math.floor(Math.abs(n))).padStart(2, '0');
    const local = new Date(now.getTime() + off * 60000).toISOString().slice(0, 19) + (off >= 0 ? '+' : '-') + pad(off / 60) + ':' + pad(off % 60);
    return {
      conv_id: cv?.convId || '', reply_count: replyCount(cv), trigger,
      model: model ? (model.label || model.model_id || '') : '', provider: model?.provider || '', effort,
      client_time: local, time_zone: tz, locale: (document.documentElement.lang || navigator.language || '').slice(0, 20),
      client_id: (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2)),
    };
  }
  const replyCount = (cv) => (cv?.inner ? cv.inner.querySelectorAll('.cell-assistant').length : 0);

  /* ── the bar ───────────────────────────────────────────────────────── */
  let bar = null;            // the one bar on screen: { el, cv, convId, trigger, ratingId, rating }

  function removeBar() { if (bar?.el?.isConnected) bar.el.remove(); bar = null; }

  function show(cv, cell, trigger) {
    removeBar();
    const el = document.createElement('div');
    el.className = 'kx-rate';
    el.setAttribute('role', 'group');
    el.setAttribute('aria-label', 'How is Kryex doing this session?');
    el.innerHTML = `
      <span class="kx-rate-q">How is Kryex doing this session?</span>
      <span class="kx-rate-choices">${CHOICES.map((c) => `<button type="button" class="kx-rate-btn" data-rate="${c.id}">${c.label}</button>`).join('')}</span>
      <button type="button" class="kx-rate-x btn btn-icon btn-sm" data-rate-x title="Dismiss" aria-label="Dismiss"><svg class="ico ico-sm"><use href="#i-x"/></svg></button>`;
    const anchor = cell?.root && cell.root.isConnected ? cell.root : null;
    if (anchor) anchor.after(el); else if (cv?.inner) cv.inner.appendChild(el); else return;
    bar = { el, cv, convId: cv.convId, trigger, ratingId: null, rating: '' };
    remember(cv.convId, 'shown');           // shown = asked: once per session, whatever happens next
    el.addEventListener('click', onBarClick);
  }

  async function onBarClick(e) {
    if (!bar) return;
    if (e.target.closest('[data-rate-x]')) { remember(bar.convId, 'dismissed'); removeBar(); return; }
    const b = e.target.closest('[data-rate]');
    if (b) { await send(b.dataset.rate); return; }
    if (e.target.closest('[data-rate-retry]')) await send(bar.rating);
  }

  async function send(rating) {
    const cur = bar;
    if (!cur || cur.sending) return;
    cur.sending = true; cur.rating = rating;
    cur.el.querySelectorAll('.kx-rate-btn').forEach((x) => { x.disabled = true; x.classList.toggle('on', x.dataset.rate === rating); });
    let res = null;
    try { res = (await window.__rpc('POST', '/account/rating', { rating, ...facts(cur.cv, cur.trigger) })).body; } catch (err) { res = { ok: false, error: err.message }; }
    cur.sending = false;
    if (bar !== cur) return;
    if (!res || !res.ok) {
      if (res?.signed_out) { remember(cur.convId, 'signed_out'); removeBar(); return; }
      cur.el.innerHTML = `<span class="kx-rate-q kx-rate-err">Couldn't send your rating.</span>
        <button type="button" class="btn btn-sm kx-rate-retry" data-rate-retry>Try again</button>
        <button type="button" class="kx-rate-x btn btn-icon btn-sm" data-rate-x title="Dismiss" aria-label="Dismiss"><svg class="ico ico-sm"><use href="#i-x"/></svg></button>`;
      return;
    }
    cur.ratingId = res.id;
    remember(cur.convId, 'rated');
    tellMore(cur);
  }

  function tellMore(cur) {
    cur.el.classList.add('kx-rate-more');
    cur.el.innerHTML = `
      <div class="kx-rate-more-head">
        <span class="kx-rate-done"><svg class="ico ico-sm"><use href="#i-check"/></svg><span>Thanks! Tell us more?</span></span>
        <button type="button" class="kx-rate-x btn btn-icon btn-sm" data-rate-x title="Dismiss" aria-label="Dismiss"><svg class="ico ico-sm"><use href="#i-x"/></svg></button>
      </div>
      <textarea class="kx-rate-text" rows="2" maxlength="2000" placeholder="What worked, and what didn't? (optional)" aria-label="Tell us more"></textarea>
      <div class="kx-rate-actions">
        <button type="button" class="btn btn-sm btn-ghost kx-rate-report" data-rate-report><svg class="ico ico-sm"><use href="#i-bug"/></svg><span>Add a screenshot and logs…</span></button>
        <span class="kx-rate-spacer"></span>
        <button type="button" class="btn btn-sm btn-ghost" data-rate-later>Not now</button>
        <button type="button" class="btn btn-sm btn-primary" data-rate-send disabled>Send</button>
      </div>
      <div class="kx-rate-msg" role="status" aria-live="polite"></div>`;
    const ta = cur.el.querySelector('.kx-rate-text');
    const sendBtn = cur.el.querySelector('[data-rate-send]');
    ta.addEventListener('input', () => { sendBtn.disabled = !ta.value.trim(); });
    ta.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && ta.value.trim()) { e.preventDefault(); sendComment(cur); }
      if (e.key === 'Escape') { e.preventDefault(); removeBar(); }
    });
    cur.el.removeEventListener('click', onBarClick);
    cur.el.addEventListener('click', (e) => {
      if (e.target.closest('[data-rate-x]') || e.target.closest('[data-rate-later]')) { removeBar(); return; }
      if (e.target.closest('[data-rate-send]')) { sendComment(cur); return; }
      if (e.target.closest('[data-rate-report]')) {
        const text = ta.value.trim();
        removeBar();
        try {
          window.__kryexReport?.open({ kind: cur.rating === 'bad' ? 'bug' : 'idea', prefill: text, ratingId: cur.ratingId, source: 'session-rating' });
        } catch { /* the report dialog isn't loaded */ }
      }
    });
    ta.focus({ preventScroll: true });
    try { cur.el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch { /* old runtime */ }
  }

  async function sendComment(cur) {
    const ta = cur.el.querySelector('.kx-rate-text');
    const btn = cur.el.querySelector('[data-rate-send]');
    const msg = cur.el.querySelector('.kx-rate-msg');
    const text = ta.value.trim();
    if (!text || !cur.ratingId) return;
    btn.disabled = true; ta.disabled = true;
    let res = null;
    try { res = (await window.__rpc('POST', '/account/rating-comment', { id: cur.ratingId, comment: text })).body; } catch (err) { res = { ok: false, error: err.message }; }
    if (bar !== cur) return;
    if (!res || !res.ok) {
      btn.disabled = false; ta.disabled = false;
      msg.className = 'kx-rate-msg err'; msg.textContent = res?.error || "Couldn't send. Try again.";
      return;
    }
    cur.el.classList.remove('kx-rate-more');
    cur.el.innerHTML = `<span class="kx-rate-done"><svg class="ico ico-sm"><use href="#i-check"/></svg><span>Thanks — that helps us improve Kryex.</span></span>`;
    setTimeout(() => { if (bar === cur) removeBar(); }, 4000);
  }

  /* ── hooks from stream.js ──────────────────────────────────────────── */
  async function onTurnEnd(cell, info = {}) {
    const cv = cell?.conv;
    if (!cv || !cv.convId || bar) return;
    if (asked(cv.convId)) return;
    const cfg = await loadConfig();
    if (!cfg.enabled || cfg.signedOut) return;
    if (cv.running || asked(cv.convId)) return;           // a new turn started while the config loaded
    const n = replyCount(cv);
    const bad = !!(info.aborted || info.failed);
    let trigger = '';
    if (bad && cfg.on_error && n >= 1) trigger = info.aborted ? 'stopped' : 'error';
    else if (n >= cfg.after_replies) trigger = 'replies';
    if (!trigger) return;
    if (window.__kryexCurrentConvId && window.__kryexCurrentConvId() !== cv.convId) return;   // not the session on screen
    show(cv, cell, trigger);
  }
  // The person sent the next message: an unanswered question goes away (it was asked; once per session).
  function onTurnStart(cv) { if (bar && (!cv || bar.convId === cv.convId) && !bar.ratingId) removeBar(); }
  window.addEventListener('kryex:conv-activated', () => { if (bar && !bar.ratingId) removeBar(); });
  window.addEventListener('kryex:account-changed', () => { config.at = 0; });
  setTimeout(() => loadConfig(), 8000);

  window.__kryexRating = {
    onTurnEnd, onTurnStart, loadConfig,
    // tests
    __state: () => ({ bar: bar ? { convId: bar.convId, trigger: bar.trigger, ratingId: bar.ratingId, rating: bar.rating } : null, config, store: readStore() }),
    __reset: () => { removeBar(); try { localStorage.removeItem(STORE); } catch { } config.at = 0; },
  };
})();
