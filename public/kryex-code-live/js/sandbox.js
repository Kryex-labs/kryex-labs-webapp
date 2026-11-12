/* ═══════════════════════════════════════════════════════════════════════
   KRYEX CODE — No-workspace sandbox management (keep/delete before the
   30-day auto-clean — see code_agent.py's _cleanup_old_sandboxes).

   Two entry points into the SAME dialog:
     1. Manual — the "No workspace" group's gear button (sessions.js).
     2. Automatic — a once-a-day reminder on app load, pre-filtered to
        whatever's actually expiring within 5 days, so a real deletion is
        never a surprise. Deliberately gentle: once a day at most (see
        REMINDER_SHOWN_LS), never more naggy than that.

   Host-only (window.kryex) — a real per-conversation sandbox folder is a
   real filesystem thing; nothing to manage in the static prototype.
   ═══════════════════════════════════════════════════════════════════════ */
(() => {
  const HAS_HOST = typeof window.kryex !== 'undefined';
  if (!HAS_HOST) return;

  const $  = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const scrim   = $('#sandbox-manage-scrim');
  const listEl  = $('#sandbox-manage-list');
  const titleEl = $('#sandbox-manage-title');
  const descEl  = $('#sandbox-manage-desc');
  const keepBtn = $('#sandbox-manage-keep-btn');
  const delBtn  = $('#sandbox-manage-delete-btn');
  if (!scrim || !listEl) return;

  let currentRows = [];   // whatever the dialog is showing right now

  async function fetchStatus() {
    try {
      const { body } = await window.__rpc('POST', '/code/sandbox/status', {});
      return body?.sessions || [];
    } catch (e) {
      window.kryex.log?.('warn', `[sandbox] status fetch failed — ${e.message}`);
      return [];
    }
  }

  function renderRows(rows) {
    currentRows = rows;
    if (!rows.length) {
      listEl.innerHTML = `<div class="sandbox-manage-empty">Nothing to manage right now.</div>`;
      syncButtons();
      return;
    }
    listEl.innerHTML = rows.map(r => {
      // days_left === -1 is the backend's "retention is set to Never"
      // sentinel (Settings > Memory) — distinct from sandbox_keep (a
      // per-session override) but reads the same way in this list: never
      // auto-deleted, never shown as "about to expire."
      const neverByPolicy = r.days_left === -1;
      const daysLabel = r.sandbox_keep ? 'Kept — never auto-deleted'
                       : neverByPolicy ? 'Never auto-deleted (Settings)'
                       : `${r.days_left}d left`;
      const warnClass = r.sandbox_keep || neverByPolicy ? '' : (r.days_left <= 5 ? ' warn' : '');
      return `
      <label class="sandbox-manage-row">
        <input type="checkbox" class="sandbox-manage-check" data-conv-id="${esc(r.conv_id)}">
        <span class="sandbox-manage-row-title">${esc(r.title || 'Untitled')}</span>
        <span class="sandbox-manage-row-days${r.sandbox_keep ? ' kept' : (neverByPolicy ? ' kept' : warnClass)}">
          ${daysLabel}
        </span>
      </label>`;
    }).join('');
    $$('.sandbox-manage-check', listEl).forEach(cb => cb.addEventListener('change', syncButtons));
    syncButtons();
  }

  function selectedIds() {
    return $$('.sandbox-manage-check', listEl).filter(cb => cb.checked).map(cb => cb.dataset.convId);
  }
  function syncButtons() {
    const n = selectedIds().length;
    keepBtn.disabled = n === 0;
    delBtn.disabled = n === 0;
  }

  // `filterConvIds` — null shows every no-workspace session (manual "gear"
  // open); an array shows only those ids (the reminder's expiring subset).
  async function openDialog(filterConvIds, { reminder = false } = {}) {
    titleEl.textContent = reminder ? 'These sessions will be cleared soon' : 'Manage no-workspace sessions';
    // The real retention (Settings › Memory), not a hard-coded "30 days".
    let days = 30;
    try {
      const { body } = await window.__rpc('POST', '/code/sandbox/retention/get', {});
      if (Number.isFinite(Number(body?.days))) days = Number(body.days);
    } catch {}
    const after = days > 0 ? `${days} day${days === 1 ? '' : 's'} after` : null;
    descEl.textContent = reminder
      ? `No project folder, and no activity in a while — each will be permanently cleared ${after || 'later'} its last use unless you keep it.`
      : after
        ? `Each of these has its own private scratch space, cleared automatically ${after} its last activity. Keep the ones you still need.`
        : 'Each of these has its own private scratch space. Auto-clean is off (Settings › Memory), so they stay until you delete them.';
    listEl.innerHTML = `<div class="sandbox-manage-empty">Loading…</div>`;
    scrim.classList.add('open');
    const all = await fetchStatus();
    const rows = filterConvIds ? all.filter(r => filterConvIds.includes(r.conv_id)) : all;
    renderRows(rows);
  }
  window.__kryexOpenSandboxManage = () => openDialog(null);

  function closeDialog() { scrim.classList.remove('open'); }
  $('#sandbox-manage-close')?.addEventListener('click', closeDialog);
  scrim.addEventListener('click', (e) => { if (e.target === scrim) closeDialog(); });

  keepBtn.addEventListener('click', async () => {
    const ids = selectedIds();
    if (!ids.length) return;
    keepBtn.disabled = true;
    await Promise.all(ids.map(id =>
      window.__rpc('POST', '/code/sessions/flag', { conv_id: id, sandbox_keep: true }).catch(() => {})));
    // Refresh in place — kept rows now show "Kept", still visible (not
    // yanked out from under the user mid-review) rather than vanishing.
    const all = await fetchStatus();
    const shownIds = currentRows.map(r => r.conv_id);
    renderRows(all.filter(r => shownIds.includes(r.conv_id)));
  });

  delBtn.addEventListener('click', async () => {
    const ids = selectedIds();
    if (!ids.length) return;
    const n = ids.length;
    const label = n === 1
      ? (currentRows.find(r => r.conv_id === ids[0])?.title || 'this session')
      : `these ${n} sessions`;
    if (!window.confirm(`Permanently delete ${typeof label === 'string' && n === 1 ? `“${label}”` : label}? This can't be undone.`)) return;
    delBtn.disabled = true;
    await Promise.all(ids.map(id =>
      window.__rpc('POST', '/code/sessions/delete', { conv_id: id }).catch(() => {})));
    window.__kryexReloadSessions?.();
    const remaining = currentRows.filter(r => !ids.includes(r.conv_id));
    renderRows(remaining);
  });

  /* ── Reminder — once a day at most, only when something's really soon ── */
  const REMINDER_SHOWN_LS = 'kryexSandboxReminderShownDate';
  (async () => {
    try {
      const today = new Date().toISOString().slice(0, 10);
      if (localStorage.getItem(REMINDER_SHOWN_LS) === today) return;
      const all = await fetchStatus();
      // days_left === -1 means retention is set to "Never" (Settings ->
      // Memory) — nothing is actually expiring, so it must never trigger
      // this reminder, same as sandbox_keep.
      const expiring = all.filter(r => !r.sandbox_keep && r.days_left >= 0 && r.days_left <= 5);
      if (!expiring.length) return;
      localStorage.setItem(REMINDER_SHOWN_LS, today);
      openDialog(expiring.map(r => r.conv_id), { reminder: true });
    } catch { /* never let a reminder check break app startup */ }
  })();
})();
