/* ═══════════════════════════════════════════════════════════════════════
   KRYEX CODE — Workspace selection.

   /code/chat needs a real repo_path to do anything useful. v1 default is
   the backend's own folder (set in main.js) so the agent is immediately
   usable; the badge lets the user point it at a different project.
   No-ops entirely outside Electron (prototype mode keeps its mock badge).
   ═══════════════════════════════════════════════════════════════════════ */
(() => {
  const HAS_HOST = typeof window.kryex !== 'undefined';
  if (!HAS_HOST) return;

  const badge = document.getElementById('ws-badge');
  if (!badge) return;

  // Kryex's own internal default sandbox folder (no repo ever explicitly
  // picked) is NOT a real workspace — the sidebar's session-list groups it
  // under "No workspace" (see sessions.js's repoName/group_repo_path), and
  // this badge needs to agree, or the same underlying state reads as two
  // different names in two places ("kryex_local_session" here, "No
  // workspace" there) — confirmed live as a real point of confusion.
  // Recognized the same cheap way sessions.js does: by its last path
  // segment, since the renderer has no direct access to main.js's appdata
  // root to compare full paths against.
  function isInternalDefaultWorkspace(p) {
    if (!p) return true;
    const last = p.replace(/\\/g, '/').split('/').filter(Boolean).pop() || '';
    return last.toLowerCase() === 'kryex_local_session';
  }
  function baseName(p) {
    if (isInternalDefaultWorkspace(p)) return 'No workspace';
    return p.replace(/\\/g, '/').split('/').filter(Boolean).pop() || p;
  }
  const escapeHtml = (s) => String(s ?? '').replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function setBadge(path) {
    window.__kryexWorkspacePath = path;
    // Rebuild the SAME structure the static markup starts with (folder
    // icon + a proper .ws-name span), not bare text — a bare text node
    // has no box for .ws-badge .ws-name's overflow/ellipsis rule to apply
    // to, so a long name silently ignored the CSS truncation entirely and
    // just kept growing the badge ("getting bigger, no cleanness").
    badge.innerHTML = `<svg class="ico ico-xs ws-folder"><use href="#i-folder"/></svg><span class="ws-name">${escapeHtml(baseName(path))}</span> <svg class="ico ico-xs chev"><use href="#i-chevron-down"/></svg>`;
    // A custom tooltip (data-tip, styled in shell.css), not the native
    // title= — the OS tooltip is what "not premium" was pointing at, and
    // it can't be reached until after ~1s of hovering with no visual
    // affordance that anything is even there. Same "No workspace" collapse
    // as the visible label itself — real bug, reported live: the tooltip
    // was leaking the raw internal sandbox path
    // (C:\Users\...\AppData\Roaming\Kryex\kryex_local_session) on hover
    // even though the badge's own text already said "No workspace";
    // showing internal app plumbing to the user was exactly the mistake
    // this whole area was already fixed for once.
    badge.dataset.tip = isInternalDefaultWorkspace(path) ? 'No workspace' : path;
  }

  window.kryex.workspace.get().then(setBadge).catch(() => {});

  async function switchTo(pathPromise) {
    const path = await pathPromise;
    setBadge(path);
    window.kryex.log('info', `[workspace] switched to ${path}`);
    // Real user feedback: this badge sits directly in the CURRENT
    // conversation's own header (its tooltip literally says "the workspace
    // it's running in"), so switching it was expected to redirect the
    // conversation actually open right now — not just change the default
    // for the next brand-new one. Reuses the EXACT same move (backend
    // /code/sessions/move + local sync) "Move to workspace" already does,
    // via sessions.js's shared helper, so there's one canonical code path
    // for this, not two that could drift.
    const activeCv = window.__kryexActiveConv?.();
    if (activeCv?.convId) {
      if (activeCv.repoRoot) {
        // Already locked (this conv has sent at least once, so it's
        // persisted on disk) — actually move it.
        window.__kryexMoveConvToWorkspace?.(activeCv.convId, path).catch(e =>
          window.kryex.log('warn', `[workspace] failed to move active conversation: ${e.message}`));
      } else {
        // Never sent yet — nothing locked, nothing on disk to move
        // (/code/sessions/move would 404 for a conv with zero persisted
        // history). It already follows the badge on its first real send;
        // this just makes that visible immediately rather than only
        // after that first send resolves it.
        activeCv.repoRoot = path;
      }
    }
    // A workspace switch invalidates the current session list scoping —
    // reload so the sidebar reflects sessions for the new folder context.
    window.__kryexReloadSessions?.();
  }
  // Exposed so onboarding.js's "Open a project folder" choice can reuse
  // the EXACT same native-picker-then-refresh-badge flow the menu's own
  // "Change directory" uses, instead of duplicating badge/reload logic.
  window.__kryexWorkspaceSwitchTo = switchTo;

  // Programmatic switch (no native dialog) — used by the sidebar's
  // per-group "+" button (sessions.js) to start a new session scoped to a
  // repo the user's already worked in, without re-picking it every time.
  // `path` falsy resets to the internal default sandbox (the "No
  // workspace" group's own "+" button). Shares switchTo's exact after-
  // effects (badge + session-list refresh) via the same path-in-a-promise
  // shape switchTo already expects.
  window.__kryexSwitchWorkspace = (path) => switchTo(window.kryex.workspace.set(path || ''));

  // Clicking the badge no longer jumps straight into the native folder
  // picker — it shows a small menu first (same anchored-popover pattern as
  // the session-row kebab menu) so "Change directory" is one deliberate
  // choice among a few, not the only thing that can happen on click.
  const menu = document.getElementById('ws-menu');
  // The mouse is still hovering the badge (that's how the click happened),
  // so the CSS hover-tooltip stays visible for as long as the menu is
  // open too — both anchored to roughly the same spot below the badge, so
  // they physically overlapped and made "Change directory" unreadable.
  // .menu-open suppresses the tooltip (see shell.css) for exactly the
  // window the popover is on screen.
  function closeMenu() { menu?.classList.remove('open'); badge.classList.remove('menu-open'); }
  badge.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!menu) { switchTo(window.kryex.workspace.pick()); return; }
    const reopening = menu.classList.contains('open');
    document.querySelectorAll('.popover.open').forEach(p => p.classList.remove('open'));
    if (reopening) { badge.classList.remove('menu-open'); return; }

    // "Show in Explorer" / "Copy path" only make sense against a REAL
    // folder the user actually picked — real bug, reported live: in "No
    // workspace" mode they still opened/copied Kryex's own internal
    // sandbox folder, a confusing implementation detail (and, worse, not
    // even the folder any GIVEN conversation's files actually live in —
    // each no-repo conversation gets its own PRIVATE sandbox now, so this
    // one shared path was never the right answer for either action).
    // "Change directory" is the only universally meaningful action here.
    const isNoWorkspace = isInternalDefaultWorkspace(window.__kryexWorkspacePath);
    menu.innerHTML = (isNoWorkspace ? '' : `
      <button class="pop-item" data-action="reveal"><svg class="ico ico-sm"><use href="#i-external"/></svg> Show in Explorer</button>
      <button class="pop-item" data-action="copy"><svg class="ico ico-sm"><use href="#i-copy"/></svg> Copy path</button>`)
      + `<button class="pop-item" data-action="change"><svg class="ico ico-sm"><use href="#i-folder"/></svg> Change directory</button>`;
    menu.classList.add('open');
    badge.classList.add('menu-open');
    requestAnimationFrame(() => window.__kryexAnchorPopover?.(badge, menu, { align: 'left', preferBelow: true }));

    menu.querySelectorAll('.pop-item').forEach(item => item.addEventListener('click', (ev) => {
      ev.stopPropagation();
      closeMenu();
      const action = item.dataset.action;
      if (action === 'reveal') {
        // workspace.reveal is a NEW preload/main-process binding — a running
        // app whose window hasn't been fully quit+relaunched since it was
        // added is still holding the OLD preload without it. Fail loud
        // instead of silently swallowing the TypeError (which looked to the
        // user exactly like a dead button — nothing happened, no clue why).
        if (typeof window.kryex.workspace.reveal !== 'function') {
          window.kryex.log('warn', '[workspace] reveal() missing from preload — fully quit and relaunch Kryex to pick up the update, a page reload alone isn\'t enough for main-process/preload changes.');
          return;
        }
        window.kryex.workspace.reveal().catch(e => window.kryex.log('error', `[workspace] reveal failed: ${e.message}`));
      }
      else if (action === 'copy') navigator.clipboard?.writeText(window.__kryexWorkspacePath || '').catch(() => {});
      else if (action === 'change') switchTo(window.kryex.workspace.pick());
    }));
  });
  document.addEventListener('click', (e) => {
    if (!e.target.closest('#ws-menu') && !e.target.closest('#ws-badge')) closeMenu();
  });
})();
