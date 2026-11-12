/* ═══════════════════════════════════════════════════════════
   KRYEX CODE — Usage (Settings → Usage).

   A LIVE view of the limits your admin has set, and how much of each you have used:
   one bar per model that has its own limit, plus the shared limit that covers every
   other model. It shows "% used" and "% left", when each one resets, and lets you ask
   your admin for more (the admin gets the request on Access & quotas and can raise the
   limit or dismiss it — raising it answers the request, so it clears here by itself).

   Sourced from GET /v1/usage/limits on Kryex Cloud (license-authenticated, this user's
   own numbers only), via the local /account/limits bridge in kryex_account.py.

   It does NOT poll. The numbers are re-read only when something can have changed them:
     - the page is opened, or Refresh is pressed;
     - a Kryex model is used (the backend announces it with a `kryex_usage` event, sent only
       for gateway calls, so local / own-key models never touch the cloud from here);
     - the window comes back after 30 s or more away;
     - while a request for more is waiting on your admin, a quiet check every 45 s.
   The bars are patched in place (not redrawn) so they glide.

   Days are not a filter any more: this page is "where do I stand right now", not history.
   The per-model history on Settings → Models still reads window.__kryexGetUsageSummary,
   which stays exported at the bottom of this file.

   Dual mode (mirrors account.js/connections.js): HOST → real bridge via window.__rpc;
   PROTOTYPE → a simulated answer with the same shape.
   ═══════════════════════════════════════════════════════════ */
(() => {
  const HAS_HOST = typeof window.kryex !== 'undefined';
  const $  = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const TICK_MS = 15000;              // countdown labels only, no network
  const PENDING_CHECK_MS = 45000;     // only while a request is waiting on the admin
  const AFTER_USE_MS = [1500, 5000];  // the gateway records a call just after it answers, so look twice
  const STALE_MS = 30000;
  const fmt = (n) => (window.__kryexFmtTokens ? window.__kryexFmtTokens(n) : String(Math.round(Number(n) || 0)));

  /* Simulated /account/limits — identical shape to the real bridge response. */
  function simLimits() {
    const iso = (h) => new Date(Date.now() + h * 3600_000).toISOString();
    return {
      ok: true, tier: 'pro', tokens_today: 482_800, server_time: new Date().toISOString(),
      pool: { limit: 1_000_000, used: 120_000, mode: 'daily', hours: 24, source: 'baseline', reset_at: iso(9) },
      models: [
        { key: 'default-organization/xiaomi-mimo-v2-5', display_name: 'Xiaomi: MiMo-V2.5', scope: 'override', limit: 50_000, used: 41_000, hours: 24, mode: 'rolling', reset_at: iso(5.2), started: true },
        { key: 'default-organization/fake-open-mistral-7b', display_name: 'fake-open-mistral-7b', scope: 'model', limit: 500_000, used: 120_000, hours: 24, mode: 'rolling', reset_at: iso(21), started: true },
        { key: 'kryex/gemini-flash-lite', display_name: 'Gemini 3.1 Flash Lite', scope: 'pool', limit: 1_000_000, used: 120_000, hours: 24, mode: 'daily', reset_at: iso(9), started: true },
        { key: 'kryex/mistral-7b', display_name: 'Mistral 7B', scope: 'pool', limit: 1_000_000, used: 120_000, hours: 24, mode: 'daily', reset_at: iso(9), started: true },
      ],
      pending: [],
    };
  }
  async function apiLimits() {
    if (HAS_HOST) { const { body } = await window.__rpc('POST', '/account/limits', {}); return body; }
    return new Promise(r => setTimeout(() => r(simLimits()), 120));
  }
  async function apiRequestMore(modelKey) {
    // Asking for more of a model you already use (the server keeps one open request per model).
    if (HAS_HOST) { const { body } = await window.__rpc('POST', '/account/request-access', { model_key: modelKey, kind: 'more_usage' }); return body; }
    return new Promise(r => setTimeout(() => r({ ok: true, message: 'Request sent — your admin has been notified.' }), 250));
  }

  /* ── State ───────────────────────────────────────────────────────────── */
  const lim = {
    data: null, skew: 0, fetchedAt: 0, inflight: false, err: '',
    tickTimer: null, pendingTimer: null, useTimers: [],
    askOpen: false, askSel: new Set(), askBusy: false, askMsg: null,   // askMsg: {ok, text, failed:[...]}
    refreshing: false, sig: '',
  };
  const sectionOpen = () => window.__kryexCurrentSettingsSection?.() === 'usage';
  const content = () => $('#settings-content');
  const nowMs = () => Date.now() + lim.skew;

  /* ── Numbers → words ─────────────────────────────────────────────────── */
  function rowOf(m) {
    const limit = Number(m.limit) || 0, used = Number(m.used) || 0;
    if (!limit) return { ...m, limit: 0, used, pctUsed: 0, pctLeft: 100, state: 'none' };
    const full = used >= limit;
    // whole percentages that never lie: 99.6% used reads 99%, not 100%, and 0.2% used reads 1%
    const pctUsed = full ? 100 : Math.min(99, Math.ceil((used / limit) * 100));
    const pctLeft = 100 - pctUsed;
    // 'warn' from 70% used: the same point Kryex Code starts warning in the chat (code_agent _QUOTA_WARNING_PCT).
    const state = full ? 'full' : pctLeft <= 10 ? 'crit' : pctLeft <= 30 ? 'warn' : 'ok';
    return { ...m, limit, used, pctUsed, pctLeft, state };
  }
  function fmtDur(ms) {
    const mins = Math.max(0, Math.round(ms / 60000));
    if (mins < 1) return 'under a minute';
    const d = Math.floor(mins / 1440), h = Math.floor((mins % 1440) / 60), m = mins % 60;
    return d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${m}m`;
  }
  function fmtWhen(ms) {
    const dt = new Date(ms), today = new Date(nowMs());
    const time = dt.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    if (dt.toDateString() === today.toDateString()) return time;
    const days = (ms - nowMs()) / 86400000;
    return days < 6 ? `${dt.toLocaleDateString([], { weekday: 'short' })} ${time}`
                    : `${dt.toLocaleDateString([], { month: 'short', day: 'numeric' })}, ${time}`;
  }
  function resetText(m) {
    if (!m.limit) return 'No limit';
    if (!m.started && m.scope !== 'pool') return `Starts on your next request, then ${m.hours}h`;
    const t = Date.parse(m.reset_at);
    if (isNaN(t)) return '';
    const left = t - nowMs();
    return left <= 0 ? 'Resetting now…' : `Resets ${fmtWhen(t)} · in ${fmtDur(left)}`;
  }
  const leftText = (r) => r.state === 'none' ? 'No limit' : r.state === 'full' ? 'Limit reached' : `${r.pctLeft}% left`;

  /* ── Data ────────────────────────────────────────────────────────────── */
  async function load(silent) {
    if (lim.inflight) return;
    lim.inflight = true;
    if (!silent) lim.refreshing = true, syncRefreshBtn();
    try {
      const body = await apiLimits();
      if (!body || body.ok === false) { lim.err = body?.error || 'Could not load your usage.'; if (!lim.data) renderError(lim.err); else syncStale(); return; }
      lim.err = '';
      lim.data = body;
      const st = Date.parse(body.server_time);
      lim.skew = isNaN(st) ? 0 : st - Date.now();
      lim.fetchedAt = Date.now();
      // Anything the admin has answered is no longer pending; drop it from the ask list's selection.
      for (const k of [...lim.askSel]) if ((body.pending || []).includes(k)) lim.askSel.delete(k);
      render();
      armPending();
    } catch (e) {
      lim.err = e?.message || 'Could not load your usage.';
      if (!lim.data) renderError(lim.err); else syncStale();
    } finally {
      lim.inflight = false; lim.refreshing = false; syncRefreshBtn();
    }
  }
  function startWatch() {
    if (!lim.tickTimer) lim.tickTimer = setInterval(() => { if (!sectionOpen()) { stopWatch(); return; } tick(); }, TICK_MS);
    armPending();
  }
  function stopWatch() {
    if (lim.tickTimer) { clearInterval(lim.tickTimer); lim.tickTimer = null; }
    if (lim.pendingTimer) { clearTimeout(lim.pendingTimer); lim.pendingTimer = null; }
    lim.useTimers.forEach(clearTimeout); lim.useTimers = [];
  }
  // While a request for more is waiting on the admin, look now and then: that is the one thing that changes
  // without you doing anything. With nothing pending this never runs.
  function armPending() {
    if (lim.pendingTimer) { clearTimeout(lim.pendingTimer); lim.pendingTimer = null; }
    if (!sectionOpen() || !(lim.data?.pending || []).length) return;
    lim.pendingTimer = setTimeout(() => {
      lim.pendingTimer = null;
      if (!sectionOpen()) return;
      if (document.hidden) { armPending(); return; }
      load(true).then(armPending, armPending);
    }, PENDING_CHECK_MS);
  }
  const stale = () => Date.now() - lim.fetchedAt > STALE_MS;

  /* ── Render ──────────────────────────────────────────────────────────── */
  function groups() {
    const d = lim.data;
    const own = [], shared = [];
    for (const m of d.models || []) (m.scope === 'pool' ? shared : own).push(rowOf(m));
    return { own, shared, pool: rowOf({ key: '__pool__', ...d.pool, started: true }) };
  }

  function headline(g) {
    const all = [...g.own, ...(g.shared.length ? [g.pool] : [])].filter(r => r.limit);
    const full = all.filter(r => r.state === 'full');
    const low = all.filter(r => r.state === 'crit' || r.state === 'warn').sort((a, b) => a.pctLeft - b.pctLeft);
    const nameOf = (r) => r.key === '__pool__' ? 'the shared limit' : r.display_name;
    const soonest = (rs) => rs.map(r => Date.parse(r.reset_at)).filter(t => !isNaN(t)).sort((a, b) => a - b)[0];
    if (full.length) {
      const t = soonest(full);
      return { tone: 'full', title: full.length === 1 ? `You've reached your limit on ${nameOf(full[0])}.` : `You've reached your limit on ${full.length} models.`,
               sub: `${t ? `The first one resets ${fmtWhen(t)}, in ${fmtDur(t - nowMs())}. ` : ''}Switch to another model, or ask your admin for more.` };
    }
    if (low.length) {
      const r = low[0];
      return { tone: r.state === 'crit' ? 'crit' : 'warn', title: `Heads up — ${nameOf(r)} has ${r.pctLeft}% left.`,
               sub: low.length > 1 ? `${low.length - 1} more ${low.length === 2 ? 'limit is' : 'limits are'} running low too.` : `It resets ${resetText(r).replace(/^Resets /, '')}.` };
    }
    return { tone: 'ok', title: `You're all set.`, sub: `${fmt(lim.data.tokens_today)} tokens used today across all models. Every limit has room.` };
  }

  // "Top-ups today: 1 of 2 used" -- automatic extra usage on this model (the cloud says how many, how big, and
  // whether asking is answered at once or waits for a person because today's budget is spent).
  function topupText(t) {
    if (!t || !t.max) return '';
    const head = `Top-ups today: ${t.used} of ${t.max} used`;
    if (t.paused) return `${head} · paused for today, so a request goes to the team`;
    if (t.left > 0) return `${head} · ${t.left} left, each adds ${fmt(t.amount)}, instantly`;
    return `${head} · back when it resets`;
  }

  function rowHtml(r, pending) {
    const name = r.key === '__pool__' ? 'All other models' : r.display_name;
    const asked = pending.includes(r.key);
    const canAsk = r.limit && (r.state === 'full' || r.state === 'crit' || r.state === 'warn') && r.key !== '__pool__';
    return `
      <div class="lim-row lim-${r.state}" data-key="${esc(r.key)}">
        <div class="lim-row-top">
          <span class="lim-row-name"><i class="lim-dot-state"></i><span class="lim-name-txt">${esc(name)}</span>${asked ? '<span class="lim-tag">Requested</span>' : ''}</span>
          <span class="lim-reset" data-scope="${esc(r.scope)}">${esc(resetText(r))}</span>
        </div>
        <div class="lim-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${r.pctUsed}" aria-label="${esc(name)} usage">
          <i style="width:${r.limit ? Math.max(r.pctUsed, r.used ? 1.5 : 0) : 0}%"></i>
        </div>
        <div class="lim-row-bottom">
          <span class="lim-tokens">${r.limit ? `${fmt(r.used)} of ${fmt(r.limit)} tokens` : `${fmt(r.used)} tokens used`}</span>
          <span class="lim-pct">${r.limit ? `<b class="lim-used">${r.pctUsed}% used</b><span class="lim-sep">·</span><b class="lim-left">${esc(leftText(r))}</b>` : `<b class="lim-left">No limit</b>`}
            ${canAsk && !asked ? `<button class="lim-more" data-ask="${esc(r.key)}">${r.topups?.auto ? `Top up (+${esc(fmt(r.topups.amount))})` : 'Ask for more'}</button>` : ''}</span>
        </div>
        ${r.topups?.max ? `<div class="lim-topups">${esc(topupText(r.topups))}</div>` : ''}
      </div>`;
  }

  function askHtml(g) {
    const d = lim.data, pending = d.pending || [];
    const rows = (d.models || []).map(rowOf);
    const items = rows.map(r => {
      const asked = pending.includes(r.key);
      const on = lim.askSel.has(r.key);
      const chip = r.limit ? `<span class="lim-ask-chip lim-${r.state}">${r.state === 'full' ? 'Limit reached' : `${r.pctLeft}% left`}</span>` : `<span class="lim-ask-chip">No limit</span>`;
      return `<label class="lim-ask-item${asked ? ' is-asked' : ''}${on ? ' is-on' : ''}">
        <input type="checkbox" data-pick="${esc(r.key)}" ${on ? 'checked' : ''} ${asked || lim.askBusy ? 'disabled' : ''}>
        <span class="lim-ask-name">${esc(r.display_name)}</span>
        ${asked ? '<span class="lim-tag">Requested</span>' : chip}
      </label>`;
    }).join('');
    const msg = lim.askMsg
      ? `<div class="lim-ask-msg ${lim.askMsg.ok ? 'ok' : 'err'}">${esc(lim.askMsg.text)}</div>` : '';
    return `
      <div class="lim-ask" id="lim-ask-panel">
        <div class="lim-ask-head">
          <div><div class="lim-ask-title">Ask your admin for more</div>
          <div class="lim-ask-sub">Pick the models you need more of. Your admin is notified and can raise the limit or decline — it updates here on its own.</div></div>
          <button class="uact" id="lim-ask-x" title="Close" aria-label="Close"><svg class="ico ico-xs"><use href="#i-x"/></svg></button>
        </div>
        <div class="lim-ask-list">${items || '<div class="use-empty-inline">No models to ask about yet.</div>'}</div>
        ${msg}
        <div class="lim-ask-actions">
          <button class="btn btn-primary btn-sm" id="lim-ask-send" ${lim.askSel.size && !lim.askBusy ? '' : 'disabled'}>${lim.askBusy ? 'Sending…' : `Send request${lim.askSel.size > 1 ? ` (${lim.askSel.size})` : ''}`}</button>
          <button class="btn btn-outline btn-sm" id="lim-ask-cancel">Close</button>
        </div>
      </div>`;
  }

  function structureSig(g) {
    return [g.own.map(r => r.key).join(','), g.shared.map(r => r.key).join(','), (lim.data.pending || []).join(','),
            g.own.map(r => r.limit ? 1 : 0).join(''), lim.askOpen ? 'A' : '', [...lim.askSel].join(','), lim.askBusy ? 'b' : '',
            lim.askMsg ? lim.askMsg.text : '', lim.data.tier].join('|');
  }

  function render() {
    if (!sectionOpen()) return;
    const c = content(); if (!c || !lim.data) return;
    const g = groups();
    const sig = structureSig(g);
    // Same rows as before → patch numbers in place so the bars glide instead of being redrawn.
    if (sig === lim.sig && $('.lim-page', c)) { patch(c, g); return; }
    lim.sig = sig;
    const d = lim.data, pending = d.pending || [];
    const tier = String(d.tier || 'free');
    const tierClass = tier === 'pro' ? 'badge-accent' : tier === 'enterprise' ? 'badge-ok' : '';
    const h = headline(g);
    const anyModels = (d.models || []).length > 0;

    c.innerHTML = `
      <div class="lim-page">
        <div class="lim-head">
          <div>
            <h2>Your usage <span class="badge ${tierClass} lim-tier">${esc(tier.toUpperCase())}</span></h2>
            <p class="use-caption">The limits your admin has set for you. This updates whenever you use a Kryex model.</p>
          </div>
          <div class="lim-actions">
            <button class="btn btn-outline btn-sm" id="lim-refresh" title="Refresh now"><svg class="ico ico-sm"><use href="#i-refresh"/></svg><span>Refresh</span></button>
            <button class="btn btn-primary btn-sm" id="lim-ask-open" ${anyModels ? '' : 'disabled'}>Ask for more</button>
          </div>
        </div>

        <div class="lim-headline lim-${h.tone}" id="lim-headline">
          <span class="lim-headline-ico"><svg class="ico"><use href="#${h.tone === 'ok' ? 'i-check' : 'i-alert'}"/></svg></span>
          <div><div class="lim-headline-title">${esc(h.title)}</div><div class="lim-headline-sub">${esc(h.sub)}</div></div>
        </div>
        <div class="lim-stale" id="lim-stale" hidden><span>Couldn't refresh — showing the last update.</span><button class="lim-more" id="lim-stale-retry">Retry</button></div>

        ${lim.askOpen ? askHtml(g) : ''}

        ${g.own.length ? `<section class="lim-card">
          <div class="lim-card-title">Model limits<span class="lim-card-hint">set for you by your admin</span></div>
          ${g.own.map(r => rowHtml(r, pending)).join('')}
        </section>` : ''}

        ${g.shared.length ? `<section class="lim-card">
          <div class="lim-card-title">Shared limit<span class="lim-card-hint">${g.pool.limit ? 'one allowance for every model without a limit of its own' : 'no cap on these models'}</span></div>
          ${rowHtml(g.pool, pending)}
          <div class="lim-chips">${g.shared.map(r => `<span class="lim-chip">${esc(r.display_name)}</span>`).join('')}</div>
        </section>` : ''}

        ${!anyModels ? `<div class="conn-empty"><svg class="ico conn-empty-ico"><use href="#i-clock"/></svg>
          <div class="conn-empty-title">No Kryex models yet</div>
          <div class="conn-empty-sub">When your admin gives you a model, its limit shows up here.</div></div>` : ''}

        <p class="lim-foot">Times are in your local time. A model's window starts on your first request and resets after the time your admin set; the shared limit resets at midnight UTC unless your admin chose otherwise.</p>
      </div>`;
    wire(c);
    tick();
  }

  // Update what changed, leaving the DOM (and so the CSS transitions) alone.
  function patch(c, g) {
    const all = [...g.own, ...(g.shared.length ? [g.pool] : [])];
    for (const r of all) {
      const el = $(`.lim-row[data-key="${CSS.escape(r.key)}"]`, c); if (!el) continue;
      el.className = `lim-row lim-${r.state}`;
      const bar = $('.lim-bar i', el); if (bar) bar.style.width = `${r.limit ? Math.max(r.pctUsed, r.used ? 1.5 : 0) : 0}%`;
      $('.lim-bar', el)?.setAttribute('aria-valuenow', String(r.pctUsed));
      const tok = $('.lim-tokens', el); if (tok) tok.textContent = r.limit ? `${fmt(r.used)} of ${fmt(r.limit)} tokens` : `${fmt(r.used)} tokens used`;
      const u = $('.lim-used', el); if (u) u.textContent = `${r.pctUsed}% used`;
      const l = $('.lim-left', el); if (l) l.textContent = leftText(r);
      const rs = $('.lim-reset', el); if (rs) rs.textContent = resetText(r);
      const tp = $('.lim-topups', el); if (tp) tp.textContent = topupText(r.topups);
    }
    const h = headline(g), hl = $('#lim-headline', c);
    if (hl) {
      hl.className = `lim-headline lim-${h.tone}`;
      $('.lim-headline-title', hl).textContent = h.title; $('.lim-headline-sub', hl).textContent = h.sub;
      $('.lim-headline-ico use', hl)?.setAttribute('href', `#${h.tone === 'ok' ? 'i-check' : 'i-alert'}`);
    }
    syncStale();
  }

  function tick() {
    const c = content(); if (!c || !lim.data) return;
    const g = groups();
    for (const r of [...g.own, ...(g.shared.length ? [g.pool] : [])]) {
      const rs = $(`.lim-row[data-key="${CSS.escape(r.key)}"] .lim-reset`, c); if (rs) rs.textContent = resetText(r);
    }
  }
  // Shown only when a refresh failed and older numbers are still on screen.
  function syncStale() {
    const el = $('#lim-stale'); if (!el) return;
    el.hidden = !(lim.err && lim.data);
  }
  function syncRefreshBtn() {
    const b = $('#lim-refresh'); if (!b) return;
    b.disabled = lim.refreshing; b.classList.toggle('is-spinning', lim.refreshing);
  }

  function wire(c) {
    $('#lim-refresh', c)?.addEventListener('click', () => { lim.refreshing = true; syncRefreshBtn(); lim.inflight = false; load(false); });
    $('#lim-stale-retry', c)?.addEventListener('click', () => { lim.inflight = false; load(false); });
    $('#lim-ask-open', c)?.addEventListener('click', () => openAsk(null));
    $('#lim-ask-x', c)?.addEventListener('click', closeAsk);
    $('#lim-ask-cancel', c)?.addEventListener('click', closeAsk);
    $$('[data-ask]', c).forEach(b => b.addEventListener('click', () => openAsk(b.dataset.ask)));
    $$('[data-pick]', c).forEach(cb => cb.addEventListener('change', () => {
      if (cb.checked) lim.askSel.add(cb.dataset.pick); else lim.askSel.delete(cb.dataset.pick);
      lim.askMsg = null; lim.sig = ''; render();
    }));
    $('#lim-ask-send', c)?.addEventListener('click', sendAsk);
  }

  function openAsk(preselect) {
    lim.askOpen = true; lim.askMsg = null;
    const pending = lim.data?.pending || [];
    lim.askSel = new Set();
    if (preselect) { if (!pending.includes(preselect)) lim.askSel.add(preselect); }
    else for (const m of lim.data?.models || []) { const r = rowOf(m); if (r.state === 'full' && !pending.includes(r.key)) lim.askSel.add(r.key); }
    lim.sig = ''; render();
    $('#lim-ask-panel')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
  function closeAsk() { lim.askOpen = false; lim.askMsg = null; lim.askSel = new Set(); lim.sig = ''; render(); }

  async function sendAsk() {
    if (!lim.askSel.size || lim.askBusy) return;
    const keys = [...lim.askSel];
    lim.askBusy = true; lim.askMsg = null; lim.sig = ''; render();
    const results = await Promise.all(keys.map(async k => {
      try { const r = await apiRequestMore(k); return { k, ok: !!(r && r.ok), granted: r?.status === 'granted', text: r?.message || '' }; }
      catch (e) { return { k, ok: false, text: e?.message || 'Could not reach Kryex Cloud.' }; }
    }));
    lim.askBusy = false;
    const bad = results.filter(r => !r.ok);
    const nameOf = (k) => (lim.data?.models || []).find(m => m.key === k)?.display_name || k;
    if (!bad.length) {
      lim.askSel = new Set();
      // Some may be answered on the spot (automatic extra usage): say what was added; the rest went to the admin.
      const got = results.filter(r => r.granted), sent = results.filter(r => !r.granted);
      const parts = [];
      if (got.length === 1) parts.push(got[0].text || `More added for ${nameOf(got[0].k)}.`);
      else if (got.length) parts.push(`More added for ${got.map(r => nameOf(r.k)).join(', ')}.`);
      if (sent.length === 1) parts.push(`Request sent for ${nameOf(sent[0].k)} — your admin has been notified.`);
      else if (sent.length) parts.push(`Requests sent for ${sent.length} models — your admin has been notified.`);
      lim.askMsg = { ok: true, text: parts.join(' ') };
    } else {
      lim.askSel = new Set(bad.map(r => r.k));
      lim.askMsg = { ok: false, text: `${bad.length === keys.length ? 'Could not send' : 'Some did not go through'}: ${bad.map(r => `${nameOf(r.k)} (${r.text || 'failed'})`).join('; ')}` };
    }
    lim.sig = ''; await load(true); render();
  }

  function renderLoading() {
    const c = content(); if (!c) return;
    lim.sig = '';
    c.innerHTML = `
      <div class="lim-page">
        <div class="lim-head"><div><h2>Your usage</h2><p class="use-caption">The limits your admin has set for you.</p></div></div>
        <div class="lim-card">${'<div class="lim-row"><div class="skel" style="width:38%;height:12px;border-radius:5px"></div><div class="skel" style="width:100%;height:8px;border-radius:5px;margin:12px 0 10px"></div><div class="skel" style="width:24%;height:10px;border-radius:5px"></div></div>'.repeat(3)}</div>
      </div>`;
  }

  function renderError(msg) {
    if (!sectionOpen()) return;
    const c = content(); if (!c) return;
    lim.sig = '';
    const signedOut = /not signed in/i.test(msg);
    c.innerHTML = `
      <div class="lim-page"><div class="lim-head"><div><h2>Your usage</h2></div></div>
      <div class="conn-empty">
        <svg class="ico conn-empty-ico"><use href="#i-alert"/></svg>
        <div class="conn-empty-title">${signedOut ? 'Sign in to see your usage' : `Couldn't load your usage`}</div>
        <div class="conn-empty-sub">${esc(signedOut ? 'Your limits come from your Kryex account.' : msg)}</div>
        ${signedOut ? '' : '<button class="btn btn-outline btn-sm" id="lim-retry" style="margin-top:12px">Retry</button>'}
      </div></div>`;
    $('#lim-retry', c)?.addEventListener('click', () => { renderLoading(); load(false); });
  }

  /* ── Lifecycle ───────────────────────────────────────────────────────── */
  window.addEventListener('kryex:settings-section-shown', (e) => {
    if (e.detail?.section !== 'usage') { stopWatch(); return; }
    lim.inflight = false; lim.sig = '';
    if (lim.data) render(); else renderLoading();
    load(false);
    startWatch();
  });
  // A Kryex model was just used (stream.js turns the backend's `kryex_usage` event into this). Only matters
  // if this page is open; otherwise opening it reads fresh numbers anyway. Local / own-key models never fire it.
  window.addEventListener('kryex:kryex-usage', () => {
    if (!sectionOpen()) return;
    lim.useTimers.forEach(clearTimeout);
    lim.useTimers = AFTER_USE_MS.map(ms => setTimeout(() => { if (sectionOpen() && !document.hidden) load(true); }, ms));
  });
  // Coming back to the window after a while: catch up once.
  document.addEventListener('visibilitychange', () => { if (!document.hidden && sectionOpen() && stale()) load(true); });
  window.addEventListener('focus', () => { if (sectionOpen() && stale()) load(true); });

  // Settings → Models' per-model detail page (models.js) reads the same /account/usage history
  // (daily rows carry a `model` key) — one source of truth for token spend, filtered client-side.
  async function apiUsage(days) {
    if (HAS_HOST) { const { body } = await window.__rpc('POST', '/account/usage', { days }); return body; }
    return { ok: true, tier: 'pro', quota_class: 1_000_000, tokens_today: 42_300, daily: [], recent: [] };
  }
  window.__kryexGetUsageSummary = (days) => apiUsage(days);
  window.__kryexUsageLimits = () => lim.data;   // for tests / other panels
  window.__kryexUsageWatch = () => ({ tick: !!lim.tickTimer, pending: !!lim.pendingTimer, afterUse: lim.useTimers.length });   // for tests
})();
