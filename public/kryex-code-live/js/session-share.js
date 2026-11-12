/* ═══════════════════════════════════════════════════════════════════════
   KRYEX CODE — Share a session with people; import one shared with you.

   • Share (sidebar row ⋯ › Share…): named emails only, an optional note, how long it stays open (7 / 30 / 90 days),
     working notes on or off. Before anything is sent the dialog shows what will go (messages, size) and how many
     things that looked like keys or passwords Kryex removed from the copy (session_share.py scrub). After sharing,
     the same dialog lists who this conversation was shared with and can stop sharing.
   • Shared with you: a row under the session filter appears when someone shared a session with this account; its
     dialog lists them with Import (a new conversation of your own, in your current workspace) or Open when already
     imported on this computer.
   Backend: /code/share/{create,inbox,import,mine,revoke} → Kryex Cloud /v1/sessions/* (named people, org policy,
   expiry and revocation enforced there). Exposed: window.__kryexOpenSessionShare(convId), window.__kryexSharedInbox.
   ═══════════════════════════════════════════════════════════════════════ */
(() => {
  if (typeof window.kryex === 'undefined') return;
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
  const MINE_KEY = 'kryex.sharedSessions.v1';   // token -> {conv_id, to, at, expires_at} for "Shared with" in the dialog
  const SEEN_KEY = 'kryex.sharedInbox.seen.v1';
  const rpc = async (path, payload = {}) => {
    const { status, body } = await window.__rpc('POST', path, payload);
    return { status, body: body || {} };
  };
  const errOf = (b, fallback) => (b && (b.error || b.detail || b.message)) || fallback;
  const lsGet = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || '') || d; } catch (_) { return d; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) { /* per-device convenience */ } };
  const fmtBytes = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : n >= 1024 ? `${Math.round(n / 1024)} KB` : `${n} B`);
  const fmtDate = (iso) => { try { return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }); } catch (_) { return ''; } };
  const plural = (n, w) => `${Number(n || 0).toLocaleString()} ${w}${Number(n) === 1 ? '' : 's'}`;

  function scrim(id) {
    let s = document.getElementById(id);
    if (!s) {
      s = document.createElement('div');
      s.className = 'sp-edit-scrim kx-share-scrim';
      s.id = id;
      s.innerHTML = '<div class="sp-edit-card kx-share-card" role="dialog" aria-modal="true"></div>';
      s.addEventListener('click', (e) => { if (e.target === s) s.classList.remove('open'); });
      s.addEventListener('keydown', (e) => { if (e.key === 'Escape') s.classList.remove('open'); });
      document.body.appendChild(s);
    }
    return s;
  }

  /* ═══ Share dialog ═════════════════════════════════════════════════════ */
  const st = { convId: '', recipients: [], summary: null };

  async function openShare(convId) {
    if (!convId) return;
    st.convId = convId; st.recipients = []; st.summary = null;
    const s = scrim('kx-share-scrim');
    const card = $('.kx-share-card', s);
    card.innerHTML = `<h3>Share session</h3><p class="kx-share-loading">Preparing the shared copy…</p>`;
    s.classList.add('open');
    const { status, body } = await rpc('/code/share/create', { conv_id: convId, preview: true });
    if (st.convId !== convId) return;
    if (status >= 400 || !body.ok) {
      card.innerHTML = `<h3>Share session</h3><p class="kx-share-err">${esc(errOf(body, "This session can't be shared right now."))}</p>
        <div class="sp-edit-actions"><button class="btn btn-outline btn-sm" data-close>Close</button></div>`;
      $('[data-close]', card).onclick = () => s.classList.remove('open');
      return;
    }
    st.summary = body;
    renderForm(card, s);
    loadEarlier(card);
  }

  function summaryLine(sm) {
    const bits = [plural(sm.messages, 'message'), fmtBytes(sm.bytes || 0)];
    let out = esc(bits.join(' · '));
    if (sm.removed_total) out += ` · <span class="kx-share-scrubbed">Kryex removed ${esc(plural(sm.removed_total, 'thing'))} that looked like ${sm.removed_total === 1 ? 'a key or password' : 'keys or passwords'}</span>`;
    if (sm.images_dropped) out += ` · ${esc(plural(sm.images_dropped, 'image'))} left out to fit 8 MB`;
    return out;
  }

  function renderForm(card, s) {
    const sm = st.summary;
    card.innerHTML = `
      <h3>Share “${esc(sm.title)}”</h3>
      <p>The people you add get their own copy of this conversation in Kryex: the messages, the output of commands and the file contents Kryex read${sm.has_notes ? ', and its working notes' : ''}. They sign in with that email and import it. You can stop sharing at any time.</p>
      <label class="kx-share-label" for="kx-share-email">Share with</label>
      <div class="kx-share-to" id="kx-share-to">
        <input id="kx-share-email" type="email" autocomplete="off" spellcheck="false" placeholder="name@company.com — press Enter to add">
      </div>
      <label class="kx-share-label" for="kx-share-note">Note <span class="kx-share-opt">(optional)</span></label>
      <textarea id="kx-share-note" class="kx-share-note" maxlength="500" rows="2" placeholder="What should they look at?"></textarea>
      <div class="kx-share-row">
        <label class="kx-share-inline">Stays open for
          <select id="kx-share-days" class="kx-share-select">
            <option value="7">7 days</option><option value="30" selected>30 days</option><option value="90">90 days</option>
          </select>
        </label>
        ${sm.has_notes ? '<label class="kx-share-inline"><input type="checkbox" id="kx-share-notes" checked> Include working notes</label>' : ''}
      </div>
      <div class="kx-share-sum">${summaryLine(sm)}</div>
      <div class="kx-share-earlier" id="kx-share-earlier"></div>
      <div class="sp-edit-msg" id="kx-share-msg"></div>
      <div class="sp-edit-actions">
        <button class="btn btn-outline btn-sm" data-close>Cancel</button>
        <button class="btn btn-primary btn-sm" id="kx-share-go" disabled>Share</button>
      </div>`;
    const input = $('#kx-share-email', card);
    const go = $('#kx-share-go', card);
    const msg = $('#kx-share-msg', card);
    const paint = () => {
      card.querySelectorAll('.kx-share-chip').forEach((c) => c.remove());
      st.recipients.forEach((e) => {
        const chip = document.createElement('span');
        chip.className = 'kx-share-chip';
        chip.innerHTML = `${esc(e)}<button type="button" aria-label="Remove ${esc(e)}"><svg class="ico ico-xs"><use href="#i-x"/></svg></button>`;
        chip.querySelector('button').onclick = () => { st.recipients = st.recipients.filter((x) => x !== e); paint(); };
        $('#kx-share-to', card).insertBefore(chip, input);
      });
      go.disabled = !st.recipients.length && !EMAIL.test(input.value.trim());
    };
    const add = () => {
      const parts = input.value.split(/[\s,;]+/).map((x) => x.trim().toLowerCase()).filter(Boolean);
      const bad = parts.filter((x) => !EMAIL.test(x));
      parts.filter((x) => EMAIL.test(x) && !st.recipients.includes(x)).forEach((x) => st.recipients.push(x));
      if (st.recipients.length > 20) st.recipients = st.recipients.slice(0, 20);
      input.value = bad.join(' ');
      msg.textContent = bad.length ? `Check this email: ${bad[0]}` : '';
      msg.className = bad.length ? 'sp-edit-msg err' : 'sp-edit-msg';
      paint();
    };
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ',' || e.key === ';' || (e.key === 'Tab' && input.value.trim())) { e.preventDefault(); add(); }
      else if (e.key === 'Backspace' && !input.value && st.recipients.length) { st.recipients.pop(); paint(); }
    });
    input.addEventListener('input', () => { go.disabled = !st.recipients.length && !EMAIL.test(input.value.trim()); });
    input.addEventListener('blur', () => { if (input.value.trim()) add(); });
    $('#kx-share-to', card).addEventListener('click', () => input.focus());
    $('[data-close]', card).onclick = () => s.classList.remove('open');
    go.onclick = async () => {
      if (input.value.trim()) add();
      if (!st.recipients.length) return;
      go.disabled = true; go.textContent = 'Sharing…';
      msg.textContent = ''; msg.className = 'sp-edit-msg';
      const req = { conv_id: st.convId, recipients: st.recipients, note: $('#kx-share-note', card).value,
                    expires_days: Number($('#kx-share-days', card).value) || 30,
                    include_notes: $('#kx-share-notes', card) ? $('#kx-share-notes', card).checked : true };
      const { status, body } = await rpc('/code/share/create', req);
      if (status >= 400 || !body.ok) {
        go.disabled = false; go.textContent = 'Share';
        msg.className = 'sp-edit-msg err';
        msg.textContent = errOf(body, "Couldn't share — try again.");
        if (status === 401) msg.innerHTML += ' <button class="btn btn-outline btn-sm" id="kx-share-signin">Sign in</button>';
        $('#kx-share-signin', card)?.addEventListener('click', () => { s.classList.remove('open'); window.__kryexOpenSettings?.('account'); });
        return;
      }
      const mine = lsGet(MINE_KEY, {});
      mine[body.token] = { conv_id: st.convId, to: st.recipients.slice(), at: Date.now(), expires_at: body.expires_at };
      lsSet(MINE_KEY, mine);
      renderDone(card, s, body);
    };
    setTimeout(() => input.focus(), 30);
  }

  function renderDone(card, s, body) {
    const sm = st.summary;
    card.innerHTML = `
      <h3>Shared</h3>
      <p>${esc(st.recipients.join(', '))} can import “${esc(sm.title)}” from <b>Shared with you</b> in Kryex, signed in with that email. We emailed them too. Open until ${esc(fmtDate(body.expires_at))}.</p>
      <div class="kx-share-sum">${summaryLine((body.summary) || sm)}</div>
      <div class="kx-share-earlier" id="kx-share-earlier"></div>
      <div class="sp-edit-actions"><button class="btn btn-primary btn-sm" data-close>Done</button></div>`;
    $('[data-close]', card).onclick = () => s.classList.remove('open');
    loadEarlier(card);
  }

  // Who this conversation was shared with before (this computer remembers the tokens; Kryex says what's still open).
  async function loadEarlier(card) {
    const host = $('#kx-share-earlier', card);
    if (!host) return;
    const mine = lsGet(MINE_KEY, {});
    const tokens = Object.keys(mine).filter((t) => mine[t].conv_id === st.convId);
    if (!tokens.length) { host.innerHTML = ''; return; }
    const { status, body } = await rpc('/code/share/mine');
    const live = new Map((status < 400 && body.shares ? body.shares : []).map((x) => [x.token, x]));
    const rows = tokens.map((t) => ({ t, local: mine[t], srv: live.get(t) })).filter((r) => r.srv || status >= 400)
      .sort((a, b) => (b.local.at || 0) - (a.local.at || 0));
    if (!rows.length) { host.innerHTML = ''; return; }
    host.innerHTML = `<div class="kx-share-label">Shared with</div>` + rows.map(({ t, local, srv }) => {
      const to = (srv && srv.recipients) || local.to || [];
      const state = !srv ? '' : srv.revoked ? 'Stopped' : srv.expired ? 'Expired' : `Open until ${fmtDate(srv.expires_at)}${srv.import_count ? ` · imported ${plural(srv.import_count, 'time')}` : ''}`;
      const canStop = srv && !srv.revoked && !srv.expired;
      return `<div class="kx-share-item" data-token="${esc(t)}">
        <div class="kx-share-item-main"><div class="kx-share-item-to">${esc(to.join(', '))}</div><div class="kx-share-item-sub">${esc(state)}</div></div>
        ${canStop ? '<button class="btn btn-outline btn-sm" data-stop>Stop sharing</button>' : ''}
      </div>`;
    }).join('');
    host.querySelectorAll('[data-stop]').forEach((b) => b.addEventListener('click', async () => {
      const token = b.closest('.kx-share-item').dataset.token;
      b.disabled = true; b.textContent = 'Stopping…';
      const { status: s2, body: b2 } = await rpc('/code/share/revoke', { token });
      if (s2 >= 400 || !b2.ok) { b.disabled = false; b.textContent = 'Stop sharing'; window.__kryexToast?.(errOf(b2, "Couldn't stop sharing — try again.")); return; }
      loadEarlier(card);
    }));
  }

  window.__kryexOpenSessionShare = openShare;

  /* ═══ Shared with you ══════════════════════════════════════════════════ */
  const inbox = { shares: [], at: 0, busy: false };

  function inboxBtn() {
    let b = $('#shared-inbox-btn');
    if (b) return b;
    const search = $('.sidebar-top .sidebar-search');
    if (!search) return null;
    b = document.createElement('button');
    b.type = 'button';
    b.id = 'shared-inbox-btn';
    b.className = 'shared-inbox-btn';
    b.hidden = true;
    b.innerHTML = `<svg class="ico ico-sm"><use href="#i-users"/></svg><span class="sib-label">Shared with you</span><span class="sib-count"></span>`;
    b.addEventListener('click', openInbox);
    search.insertAdjacentElement('afterend', b);
    return b;
  }

  const pending = () => inbox.shares.filter((x) => !x.local_conv_id && !x.imported);

  function paintBtn() {
    const b = inboxBtn();
    if (!b) return;
    b.hidden = !inbox.shares.length;
    const n = pending().length;
    const c = $('.sib-count', b);
    c.textContent = n ? String(n) : '';
    c.hidden = !n;
    b.classList.toggle('has-new', n > 0);
  }

  async function loadInbox(force = false) {
    if (inbox.busy || (!force && Date.now() - inbox.at < 60_000)) return inbox.shares;
    inbox.busy = true;
    try {
      const { status, body } = await rpc('/code/share/inbox');
      inbox.at = Date.now();
      inbox.shares = status < 400 && Array.isArray(body.shares) ? body.shares : [];
      // Tell the person about shares that arrived since this computer last looked (the very first look included):
      // a toast in the app, and a desktop notification while Kryex isn't the window in front (main.js only shows it
      // then). Clicking either opens Shared with you.
      const seen = new Set(lsGet(SEEN_KEY, []));
      const fresh = pending().filter((x) => !seen.has(x.token));
      if (fresh.length) {
        const x = fresh[0];
        const who = x.from_name || x.from_email;
        const text = fresh.length === 1
          ? `${who} shared “${x.title}” with you — click to import it`
          : `${plural(fresh.length, 'session')} were shared with you — click to import them`;
        window.__kryexToast?.(text, { level: 'info', duration: 12000, onClick: openInbox, icon: 'i-users' });
        if (window.__kryexOsNotificationsEnabled?.() !== false) {
          window.kryex?.notify?.({ title: fresh.length === 1 ? `${who} shared a session with you` : 'Sessions shared with you',
                                   body: fresh.length === 1 ? `“${x.title}” — open Kryex to import it.` : text,
                                   detail: { type: 'shared_session', token: x.token } });
        }
      }
      lsSet(SEEN_KEY, inbox.shares.map((x) => x.token).concat([...seen]).slice(0, 400));
      paintBtn();
      if ($('#kx-inbox-scrim')?.classList.contains('open')) renderInbox();
    } catch (_) { /* offline: keep what we had */ } finally { inbox.busy = false; }
    return inbox.shares;
  }

  function openInbox() {
    scrim('kx-inbox-scrim').classList.add('open');
    renderInbox();
    loadInbox(true);
  }

  function renderInbox() {
    const s = scrim('kx-inbox-scrim');
    const card = $('.kx-share-card', s);
    const list = inbox.shares;
    card.innerHTML = `
      <h3>Shared with you</h3>
      <p>Sessions people shared with your Kryex account. Importing makes a copy of your own${window.__kryexWorkspacePath ? ' in your current workspace' : ''}; nothing you do there goes back to them.</p>
      <div class="kx-inbox-list">${list.length ? list.map((x) => `
        <div class="kx-inbox-item" data-token="${esc(x.token)}">
          <div class="kx-inbox-main">
            <div class="kx-inbox-title">${esc(x.title)}</div>
            <div class="kx-inbox-sub">From ${esc(x.from_name ? `${x.from_name} (${x.from_email})` : x.from_email)} · ${esc(plural(x.message_count, 'message'))} · ${esc(fmtDate(x.created_at))} · open until ${esc(fmtDate(x.expires_at))}</div>
            ${x.note ? `<div class="kx-inbox-note">“${esc(x.note)}”</div>` : ''}
          </div>
          <div class="kx-inbox-act">${x.local_conv_id
            ? `<button class="btn btn-outline btn-sm" data-open="${esc(x.local_conv_id)}">Open</button>`
            : `<button class="btn btn-primary btn-sm" data-import>Import</button>`}</div>
        </div>`).join('') : '<div class="side-panel-empty">Nothing has been shared with you yet. When someone shares a Kryex session with your email, it shows up here.</div>'}</div>
      <div class="sp-edit-msg" id="kx-inbox-msg"></div>
      <div class="sp-edit-actions"><button class="btn btn-outline btn-sm" data-close>Close</button></div>`;
    $('[data-close]', card).onclick = () => s.classList.remove('open');
    card.querySelectorAll('[data-open]').forEach((b) => b.addEventListener('click', () => openConv(b.dataset.open)));
    card.querySelectorAll('[data-import]').forEach((b) => b.addEventListener('click', async () => {
      const token = b.closest('.kx-inbox-item').dataset.token;
      b.disabled = true; b.textContent = 'Importing…';
      const { status, body } = await rpc('/code/share/import', { token, repo_path: window.__kryexWorkspacePath || '' });
      const msg = $('#kx-inbox-msg', card);
      if (status >= 400 || !body.ok) {
        b.disabled = false; b.textContent = 'Import';
        msg.className = 'sp-edit-msg err'; msg.textContent = errOf(body, "Couldn't import — try again.");
        if (status === 410 || status === 404) loadInbox(true);
        return;
      }
      const row = inbox.shares.find((x) => x.token === token);
      if (row) { row.local_conv_id = body.conv_id; row.imported = true; }
      paintBtn();
      openConv(body.conv_id);
    }));
  }

  function openConv(convId) {
    scrim('kx-inbox-scrim').classList.remove('open');
    window.__kryexReloadSessions?.();
    setTimeout(() => {
      const row = document.querySelector(`.sess-item-main[data-conv-id="${CSS.escape(convId)}"]`);
      if (row) { row.click(); return; }
      window.__kryexSetActiveSession?.(convId);
      window.dispatchEvent(new CustomEvent('kryex:session-selected', { detail: { convId } }));
    }, 400);
  }

  window.__kryexSharedInbox = { load: loadInbox, open: openInbox, list: () => inbox.shares.slice() };
  // First look shortly after start, then every 3 minutes and when the window comes back to the front.
  const boot = () => { inboxBtn(); setTimeout(() => loadInbox(true), 4000); setInterval(() => loadInbox(true), 3 * 60_000); };
  window.kryex?.onNotificationClicked?.((detail) => { if (detail?.type === 'shared_session') openInbox(); });
  window.addEventListener('focus', () => loadInbox(false));
  window.addEventListener('kryex:account-changed', () => loadInbox(true));
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
