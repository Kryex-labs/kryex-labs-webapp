/* ═══════════════════════════════════════════════════════════════════════
   KRYEX CODE — Settings → My requests.

   Everything you've asked your admin for, and what happened to it (Kryex
   Cloud /v1/my/requests, via the backend's /account/requests):
     • held agent calls (an Ask rule or approval policy paused the agent),
     • access requests for a connection,
     • model requests (access to a model, or more usage of one -- with your
       note and exactly what was decided: extra until a time, a new limit,
       or the reason it was declined).
   Filters: status (waiting / approved / denied / expired & withdrawn),
   search, type, where, and how far back. Open a request to see the exact
   SQL / arguments, what you asked Kryex, who decided and when; withdraw one
   that's still waiting, or jump to the chat it came from.

   Read-only otherwise; refreshes itself every 20 s while open. No-ops
   outside Electron.
   ═══════════════════════════════════════════════════════════════════════ */
(() => {
  if (typeof window.kryex === 'undefined') return;
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const SPIN = '<span class="kacc-spin" aria-hidden="true"></span>';

  const st = {
    items: null, err: '', signedOut: false, loading: false,
    status: 'all', q: '', type: 'all', place: 'all', days: '90',
    open: new Set(), busy: {}, confirming: '', timer: null,
  };

  const STATUS = {
    pending:   { label: 'Waiting',   cls: 'wait' },
    approved:  { label: 'Approved',  cls: 'ok' },
    denied:    { label: 'Denied',    cls: 'bad' },
    expired:   { label: 'Expired',   cls: 'mute' },
    withdrawn: { label: 'Withdrawn', cls: 'mute' },
  };
  const TABS = [
    ['all', 'All'], ['pending', 'Waiting'], ['approved', 'Approved'], ['denied', 'Denied'], ['closed', 'Expired & withdrawn'],
  ];
  const TYPES = [['all', 'All types'], ['held_call', 'Held agent calls'], ['access_request', 'Access requests'], ['model_request', 'Model requests'], ['usage_request', 'More usage']];
  const RANGES = [['7', 'Last 7 days'], ['30', 'Last 30 days'], ['90', 'Last 90 days'], ['365', 'Last 12 months']];

  const ICON = {
    held_call: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    access_request: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="7.5" cy="15.5" r="4.5"/><path d="M11 12 20 3M16 7l3 3"/></svg>',
    model_request: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2 2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5M2 12l10 5 10-5"/></svg>',
    usage_request: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h16M7 17v-5M12 17V8M17 17v-3"/><path d="m15 7 2-2 2 2M17 5v6"/></svg>',
  };
  const tok = (n) => (window.__kryexFmtTokens ? window.__kryexFmtTokens(n) : String(Math.round(Number(n) || 0)));
  // What the admin decided on a request for more usage, in one sentence.
  function usageOutcome(i) {
    const d = i.decision || {};
    if (i.status === 'approved') {
      if (d.mode === 'extra') return `Approved — you got +${tok(d.amount)} tokens on ${i.model || 'this model'}${d.until ? ` until ${when(d.until)}` : ' until your limit resets'}.`;
      if (d.mode === 'raise') return d.amount ? `Approved — your limit on ${i.model || 'this model'} is now ${tok(d.amount)} tokens.` : `Approved — ${i.model || 'this model'} no longer has a limit for you.`;
      return 'Approved.';
    }
    if (i.status === 'denied') return `Declined${(d.reason || i.reason) ? ` — “${d.reason || i.reason}”` : '.'}`;
    return '';
  }

  const sectionOpen = () => window.__kryexCurrentSettingsSection?.() === 'requests';
  const statusKey = (i) => (i.status === 'expired' || i.status === 'withdrawn') ? 'closed' : i.status;

  function ago(iso) {
    const t = iso ? new Date(iso).getTime() : NaN;
    if (isNaN(t)) return '';
    const s = (Date.now() - t) / 1000;
    if (s < 60) return 'just now';
    if (s < 3600) return `${Math.floor(s / 60)}m ago`;
    if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
    if (s < 86400 * 7) return `${Math.floor(s / 86400)}d ago`;
    return new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  }
  const when = (iso) => {
    const d = iso ? new Date(iso) : null;
    return d && !isNaN(d) ? d.toLocaleString(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—';
  };
  function toast(text, bad) {
    window.__kryexToast?.(text, { level: bad ? 'warn' : 'info', duration: bad ? 8000 : 3000 });
  }

  async function load(silent) {
    if (st.loading) return;
    st.loading = true;
    if (!silent) renderList();
    try {
      const { body } = await window.__rpc('POST', '/account/requests', { days: Number(st.days) });
      st.signedOut = !!body.signed_out;
      if (body.ok) { st.items = body.items || []; st.err = ''; }
      else if (!silent || !st.items) st.err = body.error || 'Could not load your requests';
    } catch (e) {
      if (!silent || !st.items) st.err = e.message;
    }
    st.loading = false;
    if (sectionOpen()) { renderPlaces(); renderList(); }
  }

  function filtered() {
    const q = st.q.trim().toLowerCase();
    return (st.items || []).filter((i) => {
      if (st.status !== 'all' && statusKey(i) !== st.status) return false;
      if (st.type !== 'all' && i.kind !== st.type) return false;
      if (st.place !== 'all' && (i.place || '') !== st.place) return false;
      if (q) {
        const hay = [i.title, i.place, i.kind_label, i.tool, i.ask, i.code?.text, i.decided_by].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function mount() {
    const content = $('#settings-content');
    if (!content) return;
    content.innerHTML = `<div class="mr-shell">
      <div class="mr-head">
        <div>
          <h2>My requests</h2>
          <p class="mr-sub">What you've asked your admin for: held agent calls, access to connections, and models. Kryex continues your chat by itself once they decide.</p>
        </div>
        <button type="button" class="btn btn-outline btn-sm" data-mr-refresh>Refresh</button>
      </div>
      <div class="mr-tabs" role="tablist" aria-label="Status" data-mr-tabs></div>
      <div class="mr-filters">
        <label class="mr-search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
          <input type="search" placeholder="Search requests, SQL, connections…" aria-label="Search requests" data-mr-q value="${esc(st.q)}"></label>
        <select aria-label="Type" data-mr-type>${TYPES.map(([v, l]) => `<option value="${v}" ${st.type === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <select aria-label="Where" data-mr-place><option value="all">Everywhere</option></select>
        <select aria-label="Date range" data-mr-days>${RANGES.map(([v, l]) => `<option value="${v}" ${st.days === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
      </div>
      <div data-mr-list></div>
    </div>`;
    content.querySelector('[data-mr-refresh]').addEventListener('click', refresh);
    content.querySelector('[data-mr-q]').addEventListener('input', (e) => { st.q = e.target.value; renderList(); });
    content.querySelector('[data-mr-type]').addEventListener('change', (e) => { st.type = e.target.value; renderList(); });
    content.querySelector('[data-mr-place]').addEventListener('change', (e) => { st.place = e.target.value; renderList(); });
    content.querySelector('[data-mr-days]').addEventListener('change', (e) => { st.days = e.target.value; st.items = null; load(); });
    renderPlaces();
    renderList();
    load(!!st.items);
    clearInterval(st.timer);
    st.timer = setInterval(() => { if (!sectionOpen()) { clearInterval(st.timer); return; } if (!document.hidden) load(true); }, 20000);
  }

  async function refresh() {
    const b = $('[data-mr-refresh]');
    if (b) { b.disabled = true; b.innerHTML = SPIN + 'Refreshing…'; }
    await load(true);
    if (b) { b.disabled = false; b.textContent = 'Refresh'; }
  }

  function renderPlaces() {
    const sel = $('[data-mr-place]');
    if (!sel) return;
    const places = [...new Set((st.items || []).map(i => i.place).filter(Boolean))].sort();
    if (st.place !== 'all' && !places.includes(st.place)) st.place = 'all';
    const html = `<option value="all">Everywhere</option>` + places.map(p => `<option value="${esc(p)}" ${st.place === p ? 'selected' : ''}>${esc(p)}</option>`).join('');
    if (sel.innerHTML !== html) sel.innerHTML = html;
    sel.value = st.place;
  }

  function renderTabs() {
    const host = $('[data-mr-tabs]');
    if (!host) return;
    const all = st.items || [];
    const n = (k) => k === 'all' ? all.length : all.filter(i => statusKey(i) === k).length;
    host.innerHTML = TABS.map(([k, l]) => `<button type="button" role="tab" aria-selected="${st.status === k}" class="mr-tab${st.status === k ? ' on' : ''}${k === 'pending' && n(k) ? ' has-wait' : ''}" data-mr-tab="${k}">
      ${esc(l)}<span class="mr-tab-n">${st.items ? n(k) : '–'}</span></button>`).join('');
    host.querySelectorAll('[data-mr-tab]').forEach(b => b.addEventListener('click', () => { st.status = b.dataset.mrTab; renderList(); }));
  }

  function renderList() {
    renderTabs();
    const host = $('[data-mr-list]');
    if (!host) return;
    if (st.signedOut || (st.err && /sign in|not signed in/i.test(st.err))) {
      host.innerHTML = `<div class="mr-empty"><div class="mr-empty-t">Sign in to see your requests</div><p>They're kept in your Kryex account.</p>
        <button type="button" class="btn btn-primary btn-sm" data-open-settings="account">Go to Account</button></div>`;
      host.querySelector('[data-open-settings]')?.addEventListener('click', () => window.__kryexOpenSettings?.('account'));
      return;
    }
    if (!st.items && st.err) {
      host.innerHTML = `<div class="mr-empty"><div class="mr-empty-t">Couldn't load your requests</div><p>${esc(st.err)}</p>
        <button type="button" class="btn btn-outline btn-sm" data-mr-retry>Try again</button></div>`;
      host.querySelector('[data-mr-retry]').addEventListener('click', () => { st.err = ''; load(); });
      return;
    }
    if (!st.items) {
      host.innerHTML = `<div class="mr-list">${[0, 1, 2].map(i => `<div class="mr-skel" style="opacity:${1 - i * 0.25}"></div>`).join('')}</div>`;
      return;
    }
    const rows = filtered();
    if (!st.items.length) {
      host.innerHTML = `<div class="mr-empty"><div class="mr-empty-t">No requests yet</div>
        <p>When something you ask Kryex needs your admin's OK — a change to a database, a tool on hold, more access — it shows up here with what they decided.</p></div>`;
      return;
    }
    if (!rows.length) {
      host.innerHTML = `<div class="mr-empty"><div class="mr-empty-t">Nothing matches</div><p>Try another status, type or date range.</p>
        <button type="button" class="btn btn-outline btn-sm" data-mr-clear>Clear filters</button></div>`;
      host.querySelector('[data-mr-clear]').addEventListener('click', () => {
        st.status = 'all'; st.q = ''; st.type = 'all'; st.place = 'all';
        const qi = $('[data-mr-q]'); if (qi) qi.value = '';
        const ty = $('[data-mr-type]'); if (ty) ty.value = 'all';
        const pl = $('[data-mr-place]'); if (pl) pl.value = 'all';
        renderList();
      });
      return;
    }
    host.innerHTML = `<div class="mr-list">${rows.map(rowHtml).join('')}</div>
      <p class="mr-foot">Approved held calls run once, as you, and Kryex picks the chat back up on its own. Held calls nobody decides expire after 24 hours.</p>`;
    wireRows(host);
  }

  function rowHtml(i) {
    const s = STATUS[i.status] || { label: i.status, cls: 'mute' };
    const isOpen = st.open.has(i.id);
    const id = `mr-${i.id.replace(/[^a-z0-9]/gi, '-')}`;
    return `<div class="mr-item${isOpen ? ' open' : ''}" data-mr-id="${esc(i.id)}">
      <button type="button" class="mr-row" aria-expanded="${isOpen}" aria-controls="${id}" data-mr-toggle>
        <span class="mr-ic ${esc(i.kind)}">${ICON[i.kind] || ICON.held_call}</span>
        <span class="mr-main">
          <span class="mr-title">${esc(i.title)}</span>
          <span class="mr-meta">${esc(i.kind_label)}${i.place ? ` · ${esc(i.place)}` : ''} · ${esc(ago(i.created_at))}</span>
        </span>
        <span class="mr-pill ${s.cls}">${s.cls === 'wait' ? '<span class="mr-dot"></span>' : ''}${esc(s.label)}</span>
        <svg class="mr-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
      </button>
      ${isOpen ? detailHtml(i, id) : ''}
    </div>`;
  }

  function detailHtml(i, id) {
    const facts = [['Asked', when(i.created_at)]];
    if (i.status !== 'pending') facts.push([i.status === 'withdrawn' ? 'Withdrawn' : i.status === 'expired' ? 'Expired' : 'Decided', when(i.decided_at)]);
    if (i.decided_by) facts.push(['Decided by', i.decided_by]);
    if (i.tool) facts.push(['Tool', i.tool]);
    if (i.op_class) facts.push(['Graded as', i.op_class]);
    if (i.capability) facts.push(['Asked for', i.capability]);
    if (i.model) facts.push(['Model', i.model]);
    const wbusy = !!st.busy[i.id];
    const confirming = st.confirming === i.id;
    const sug = i.kind === 'skill_suggestion';
    if (sug && i.reason) facts.push(["Admin's reason", i.reason]);
    const usage = i.kind === 'usage_request';
    if (usage && i.decision?.mode === 'extra' && i.decision.amount) facts.push(['Extra', `+${tok(i.decision.amount)} tokens`]);
    if (usage && i.decision?.mode === 'extra' && i.decision.until) facts.push(['Until', when(i.decision.until)]);
    if (usage && i.decision?.mode === 'raise') facts.push(['New limit', i.decision.amount ? `${tok(i.decision.amount)} tokens` : 'No limit']);
    if ((usage || i.kind === 'model_request') && i.status === 'denied' && (i.decision?.reason || i.reason)) facts.push(["Admin's reason", i.decision?.reason || i.reason]);
    const outcome = usage && usageOutcome(i) ? usageOutcome(i)
      : i.status === 'approved' ? (sug ? "Approved — it's now an organization skill (Settings › Memory › Skills)."
        : i.kind === 'held_call' ? 'Approved — it ran once and the chat continued.' : 'Approved — you have it now.')
      : i.status === 'denied' ? (sug ? 'Declined — your own copy of the skill is unchanged.' : 'Denied — Kryex was told not to work around it.')
      : i.status === 'expired' ? 'Nobody decided within 24 hours, so it expired. Ask again if you still need it.'
      : i.status === 'withdrawn' ? 'You withdrew this request.'
      : sug ? "Waiting for your organization's admins to review it."
      : usage ? "Waiting for your admin. You'll get a notification here and by email when they decide."
      : 'Waiting for your admin. You can keep working; Kryex picks this up as soon as they decide.';
    return `<div class="mr-detail" id="${id}">
      <div class="mr-outcome ${STATUS[i.status]?.cls || ''}">${esc(outcome)}</div>
      <dl class="mr-facts">${facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
      ${i.code?.text ? `<div class="mr-block"><div class="mr-label">${esc(i.code.label || 'Request')}<button type="button" class="mr-copy" data-mr-copy>Copy</button></div><pre>${esc(i.code.text)}</pre></div>` : ''}
      ${i.ask ? `<div class="mr-block"><div class="mr-label">${i.kind === 'access_request' ? 'Your reason' : (i.kind === 'skill_suggestion' || i.kind === 'usage_request' || i.kind === 'model_request') ? 'Your note' : 'What you asked Kryex'}</div><blockquote>${esc(i.ask)}</blockquote></div>` : ''}
      <div class="mr-actions">
        ${i.conv_id ? `<button type="button" class="btn btn-outline btn-sm" data-mr-chat="${esc(i.conv_id)}">Open chat</button>` : ''}
        ${i.can_withdraw ? (wbusy
          ? `<button type="button" class="btn btn-sm mr-withdraw kacc-busy" disabled aria-busy="true">${SPIN}Withdrawing…</button>`
          : `<button type="button" class="btn btn-sm mr-withdraw${confirming ? ' confirming' : ''}" data-mr-withdraw>${confirming ? 'Confirm withdraw' : 'Withdraw request'}</button>`) : ''}
      </div>
    </div>`;
  }

  function wireRows(host) {
    host.querySelectorAll('[data-mr-toggle]').forEach(b => b.addEventListener('click', () => {
      const id = b.closest('[data-mr-id]').dataset.mrId;
      st.open.has(id) ? st.open.delete(id) : st.open.add(id);
      renderList();
      host.querySelector(`[data-mr-id="${CSS.escape(id)}"] [data-mr-toggle]`)?.focus();
    }));
    host.querySelectorAll('[data-mr-copy]').forEach(b => b.addEventListener('click', async () => {
      const id = b.closest('[data-mr-id]').dataset.mrId;
      const it = (st.items || []).find(x => x.id === id);
      try { await navigator.clipboard.writeText(it?.code?.text || ''); b.textContent = 'Copied'; setTimeout(() => { b.textContent = 'Copy'; }, 1500); } catch { /* no clipboard */ }
    }));
    host.querySelectorAll('[data-mr-chat]').forEach(b => b.addEventListener('click', () => openChat(b.dataset.mrChat)));
    host.querySelectorAll('[data-mr-withdraw]').forEach(b => b.addEventListener('click', () => {
      const id = b.closest('[data-mr-id]').dataset.mrId;
      if (st.confirming !== id) {
        st.confirming = id; renderList();
        clearTimeout(st.cTimer);
        st.cTimer = setTimeout(() => { if (st.confirming === id) { st.confirming = ''; renderList(); } }, 4000);
        return;
      }
      st.confirming = '';
      withdraw(id);
    }));
  }

  async function withdraw(id) {
    const it = (st.items || []).find(x => x.id === id);
    if (!it) return;
    st.busy[id] = true; renderList();
    try {
      const { body } = await window.__rpc('POST', '/account/requests-withdraw', { type: it.ref?.type, id: it.ref?.id });
      if (body.ok) toast('Request withdrawn');
      else toast(body.error || 'Could not withdraw it', true);
    } catch (e) { toast(`Could not withdraw it — ${e.message}`, true); }
    delete st.busy[id];
    await load(true);
  }

  function openChat(convId) {
    const btn = document.querySelector(`.sess-item-main[data-conv-id="${CSS.escape(convId)}"]`);
    if (!btn) { toast("That chat isn't in your sidebar any more.", true); return; }
    document.getElementById('settings-scrim')?.click();
    btn.click();
  }

  // Connection back: reload (the list may be stale or failed while offline).
  window.addEventListener('kryex:online', () => { if (sectionOpen()) { st.err = ''; load(!!st.items); } });

  window.addEventListener('kryex:settings-section-shown', (e) => {
    if (e.detail?.section === 'requests') mount();
    else clearInterval(st.timer);
  });
})();
