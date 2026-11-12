/* ═══════════════════════════════════════════════════════════════════════
   KRYEX CODE — Mac permission banners.

   Reactive, not proactive: shown the moment something the agent actually
   tried gets blocked by a macOS privacy permission (Automation, and
   whatever else this grows to later) — never a blanket "grant everything
   up front" prompt at startup. Real user instruction: the banner only
   makes sense once there's a concrete thing it was needed FOR, same
   reasoning iOS/macOS's own "ask on first use" permission model follows.

   One shared banner shape for any current or future Mac permission —
   title, plain-language reason, and a button that deep-links straight to
   the exact System Settings pane (see main.js's openMacSettingsPane,
   which validates `pane` against a fixed allowlist — this file never
   passes anything else through). No-ops entirely outside Electron, same
   convention as every other host-only file here.
   ═══════════════════════════════════════════════════════════════════════ */
(() => {
  const HAS_HOST = typeof window.kryex !== 'undefined';
  if (!HAS_HOST) return;

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function openMacSettingsPane(pane) {
    window.kryex.postToHost(JSON.stringify({ command: 'openMacSettingsPane', pane }));
  }

  /** { title, detail, pane, action, id } -- `pane` (optional) must match one
   *  of main.js's allowlisted keys ('automation', 'microphone',
   *  'filesAndFolders', ...) and adds "Open System Settings"; `action`
   *  (optional) is { label, run } for a banner whose fix isn't a settings
   *  page (e.g. re-asking the Keychain). De-dupes by id (default: the pane)
   *  so a repeated failure doesn't stack identical banners. */
  function showMacPermissionBanner({ title, detail, pane, action, id: bannerId }) {
    const id = `mac-perm-${bannerId || pane}`;
    const old = document.getElementById(id);
    if (old) {
      if (!action) return;
      old.remove();            // refresh an actionable banner (e.g. after a retry)
    }
    const el = document.createElement('div');
    el.id = id;
    el.className = 'mac-perm-banner';
    el.innerHTML = `
      <svg class="ico mac-perm-icon"><use href="#i-shield"/></svg>
      <div class="mac-perm-body">
        <div class="mac-perm-title">${esc(title)}</div>
        <div class="mac-perm-detail">${esc(detail)}</div>
      </div>
      <div class="mac-perm-actions">
        ${action ? `<button class="btn btn-accent-outline btn-sm mac-perm-action" type="button">${esc(action.label)}</button>` : ''}
        ${pane ? `<button class="btn ${action ? 'btn-outline' : 'btn-accent-outline'} btn-sm mac-perm-open" type="button">${/Mac/i.test(navigator.platform || navigator.userAgent) ? 'Open System Settings' : 'Open Settings'}</button>` : ''}
        <button class="btn btn-outline btn-sm mac-perm-dismiss" type="button">Dismiss</button>
      </div>`;
    document.body.appendChild(el);
    el.querySelector('.mac-perm-action')?.addEventListener('click', () => { try { action.run(); } catch {} });
    el.querySelector('.mac-perm-open')?.addEventListener('click', () => { openMacSettingsPane(pane); });
    el.querySelector('.mac-perm-dismiss').addEventListener('click', () => { el.remove(); });
  }
  function hideMacPermissionBanner(bannerId) {
    document.getElementById(`mac-perm-${bannerId}`)?.remove();
  }

  /* ── Stored-key protection (macOS Keychain / Linux keyring) ───────────
     Saved model keys, account tokens and config keys are encrypted with a
     key the OS keystore holds (local-key.js + kryex_secrets.py). When the
     keystore refuses -- typically macOS after an update, if the user clicked
     Deny on "Kryex wants to use your confidential information" -- saved
     keys can't be opened. Say exactly that and offer the one-click fix. */
  const KEY_PROBLEMS = {
    'keychain-denied': {
      title: 'Allow Kryex to use your Keychain',
      detail: 'Your saved API keys and sign-in are encrypted with a key kept in the macOS Keychain, and macOS blocked Kryex from reading it — so saved keys can’t be used right now. Click “Allow Keychain access”, then choose “Always Allow” in the macOS prompt (enter your Mac password if asked).',
      retry: true,
    },
    'keystore-denied': {
      title: 'Your keyring blocked Kryex',
      detail: 'Saved API keys and sign-in are encrypted with a key kept in your system keyring, which refused access. Unlock the keyring, then try again.',
      retry: true,
    },
    'no-system-keyring': {
      title: 'No system keyring found',
      detail: 'Kryex encrypts saved API keys with your system keyring, but none is running (install GNOME Keyring or KWallet). Until then saved keys are stored unencrypted, readable only by your user account.',
    },
    'keystore-unavailable': {
      title: 'Secure key storage is unavailable',
      detail: 'Kryex couldn’t reach your system’s secure key storage, so saved API keys are stored unencrypted, readable only by your user account.',
    },
    'key-corrupt': {
      title: 'Kryex’s encryption key is damaged',
      detail: 'The key that encrypts your saved API keys can’t be read. Re-enter your model keys in Settings › Models and sign in again.',
    },
  };
  function onSecretsStatus(st) {
    if (!st) return;
    if (st.protected) { hideMacPermissionBanner('keystore'); return; }
    const info = KEY_PROBLEMS[st.problem];
    if (!info) return;          // e.g. "waiting for the app": a real answer follows
    showMacPermissionBanner({
      id: 'keystore', title: info.title, detail: info.detail,
      action: info.retry ? {
        label: keystoreActionLabel(),
        run: () => window.kryex.postToHost(JSON.stringify({ command: 'retryLocalKey' })),
      } : null,
    });
  }
  function keystoreActionLabel() {
    return /Mac/i.test(navigator.platform || navigator.userAgent) ? 'Allow Keychain access' : 'Try again';
  }
  window.addEventListener('kryex:secrets-status', (e) => onSecretsStatus(e.detail));
  window.addEventListener('kryex:backend-ready', async () => {
    try {
      const r = await window.__rpc('GET', '/secrets/status');
      onSecretsStatus(r?.body);
    } catch {}
  });

  window.__kryexShowMacPermissionBanner = showMacPermissionBanner;
  window.__kryexHideMacPermissionBanner = hideMacPermissionBanner;
})();
