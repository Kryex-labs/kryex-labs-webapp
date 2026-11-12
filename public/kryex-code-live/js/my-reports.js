/* ═══════════════════════════════════════════════════════════════════════
   KRYEX CODE — Settings → My reports.

   Every bug, idea and question this person sent from the app ("Report a
   problem", Ctrl+Shift+F), what happened to it, and the Kryex team's replies
   (Kryex Cloud /v1/feedback/mine, via the backend's /account/reports).
     • status tabs with counts (Unread / Open / Fixed / Closed), type filter, search;
     • open a report for its progress (Sent → Read by the team → Fixed), exactly
       what was sent, and every reply; send a follow-up or copy the reference.

   Also the watcher behind the notifications: a new reply, or a report marked
   Fixed / Closed, shows a dot on the bug button, a count on this page's nav item,
   a toast, and a desktop notification (Settings › Capabilities › Desktop
   notifications) — each update once, remembered across restarts. Checked a few
   seconds after start, on focus, when the connection comes back and every
   10 minutes. Opening a report marks it read (on every device).

   No-ops outside Electron.
   ═══════════════════════════════════════════════════════════════════════ */
(() => {
  if (typeof window.kryex === 'undefined') return;
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const SPIN = '<span class="kacc-spin" aria-hidden="true"></span>';
  const NOTIFIED_KEY = 'kryex.reportsNotified';
  const CHECK_EVERY = 10 * 60 * 1000;
  const FOCUS_GAP = 2 * 60 * 1000;

  const st = {
    items: null, err: '', signedOut: false, loading: false, email: '',
    tab: 'all', q: '', kind: 'all', open: new Set(), timer: null,
    readNow: new Set(),          // read while on the Unread tab: stays listed there until the tab changes
    unread: 0, lastCheck: 0, checking: false,
  };

  const KINDS = {
    bug:       { label: 'Bug',       icon: 'i-bug' },
    idea:      { label: 'Idea',      icon: 'i-bulb' },
    confusing: { label: 'Confusing', icon: 'i-help' },
    support:   { label: 'Question',  icon: 'i-lifebuoy' },
    other:     { label: 'Note',      icon: 'i-chat' },
  };
  const kindOf = (i) => KINDS[i.kind] || KINDS.other;
  const doneWord = (i) => (i.kind === 'bug' ? 'Fixed' : 'Done');
  function statusOf(i) {
    if (i.status === 'resolved') return { label: doneWord(i), cls: 'ok' };
    if (i.status === 'wontfix') return { label: 'Closed', cls: 'mute' };
    if (i.status === 'seen') return { label: 'Read by the team', cls: 'info' };
    return { label: 'Received', cls: 'info' };
  }
  const tabOf = (i) => (i.status === 'resolved' ? 'resolved' : i.status === 'wontfix' ? 'closed' : 'open');
  const TABS = [['all', 'All'], ['unread', 'Unread'], ['open', 'Open'], ['resolved', 'Fixed & done'], ['closed', 'Closed']];
  const TYPES = [['all', 'All types'], ['bug', 'Bugs'], ['idea', 'Ideas'], ['confusing', 'Confusing'], ['support', 'Questions'], ['other', 'Notes']];

  const sectionOpen = () => window.__kryexCurrentSettingsSection?.() === 'reports';
  const firstLine = (s) => { const l = String(s || '').trim().split(/\n/).find(x => x.trim()) || ''; return l.length > 110 ? l.slice(0, 107) + '…' : l; };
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
    return d && !isNaN(d) ? d.toLocaleString(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
  };
  const toast = (text, opts = {}) => window.__kryexToast?.(text, { level: opts.bad ? 'warn' : 'info', duration: opts.duration || (opts.bad ? 8000 : 4000), onClick: opts.onClick });

  /* ── badges: the bug button in the sidebar, this page's nav item, the Unread tab ── */
  function paintBadges() {
    const n = st.unread;
    const nav = $('.settings-nav-item[data-section="reports"]');
    if (nav) {
      let b = nav.querySelector('.nav-badge');
      if (n && !b) { b = document.createElement('span'); b.className = 'nav-badge'; nav.appendChild(b); }
      if (b) { if (n) b.textContent = n > 9 ? '9+' : String(n); else b.remove(); }
    }
    const btn = $('#account-report');
    if (btn) {
      btn.classList.toggle('has-news', !!n);
      btn.title = n ? `Report a bug or share an idea (Ctrl+Shift+F) · ${n} update${n === 1 ? '' : 's'} on your reports in Settings › My reports`
                    : 'Report a bug or share an idea (Ctrl+Shift+F)';
    }
  }

  /* ── the page ───────────────────────────────────────────────────────── */
  async function load(silent) {
    if (st.loading) return;
    st.loading = true;
    if (!silent) renderList();
    try {
      const { body } = await window.__rpc('POST', '/account/reports', { days: 3650 });
      st.signedOut = !!body.signed_out;
      if (body.ok) {
        st.items = body.items || []; st.err = ''; st.email = body.email || '';
        st.unread = st.items.filter(i => i.unread).length;
        paintBadges();
      } else if (!silent || !st.items) st.err = body.error || 'Could not load your reports';
    } catch (e) {
      if (!silent || !st.items) st.err = e.message;
    }
    try {
      const { body } = await window.__rpc('POST', '/account/ratings', { days: 3650 });
      if (body.ok) st.ratings = body.items || [];
    } catch { /* the reports above still show */ }
    st.loading = false;
    if (sectionOpen()) { renderList(); renderRatings(); markOpenSeen(); }
  }

  /* "How is Kryex doing this session?" answers, newest first (session-rating.js sends them). */
  const RATE_WORD = { good: 'Good', fine: 'Fine', bad: 'Bad' };
  function renderRatings() {
    const host = $('[data-myr-ratings]');
    if (!host) return;
    const items = st.ratings || [];
    if (!items.length) { host.innerHTML = ''; return; }
    const exact = (iso) => { try { return new Date(iso).toLocaleString(); } catch { return iso || ''; } };
    host.innerHTML = `<div class="myr-ratings">
      <h3 class="myr-ratings-h">Your session ratings</h3>
      <p class="mr-sub">How you rated Kryex in your sessions, and what you told us. Kryex staff read every one.</p>
      <ul class="myr-rating-list">${items.slice(0, 50).map((r) => `<li class="myr-rating">
        <span class="myr-rate-tag ${esc(r.rating)}">${esc(RATE_WORD[r.rating] || r.rating)}</span>
        <span class="myr-rate-main">
          <span class="myr-rate-meta" title="${esc(exact(r.created_at))}">${esc(ago(r.created_at))}${r.model ? ` · ${esc(r.model)}` : ''}${r.feedback_ref ? ` · ${esc(r.feedback_ref)}` : ''}</span>
          ${r.comment ? `<span class="myr-rate-comment">${esc(r.comment)}</span>` : ''}
        </span></li>`).join('')}</ul>
    </div>`;
  }

  function filtered() {
    const q = st.q.trim().toLowerCase();
    return (st.items || []).filter((i) => {
      if (st.tab === 'unread' ? !(i.unread || st.readNow.has(i.id)) : st.tab !== 'all' && tabOf(i) !== st.tab) return false;
      if (st.kind !== 'all' && (KINDS[i.kind] ? i.kind : 'other') !== st.kind) return false;
      if (q) {
        const hay = [i.ref, i.message, kindOf(i).label, statusOf(i).label, ...(i.replies || []).map(r => `${r.subject} ${r.message}`)].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function mount() {
    const content = $('#settings-content');
    if (!content) return;
    content.innerHTML = `<div class="mr-shell myr-shell">
      <div class="mr-head">
        <div>
          <h2>My reports</h2>
          <p class="mr-sub">Bugs, ideas and questions you've sent us, what happened to each one, and our replies.</p>
        </div>
        <div class="myr-head-actions">
          <button type="button" class="btn btn-outline btn-sm" data-myr-refresh>Refresh</button>
          <button type="button" class="btn btn-primary btn-sm" data-myr-new><svg class="ico ico-sm"><use href="#i-bug"/></svg> New report</button>
        </div>
      </div>
      <div class="mr-tabs" role="tablist" aria-label="Status" data-myr-tabs></div>
      <div class="mr-filters">
        <label class="mr-search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
          <input type="search" placeholder="Search your reports and our replies…" aria-label="Search reports" data-myr-q value="${esc(st.q)}"></label>
        <select aria-label="Type" data-myr-kind>${TYPES.map(([v, l]) => `<option value="${v}" ${st.kind === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
      </div>
      <div data-myr-list></div>
      <div data-myr-ratings></div>
    </div>`;
    content.querySelector('[data-myr-refresh]').addEventListener('click', refresh);
    content.querySelector('[data-myr-new]').addEventListener('click', () => newReport());
    content.querySelector('[data-myr-q]').addEventListener('input', (e) => { st.q = e.target.value; renderList(); });
    content.querySelector('[data-myr-kind]').addEventListener('change', (e) => { st.kind = e.target.value; renderList(); });
    renderList();
    load(!!st.items);
    clearInterval(st.timer);
    st.timer = setInterval(() => { if (!sectionOpen()) { clearInterval(st.timer); return; } if (!document.hidden) load(true); }, 30000);
  }

  async function refresh() {
    const b = $('[data-myr-refresh]');
    if (b) { b.disabled = true; b.innerHTML = SPIN + 'Refreshing…'; }
    await load(true);
    if (b) { b.disabled = false; b.textContent = 'Refresh'; }
  }

  function renderTabs() {
    const host = $('[data-myr-tabs]');
    if (!host) return;
    const all = st.items || [];
    const n = (k) => k === 'all' ? all.length : k === 'unread' ? all.filter(i => i.unread).length : all.filter(i => tabOf(i) === k).length;
    host.innerHTML = TABS.filter(([k]) => k !== 'unread' || n('unread') || st.tab === 'unread').map(([k, l]) =>
      `<button type="button" role="tab" aria-selected="${st.tab === k}" class="mr-tab${st.tab === k ? ' on' : ''}${k === 'unread' ? ' myr-tab-unread' : ''}" data-myr-tab="${k}">
        ${esc(l)}<span class="mr-tab-n">${st.items ? n(k) : '–'}</span></button>`).join('');
    host.querySelectorAll('[data-myr-tab]').forEach(b => b.addEventListener('click', () => { st.tab = b.dataset.myrTab; st.readNow.clear(); renderList(); }));
  }

  function renderList() {
    renderTabs();
    const host = $('[data-myr-list]');
    if (!host) return;
    if (st.signedOut) {
      host.innerHTML = `<div class="mr-empty"><div class="mr-empty-t">Sign in to see your reports</div><p>They're kept in your Kryex account, so every computer you sign in on shows the same ones.</p>
        <button type="button" class="btn btn-primary btn-sm" data-open-settings="account">Go to Account</button></div>`;
      host.querySelector('[data-open-settings]')?.addEventListener('click', () => window.__kryexOpenSettings?.('account'));
      return;
    }
    if (!st.items && st.err) {
      host.innerHTML = `<div class="mr-empty"><div class="mr-empty-t">Couldn't load your reports</div><p>${esc(st.err)}</p>
        <button type="button" class="btn btn-outline btn-sm" data-myr-retry>Try again</button></div>`;
      host.querySelector('[data-myr-retry]').addEventListener('click', () => { st.err = ''; load(); });
      return;
    }
    if (!st.items) {
      host.innerHTML = `<div class="mr-list">${[0, 1, 2].map(i => `<div class="mr-skel" style="opacity:${1 - i * 0.25}"></div>`).join('')}</div>`;
      return;
    }
    if (!st.items.length) {
      host.innerHTML = `<div class="mr-empty myr-empty"><div class="myr-empty-ic"><svg class="ico"><use href="#i-bug"/></svg></div>
        <div class="mr-empty-t">No reports yet</div>
        <p>Found a bug, have an idea, or got stuck? Tell us — a sentence is enough. You'll see what happens to it here, with our replies.</p>
        <button type="button" class="btn btn-primary btn-sm" data-myr-new2>Send a report</button></div>`;
      host.querySelector('[data-myr-new2]').addEventListener('click', () => newReport());
      return;
    }
    const rows = filtered();
    if (!rows.length) {
      host.innerHTML = `<div class="mr-empty"><div class="mr-empty-t">Nothing matches</div><p>Try another status or type, or clear the search.</p>
        <button type="button" class="btn btn-outline btn-sm" data-myr-clear>Clear filters</button></div>`;
      host.querySelector('[data-myr-clear]').addEventListener('click', () => {
        st.tab = 'all'; st.q = ''; st.kind = 'all';
        const qi = $('[data-myr-q]'); if (qi) qi.value = '';
        const ki = $('[data-myr-kind]'); if (ki) ki.value = 'all';
        renderList();
      });
      return;
    }
    host.innerHTML = `<div class="mr-list">${rows.map(rowHtml).join('')}</div>
      <p class="mr-foot">${st.email ? `Our replies are also emailed to ${esc(st.email)}. ` : ''}Reports and replies are kept in your Kryex account.</p>`;
    wireRows(host);
  }

  function rowHtml(i) {
    const s = statusOf(i);
    const k = kindOf(i);
    const isOpen = st.open.has(i.id);
    const id = `myr-${i.id}`;
    const nRep = (i.replies || []).length;
    const news = i.new_replies ? `${i.new_replies === 1 ? 'New reply' : `${i.new_replies} new replies`}` : i.status_news ? 'Updated' : '';
    return `<div class="mr-item myr-item${isOpen ? ' open' : ''}${i.unread ? ' unread' : ''}" data-myr-id="${i.id}">
      <button type="button" class="mr-row" aria-expanded="${isOpen}" aria-controls="${id}" data-myr-toggle>
        <span class="mr-ic myr-ic ${esc(KINDS[i.kind] ? i.kind : 'other')}"><svg class="ico ico-sm"><use href="#${k.icon}"/></svg></span>
        <span class="mr-main">
          <span class="mr-title">${i.unread ? '<span class="myr-unread-dot" aria-label="Unread"></span>' : ''}${esc(firstLine(i.message))}</span>
          <span class="mr-meta">${esc(i.ref)} · ${esc(k.label)} · ${esc(ago(i.created_at))}${nRep ? ` · ${nRep} repl${nRep === 1 ? 'y' : 'ies'}` : ''}</span>
        </span>
        ${news ? `<span class="myr-news">${esc(news)}</span>` : ''}
        <span class="mr-pill ${s.cls}">${esc(s.label)}</span>
        <svg class="mr-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
      </button>
      ${isOpen ? detailHtml(i, id) : ''}
    </div>`;
  }

  function progressHtml(i) {
    const read = i.status !== 'new';
    const closed = i.status === 'wontfix';
    const done = i.status === 'resolved' || closed;
    const step = (on, label, date, cls = '') => `<li class="myr-step${on ? ' on' : ''} ${cls}">
      <span class="myr-step-dot">${on ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 5 5L20 7"/></svg>' : ''}</span>
      <span class="myr-step-t">${esc(label)}</span>${date ? `<span class="myr-step-d">${esc(date)}</span>` : ''}</li>`;
    return `<ol class="myr-progress" aria-label="Progress">
      ${step(true, 'Sent', ago(i.created_at))}
      ${step(read, 'Read by the team', i.status === 'seen' ? ago(i.status_changed_at) : '')}
      ${step(done, closed ? 'Closed' : doneWord(i), done ? ago(i.status_changed_at) : '', closed ? 'closed' : '')}
    </ol>`;
  }

  function outcome(i) {
    if (i.status === 'resolved') return i.kind === 'bug' ? 'The Kryex team marked this fixed.' : 'The Kryex team marked this done.';
    if (i.status === 'wontfix') return (i.replies || []).length ? 'The Kryex team closed this. Their reply below explains why.' : 'The Kryex team closed this without changes.';
    if (i.status === 'seen') return (i.replies || []).length ? 'The Kryex team has read this and replied.' : "The Kryex team has read this. You'll see their reply here, and by email.";
    return "Sent. The Kryex team reads every report — you'll see their reply here, and by email.";
  }

  function detailHtml(i, id) {
    const reps = i.replies || [];
    const attach = [i.images ? `${i.images} image${i.images === 1 ? '' : 's'}` : '', i.has_logs ? 'logs' : ''].filter(Boolean).join(' + ') || 'none';
    return `<div class="mr-detail myr-detail" id="${id}">
      ${progressHtml(i)}
      <div class="mr-outcome ${statusOf(i).cls === 'ok' ? 'ok' : ''}">${esc(outcome(i))}</div>
      <div class="mr-block"><div class="mr-label">What you sent<button type="button" class="mr-copy" data-myr-copy>Copy ${esc(i.ref)}</button></div>
        <blockquote class="myr-msg">${esc(i.message)}</blockquote></div>
      <dl class="mr-facts">
        <div><dt>Sent</dt><dd>${esc(when(i.created_at))}</dd></div>
        <div><dt>Type</dt><dd>${esc(kindOf(i).label)}</dd></div>
        <div><dt>Attachments</dt><dd>${esc(attach)}</dd></div>
        ${i.app_version ? `<div><dt>App version</dt><dd>${esc(i.app_version)}</dd></div>` : ''}
      </dl>
      ${reps.length ? `<div class="mr-block"><div class="mr-label">Replies from Kryex (${reps.length})</div>
        <div class="myr-replies">${reps.map(r => `<article class="myr-reply">
          <div class="myr-reply-head"><span class="myr-avatar" aria-hidden="true">K</span>
            <span class="myr-reply-who">Kryex team</span><span class="myr-reply-when" title="${esc(when(r.created_at))}">${esc(ago(r.created_at))}</span></div>
          ${r.subject ? `<div class="myr-reply-subj">${esc(r.subject)}</div>` : ''}
          <div class="myr-reply-body">${esc(r.message)}</div>
        </article>`).join('')}</div></div>` : ''}
      <div class="mr-actions">
        <button type="button" class="btn btn-outline btn-sm" data-myr-follow>Send a follow-up</button>
      </div>
    </div>`;
  }

  function wireRows(host) {
    host.querySelectorAll('[data-myr-toggle]').forEach(b => b.addEventListener('click', () => {
      const id = Number(b.closest('[data-myr-id]').dataset.myrId);
      st.open.has(id) ? st.open.delete(id) : st.open.add(id);
      renderList();
      markOpenSeen();
      host.querySelector(`[data-myr-id="${id}"] [data-myr-toggle]`)?.focus();
    }));
    host.querySelectorAll('[data-myr-copy]').forEach(b => b.addEventListener('click', async () => {
      const it = itemFor(b);
      try { await navigator.clipboard.writeText(it?.ref || ''); b.textContent = 'Copied'; setTimeout(() => { b.textContent = `Copy ${it?.ref || ''}`; }, 1500); } catch { /* no clipboard */ }
    }));
    host.querySelectorAll('[data-myr-follow]').forEach(b => b.addEventListener('click', () => {
      const it = itemFor(b);
      if (it) newReport({ kind: KINDS[it.kind] && it.kind !== 'other' ? it.kind : 'bug', prefill: `About ${it.ref}: ` });
    }));
  }
  const itemFor = (el) => (st.items || []).find(x => x.id === Number(el.closest('[data-myr-id]')?.dataset.myrId));

  // An open report with something new is read now: locally at once, then on the server (all devices).
  async function markOpenSeen() {
    const ids = (st.items || []).filter(i => i.unread && st.open.has(i.id)).map(i => i.id);
    if (!ids.length) return;
    for (const i of st.items) if (ids.includes(i.id)) { i.unread = false; i.new_replies = 0; i.status_news = false; if (st.tab === 'unread') st.readNow.add(i.id); }
    st.unread = st.items.filter(i => i.unread).length;
    paintBadges();
    if (sectionOpen()) renderList();
    try { await window.__rpc('POST', '/account/reports-seen', { ids }); } catch { /* the next load brings it back; harmless */ }
  }

  function newReport(opts = {}) {
    const open = window.__kryexReport?.open;
    if (!open) return;
    open({ shot: false, source: 'my-reports', ...opts });
  }

  /* ── the watcher: badge + toast + desktop notification, once per update ── */
  function notifiedSet() {
    try { return new Set(JSON.parse(localStorage.getItem(NOTIFIED_KEY) || '[]')); } catch { return new Set(); }
  }
  function saveNotified(set) {
    try { localStorage.setItem(NOTIFIED_KEY, JSON.stringify([...set].slice(-300))); } catch { /* storage full / blocked */ }
  }
  const updateKey = (u) => `${u.id}|${u.status_news ? u.status : ''}|${u.new_replies || 0}|${u.subject || ''}`;
  function describe(u) {
    if (u.new_replies) return { title: 'Kryex replied to your report', body: `${u.ref}${u.subject ? ` — ${u.subject}` : ''}` };
    const word = u.status === 'resolved' ? (u.kind === 'bug' ? 'fixed' : 'done') : 'closed';
    return { title: `Your report was marked ${word}`, body: `${u.ref} — open My reports to see it.` };
  }
  function openReport(id) {
    if (id) st.open.add(Number(id));
    window.__kryexOpenSettings?.('reports');
  }

  async function check(force) {
    if (st.checking) return;
    if (!force && Date.now() - st.lastCheck < FOCUS_GAP) return;
    st.checking = true; st.lastCheck = Date.now();
    try {
      const { body } = await window.__rpc('POST', '/account/reports-unread', {});
      if (!body || !body.ok) { if (body?.signed_out) { st.unread = 0; paintBadges(); } return; }
      const before = st.unread;
      st.unread = Number(body.unread) || 0;
      paintBadges();
      const seen = notifiedSet();
      const fresh = (body.latest || []).filter(u => !seen.has(updateKey(u)));
      if (fresh.length) {
        fresh.forEach(u => seen.add(updateKey(u)));
        saveNotified(seen);
        const one = fresh.length === 1 ? describe(fresh[0]) : { title: 'Updates on your reports', body: `${fresh.length} of your reports have news.` };
        toast(`${one.title}: ${one.body}`, { duration: 9000, onClick: () => openReport(fresh.length === 1 ? fresh[0].id : null) });
        // A desktop notification only while Kryex isn't the focused window, like every other one (the toast covers
        // the focused case); Settings › Capabilities › Desktop notifications silences it.
        if (!document.hasFocus() && window.__kryexOsNotificationsEnabled?.() !== false) {
          const title = /^Kryex\b/.test(one.title) ? one.title : `Kryex — ${one.title.charAt(0).toLowerCase()}${one.title.slice(1)}`;
          window.kryex?.notify?.({ title, body: one.body,
                                   detail: { type: 'report', reportId: fresh.length === 1 ? fresh[0].id : null } });
        }
      }
      if (sectionOpen() && st.unread !== before) load(true);
    } catch { /* offline: the next check tries again */ }
    finally { st.checking = false; }
  }

  window.kryex?.onNotificationClicked?.((detail) => { if (detail?.type === 'report') openReport(detail.reportId); });
  window.addEventListener('focus', () => check(false));
  window.addEventListener('kryex:online', () => { check(true); if (sectionOpen()) { st.err = ''; load(!!st.items); } });
  setTimeout(() => check(true), 8000);
  setInterval(() => { if (!document.hidden) check(true); }, CHECK_EVERY);

  window.__kryexMyReports = { check: () => check(true), open: openReport, unread: () => st.unread };

  window.addEventListener('kryex:settings-section-shown', (e) => {
    if (e.detail?.section === 'reports') mount();
    else clearInterval(st.timer);
    paintBadges();
  });
})();
