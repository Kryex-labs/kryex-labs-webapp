/* ═══════════════════════════════════════════════════════════════════════
   KRYEX CODE — In-app updates (renderer). The work is done by the main
   process (app/src/updater.js); this is what people see:

   • a small card in the sidebar, just above the account row, when a new version exists
     (in the flow, so it never covers the account chip or anything else; a floating card
     bottom-left only while the sidebar is collapsed):
       Windows  "Kryex Code 0.2.33 is available · Update now" → download with
                progress → "Restart to update" (installs over this version,
                keeps conversations and settings, reopens Kryex)
       macOS    "… · Download" (opens the new .dmg)
     with "What's new" (the release notes) and "Later" (hidden until the next
     start, or until there's an even newer version);
   • account menu → "Check for updates" ("You're on the latest version", or
     the card);
   • "Restart to update" waits while any conversation has a task running —
     an update never stops someone's work.

   Automatic updates (Windows, installs that need no admin -- st.self_install, 2026-11-06), like Claude's desktop
   app: the download runs quietly (no card); once it's ready a small card says it installs when Kryex is closed,
   with "Restart now". If Kryex is left open, it restarts by itself at a quiet moment -- never while a task runs,
   a terminal or background process is running, or the person is around (no input for 10 minutes with Kryex in
   the background, 30 with it in front) -- and reopens where it was. After an update: "Updated to <version>".
   No-ops outside the desktop app.
   ═══════════════════════════════════════════════════════════════════════ */
(() => {
  const U = window.kryex?.update;
  if (!U) return;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const toast = (msg, level = 'info') => window.__kryexToast?.(msg, { level, duration: 5000 });
  const running = () => { try { return !!window.__kryexConvStore?.anyRunning?.(); } catch { return false; } };

  let st = null;
  let card = null;
  let hiddenFor = '';          // "Later": hide the card for this version until the next start
  let manualAsked = false;     // a person pressed "Check for updates": answer them even when there's nothing new
  let suspended = false;       // a suspended account isn't nagged to update (an explicit "Check for updates" still answers)
  let shownByAsk = false;
  // Last time the person touched Kryex (any key, click, scroll or mouse move): the idle restart waits for quiet.
  let lastInput = Date.now();
  ['pointerdown', 'pointermove', 'keydown', 'wheel', 'focus'].forEach((t) => window.addEventListener(t, () => { lastInput = Date.now(); }, { capture: true, passive: true }));
  const IDLE_AWAY_MS = 10 * 60 * 1000;      // Kryex in the background
  const IDLE_FRONT_MS = 30 * 60 * 1000;     // Kryex in front, but nobody has touched it

  function ensureCard() {
    if (!card) {
      card = document.createElement('div');
      card.className = 'kx-upd';
      card.setAttribute('role', 'status');
      card.setAttribute('aria-live', 'polite');
      card.hidden = true;
      card.addEventListener('click', onClick);
    }
    place();
    return card;
  }

  // Where the card lives: in the sidebar above the account row (pushing the session list up a little, covering nothing),
  // or floating bottom-left while the sidebar is collapsed (the account chip is hidden with it then).
  function place() {
    if (!card) return;
    const row = document.querySelector('.sidebar .account-row');
    const side = row?.closest('.sidebar');
    const open = side && !document.querySelector('.app.sidebar-collapsed') && side.getBoundingClientRect().width > 160;
    const anchor = open ? (row.previousElementSibling?.matches('hr') ? row.previousElementSibling : row) : null;
    if (anchor) {
      if (card.nextElementSibling !== anchor || card.parentElement !== anchor.parentElement) anchor.parentElement.insertBefore(card, anchor);
      card.classList.add('in-side');
    } else {
      if (card.parentElement !== document.body) document.body.appendChild(card);
      card.classList.remove('in-side');
    }
  }

  function render() {
    const c = ensureCard();
    const s = st || {};
    const active = ['available', 'downloading', 'ready', 'installing', 'manual'].includes(s.status) && s.latest;
    // Required (postponed five times, or a release marked required): a blocking sheet the moment nothing is running.
    if (active && s.required && !running() && s.status !== 'installing') { c.hidden = true; renderRequired(s); return; }
    closeRequired();
    // Just updated: say so once, until it's closed or "What's new" is opened.
    if (!active && s.updated_from && !suspended) {
      c.hidden = false;
      c.innerHTML = `<div class="kx-upd-ic"><svg class="ico ico-sm"><use href="#i-check"/></svg></div><div class="kx-upd-main">
        <div class="kx-upd-t">Updated to Kryex Code ${esc(s.current)}</div>
        <div class="kx-upd-a"><button type="button" class="kx-upd-link" data-act="whatsnew">What’s new</button></div></div>
        <button type="button" class="kx-upd-x" data-act="seen" aria-label="Close" title="Close"><svg class="ico ico-xs"><use href="#i-x"/></svg></button>`;
      return;
    }
    // Installs by itself: quiet while it downloads (unless someone asked), a calm card once it's ready.
    const quietDownload = s.self_install && ['available', 'downloading'].includes(s.status) && !shownByAsk;
    const show = active && !quietDownload && (s.required || hiddenFor !== s.latest) && (!suspended || shownByAsk);
    c.hidden = !show;
    if (!show) return;
    const v = esc(s.latest);
    const busy = running();
    const later = '<button type="button" class="kx-upd-x" data-act="later" aria-label="Later" title="Later"><svg class="ico ico-xs"><use href="#i-x"/></svg></button>';
    const notes = '<button type="button" class="kx-upd-link" data-act="notes">What’s new</button>';
    let body = '';
    if (s.status === 'available') {
      body = `<div class="kx-upd-t">Kryex Code ${v} is available</div>
        <div class="kx-upd-s">It downloads in the background. Your conversations and settings stay.</div>
        <div class="kx-upd-a"><button type="button" class="btn btn-primary btn-sm" data-act="download">Update now</button>${notes}</div>`;
    } else if (s.status === 'downloading') {
      const p = Math.max(0, Math.min(100, Number(s.progress) || 0));
      body = `<div class="kx-upd-t">Downloading Kryex Code ${v}…</div>
        <div class="kx-upd-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${p}"><i style="width:${p}%"></i></div>
        <div class="kx-upd-s">${p}% · you can keep working</div>`;
    } else if (s.status === 'ready' && s.self_install) {
      body = `<div class="kx-upd-t">Kryex Code ${v} is ready</div>
        <div class="kx-upd-s">${busy ? 'It installs by itself when you close Kryex, or when the running task is done and Kryex is idle.' : 'It installs by itself when you close Kryex. Your conversations and settings stay.'}</div>
        <div class="kx-upd-a"><button type="button" class="btn btn-primary btn-sm" data-act="install" ${busy ? 'disabled' : ''}>Restart now</button>${notes}</div>`;
    } else if (s.status === 'ready') {
      body = `<div class="kx-upd-t">Kryex Code ${v} is ready</div>
        <div class="kx-upd-s">${busy ? 'Finish or stop the running task, then restart to update.' : 'Kryex closes for a moment, installs it and opens again where you left off.'}</div>
        <div class="kx-upd-a"><button type="button" class="btn btn-primary btn-sm" data-act="install" ${busy ? 'disabled' : ''}>Restart to update</button>${notes}</div>`;
    } else if (s.status === 'installing') {
      body = `<div class="kx-upd-t">Installing Kryex Code ${v}…</div>
        <div class="kx-upd-s">Kryex will open again in a moment.</div>`;
    } else if (s.status === 'manual') {
      body = `<div class="kx-upd-t">Kryex Code ${v} is available</div>
        <div class="kx-upd-s">${esc(s.error) || 'Download it and open it to install. Your conversations and settings stay.'}</div>
        <div class="kx-upd-a"><button type="button" class="btn btn-primary btn-sm" data-act="open">Download</button>${notes}</div>`;
    }
    const closable = s.status !== 'installing' && s.status !== 'downloading' && !s.required;
    const left = Math.max(0, (Number(s.required_after) || 5) - (Number(s.dismissed) || 0));
    const nudge = !s.self_install && s.dismissed > 0 && left > 0 && left <= 2 && s.status !== 'downloading' ? `<div class="kx-upd-s kx-upd-nudge">Postponed ${s.dismissed} time${s.dismissed === 1 ? '' : 's'} — after ${left} more this update becomes required.</div>` : '';
    c.innerHTML = `<div class="kx-upd-ic"><svg class="ico ico-sm"><use href="#i-download"/></svg></div><div class="kx-upd-main">${body}${nudge}</div>${closable ? later : ''}`;
  }

  // The required-update sheet: no Later, no close. Restart (or download) is the only way on; it waits for a running
  // task to finish, and it never appears while one runs.
  let req = null;
  function closeRequired() { if (req) { req.remove(); req = null; } }
  function renderRequired(s) {
    const v = esc(s.latest);
    const times = Number(s.dismissed) || 0;
    const why = times >= (Number(s.required_after) || 5)
      ? `You postponed this update ${times} times. To keep Kryex Code working reliably it now needs to be installed before you continue.`
      : 'This release contains required fixes and must be installed before you continue.';
    let action = '', note = '';
    if (s.status === 'ready') { action = '<button type="button" class="btn btn-primary" data-act="install">Restart to update</button>'; note = 'Kryex closes for a moment, installs the update and opens again where you left off. Your conversations and settings stay.'; }
    else if (s.status === 'downloading') { const p = Math.max(0, Math.min(100, Number(s.progress) || 0)); action = `<div class="kx-upd-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${p}"><i style="width:${p}%"></i></div><div class="kx-upd-s">Downloading… ${p}%</div>`; }
    else if (s.status === 'available') { action = '<button type="button" class="btn btn-primary" data-act="download">Download and install</button>'; }
    else { action = '<button type="button" class="btn btn-primary" data-act="open">Download Kryex Code ' + v + '</button>'; note = 'Install it, then open Kryex Code again.'; }
    const html = `<div class="kx-sheet" role="alertdialog" aria-modal="true" aria-label="Update required"><div class="kx-sheet-body" style="padding:22px 22px 20px">
        <div class="kx-upd-req-ico"><svg class="ico"><use href="#i-download"/></svg></div>
        <h2>Update required</h2>
        <p>Kryex Code ${v} is available. ${esc(why)}</p>
        <div class="kx-upd-req-actions">${action}<button type="button" class="kx-upd-link" data-act="notes">What’s new</button></div>
        ${note ? `<div class="kx-upd-req-note">${esc(note)}</div>` : ''}
      </div></div>`;
    if (!req) {
      req = document.createElement('div');
      req.className = 'kx-sheet-overlay kx-upd-required';
      req.addEventListener('click', onClick);
      document.body.appendChild(req);
    }
    if (req.innerHTML !== html) req.innerHTML = html;
  }

  async function onClick(e) {
    const b = e.target.closest('[data-act]');
    if (!b || b.disabled) return;
    const act = b.dataset.act;
    if (act === 'later') {
      hiddenFor = st?.latest || '';
      try { const r = await U.dismiss?.(); if (r) st = r; } catch { /* the card still hides for this run */ }
      render(); return;
    }
    if (act === 'notes') { U.open('notes'); return; }
    if (act === 'whatsnew' || act === 'seen') {
      if (act === 'whatsnew') U.open('current');
      try { const r = await U.seenUpdated?.(); if (r) st = r; else if (st) st = { ...st, updated_from: '' }; } catch { if (st) st = { ...st, updated_from: '' }; }
      render(); return;
    }
    if (act === 'open') { U.open('download'); return; }
    if (act === 'download') { b.disabled = true; st = await U.download(); render(); return; }
    if (act === 'install') {
      if (running()) { render(); return; }
      b.disabled = true;
      const r = await U.install({ reason: 'button' });
      if (!r?.ok) toast(r?.error || "The update couldn't start.", 'warn');
    }
  }

  function onStatus(next) {
    const before = st?.status;
    st = next;
    if (hiddenFor && next.latest && next.latest !== hiddenFor) hiddenFor = '';   // an even newer version shows again
    render();
    if (manualAsked && before === 'checking') {
      manualAsked = false;
      if (next.status === 'current') toast(`You’re on the latest version (${next.current}).`);
      else if (next.status === 'error') toast(next.error || "Couldn't check for updates.", 'warn');
      else if (['available', 'manual', 'ready'].includes(next.status)) { hiddenFor = ''; render(); }
    }
  }

  async function checkNow() {
    document.querySelectorAll('.popover').forEach((p) => p.classList.remove('open'));
    if (st?.status === 'dev') { toast('Updates are checked in the installed app.'); return; }
    shownByAsk = true;
    if (['available', 'downloading', 'ready', 'installing', 'manual'].includes(st?.status)) { hiddenFor = ''; render(); return; }
    manualAsked = true;
    const r = await U.check({ manual: true });
    if (r) onStatus(r);
  }

  // The server pushes the newest release over the live stream (stream.js's 3 s local poll hands it here): check
  // right away instead of at the updater's next 6-hourly look. The updater still decides (newer? asset? checksum).
  let pushed = '';
  window.__kryexOnPushedVersion = async (v) => {
    v = String(v || '');
    if (!v || v === pushed) return;
    pushed = v;
    if (!st || st.current === v || st.latest === v || ['checking', 'downloading', 'installing', 'ready'].includes(st.status)) return;
    try { const r = await U.check({ manual: false }); if (r) onStatus(r); } catch { /* the slow check still runs */ }
  };

  window.addEventListener('kryex:account-state', (e) => {
    const d = e.detail || {};
    const now = !!(d.account?.suspended || d.suspended);
    if (now !== suspended) { suspended = now; render(); }
  });
  U.onStatus(onStatus);
  U.state().then((s) => { if (s) { st = s; render(); } }).catch(() => {});
  // "Restart to update" turns on by itself once the running task ends; a required update takes over then too.
  setInterval(() => { if (st?.status === 'ready' || st?.required) render(); }, 3000);

  // Left open with an update ready: restart and install at a quiet moment (see the header). Every condition is
  // checked again right before, and the main process re-checks terminals; any doubt means "not now".
  let idleTrying = false;
  async function idleInstallIfQuiet(now = Date.now()) {
    if (idleTrying || !st || st.status !== 'ready' || !st.self_install) return false;
    if (running()) return false;
    const quiet = now - lastInput;
    const front = document.hasFocus() && document.visibilityState === 'visible';
    if (quiet < (front ? IDLE_FRONT_MS : IDLE_AWAY_MS)) return false;
    if (document.querySelector('.kx-sheet-overlay:not(.kx-upd-required), .sp-edit-scrim.open')) return false;   // a dialog is open
    idleTrying = true;
    try {
      // Background processes the agent started (dev servers, watchers) would die with a restart.
      let jobs = null;
      try { const { body } = await window.__rpc('POST', '/code/processes/list', {}); jobs = body; } catch { jobs = null; }
      const list = Array.isArray(jobs?.processes) ? jobs.processes : (Array.isArray(jobs) ? jobs : null);
      if (!list || list.some((j) => !j || !['exited', 'killed', 'stopped', 'done', 'failed'].includes(String(j.status || '').toLowerCase()))) return false;
      if (running() || Date.now() - lastInput < quiet - 1000) return false;          // someone came back meanwhile
      const r = await U.install({ reason: 'idle' });
      return !!r?.ok;
    } catch { return false; } finally { idleTrying = false; }
  }
  setInterval(() => { idleInstallIfQuiet(); }, 30 * 1000);
  window.__kryexUpdateCard = { render, state: () => st, reshow: () => { hiddenFor = ''; render(); },   // tests (reshow = what the next launch does)
    idleInstallIfQuiet, setLastInput: (t) => { lastInput = t; } };
  // Sidebar collapsed / expanded / resized: move the card between the sidebar and its floating spot.
  const app = document.querySelector('.app');
  if (app) new MutationObserver(() => { if (card && !card.hidden) place(); }).observe(app, { attributes: true, attributeFilter: ['class'] });
  window.addEventListener('resize', () => { if (card && !card.hidden) place(); });
  document.getElementById('menu-check-updates')?.addEventListener('click', checkNow);
  window.__kryexCheckForUpdates = checkNow;
})();
