/* ═══════════════════════════════════════════════════════════════════════
   KRYEX CODE — Account (Settings → Account).

   Signed out: one "Sign in" button. The whole sign-in / create-account
   experience (email + password, code, Google, Microsoft, …) lives on Kryex
   Cloud's hosted /auth/login page; the desktop mints a `state`
   (POST /account/signin-browser), opens that page in the system browser and
   polls until the session lands.

   Signed in: everything about the person, all of it kept on Kryex Cloud
   (/v1/account), the way Claude's own Settings → Account works:
     Profile         photo, full name, what Kryex calls you, your work, and your
                     instructions (the last three go into the agent's system prompt)
     Account         log out of all devices, role, organization, team
     Plan            the models your plan includes
     Active sessions every device signed in, this one marked; sign any out
     This device     license, sync, sign out
   Google / GitHub sign-ins fill the name and photo the first time.

   No-ops entirely outside Electron.
   ═══════════════════════════════════════════════════════════════════════ */
(() => {
  const HAS_HOST = typeof window.kryex !== 'undefined';
  if (!HAS_HOST) return;

  const $ = (s, r = document) => r.querySelector(s);
  const log = (m) => window.kryex.log('info', `[account] ${m}`);
  const warn = (m) => window.kryex.log('warn', `[account] ${m}`);

  function escapeHtml(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  const acc = {
    state: null,          // last /account/state response (local)
    details: null,        // last /account/details response (Kryex Cloud)
    detailsErr: '',
    pollTimer: null,
    confirming: '',       // which sign-out button is waiting for its second click
    busy: {},             // action -> true while it runs (render() shows the spinner)
    fieldStatus: {},      // profile field -> 'saving' | 'saved' | 'error'
  };

  const SPIN = '<span class="kacc-spin" aria-hidden="true"></span>';
  const anyBusy = (prefix) => Object.keys(acc.busy).some(k => k.startsWith(prefix));
  async function withBusy(key, fn) {
    if (acc.busy[key]) return;
    acc.busy[key] = true; render();
    try { return await fn(); }
    finally { delete acc.busy[key]; render(); }
  }
  // A button that shows a spinner and its busy label while `key` runs.
  function busyBtn(key, label, busyLabel, attrs, cls) {
    const on = !!acc.busy[key];
    return `<button type="button" class="${cls}${on ? ' kacc-busy' : ''}" ${attrs} ${on ? 'disabled aria-busy="true"' : ''}>${on ? SPIN + escapeHtml(busyLabel) : escapeHtml(label)}</button>`;
  }
  function fieldStatusHtml(field) {
    const st = acc.fieldStatus[field];
    if (st === 'saving') return `<span class="kacc-fstat" data-fstat="${field}" role="status">${SPIN}Saving</span>`;
    if (st === 'saved') return `<span class="kacc-fstat ok" data-fstat="${field}" role="status">Saved</span>`;
    if (st === 'error') return `<span class="kacc-fstat err" data-fstat="${field}" role="status">Not saved</span>`;
    return `<span class="kacc-fstat" data-fstat="${field}" role="status"></span>`;
  }
  function setFieldStatus(field, st) {
    acc.fieldStatus[field] = st;
    const el = document.querySelector(`[data-fstat="${field}"]`);
    if (el) el.outerHTML = fieldStatusHtml(field);
    clearTimeout(acc[`fst_${field}`]);
    if (st === 'saved') acc[`fst_${field}`] = setTimeout(() => setFieldStatus(field, ''), 2200);
  }

  function sectionIsOpen() {
    return window.__kryexCurrentSettingsSection?.() === 'account';
  }

  function startPoll() {
    if (acc.pollTimer) return;
    acc.pollTimer = setInterval(() => {
      if (!sectionIsOpen()) { stopPoll(); return; }
      loadState(true);
    }, 3000);
  }
  function stopPoll() {
    if (acc.pollTimer) { clearInterval(acc.pollTimer); acc.pollTimer = null; }
  }

  async function loadState(silent) {
    try {
      const { body } = await window.__rpc('POST', '/account/state', {});
      const wasSignedOut = !acc.state || !acc.state.signed_in;
      acc.state = body;
      if (!body.signed_in) acc.details = null;
      render();
      if (body.signed_in && (!acc.details || !silent)) loadDetails();
      if (silent && wasSignedOut && body.signed_in) {
        log('background sign-in landed (finished in the browser)');
        window.__kryexReloadModels?.();
        window.__kryexReloadAccount?.();
      }
    } catch (e) {
      warn(`state load failed — ${e.message}`);
    }
  }

  async function loadDetails() {
    try {
      const { body } = await window.__rpc('POST', '/account/details', {});
      if (body.signed_out) { afterSignedOut('This device was signed out from another device.'); return; }
      if (!body.ok) { acc.detailsErr = body.error || 'Could not load your account'; render(); return; }
      acc.details = body; acc.detailsErr = '';
      render();
      window.__kryexReloadAccount?.();          // the sidebar picks up the name and photo
      loadOrgContent();
    } catch (e) {
      acc.detailsErr = e.message; render();
    }
  }

  // What the organization's admin set for everyone (read-only here): shown above the person's own instructions.
  async function loadOrgContent() {
    try {
      const { body } = await window.__rpc('POST', '/code/org/content', {});
      const next = body && !body.error ? body : null;
      if (JSON.stringify(next) !== JSON.stringify(acc.org)) { acc.org = next; render(); }
    } catch (_) { /* nothing to show */ }
  }

  function orgInstructionsHtml() {
    const text = (acc.org?.instructions?.content || '').trim();
    if (!text) return '';
    const n = (acc.org?.skills || []).length;
    return `
        <div class="set-row kacc-row-col">
          <div class="set-info">
            <div class="set-title">Your organization's instructions</div>
            <div class="set-desc">Set by your admin for everyone using Kryex at your organization. Kryex follows these first, then yours below.${n ? ` Your organization also shares ${n} skill${n === 1 ? '' : 's'} — see Settings › Memory › Skills.` : ''}</div>
          </div>
          <div class="kacc-org-instr" tabindex="0" aria-label="Your organization's instructions (read-only)">${escapeHtml(text)}</div>
        </div>`;
  }

  function msgHtml() { return '<div class="kacc-msg" id="kacc-msg"></div>'; }
  function setMsg(text, ok) {
    const el = $('#kacc-msg');
    if (el) { el.textContent = text || ''; el.className = 'kacc-msg' + (ok ? ' ok' : text ? ' err' : ''); }
  }
  function toast(text, kind) {
    if (window.__kryexToast) window.__kryexToast(text, { level: kind === 'error' ? 'warn' : 'info', duration: kind === 'error' ? 8000 : 3000 });
    else setMsg(text, kind !== 'error');
  }

  // ── small format helpers ───────────────────────────────────────────────
  const fmtDate = (iso) => {
    if (!iso) return '—';
    const d = new Date(iso);
    if (isNaN(d)) return '—';
    return d.toLocaleString(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
  };
  const fmtDay = (iso) => {
    const d = iso ? new Date(iso) : null;
    return d && !isNaN(d) ? d.toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' }) : '—';
  };
  const initials = (name, email) => {
    const n = String(name || '').trim();
    if (n) { const p = n.split(/\s+/); return ((p[0][0] || '') + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase(); }
    return String(email || '?').slice(0, 2).toUpperCase();
  };
  const ROLE_LABEL = { admin: 'Admin', org_admin: 'Org admin', policy_admin: 'Policy admin', team_admin: 'Team admin', developer: 'Member', auditor: 'Auditor' };
  const PROVIDER_LABEL = { google: 'Google', github: 'GitHub', azure: 'Microsoft', microsoft: 'Microsoft', email: 'email', apple: 'Apple' };
  function deviceName(s) {
    const label = String(s.label || '').trim();
    const plat = String(s.platform || '').trim();
    if (label && plat && !label.toLowerCase().includes(plat.toLowerCase())) return `${label} (${plat})`;
    return label || (plat ? `Kryex Code (${plat})` : 'Kryex Code');
  }

  function avatarHtml(local, email, cls) {
    if (local?.avatar) return `<span class="${cls}"><img src="${escapeHtml(local.avatar)}" alt=""></span>`;
    return `<span class="${cls}">${escapeHtml(initials(local?.full_name, email))}</span>`;
  }

  function signoutBtn(key, label, confirmLabel, attrs, cls = 'btn btn-outline btn-sm') {
    const busy = !!acc.busy['signout:' + key];
    const other = !busy && anyBusy('signout:');
    const on = acc.confirming === key;
    if (busy) return `<button type="button" class="${cls} kacc-busy" disabled aria-busy="true">${SPIN}Signing out…</button>`;
    return `<button type="button" class="${cls}${on ? ' kacc-confirming' : ''}" data-signout-key="${escapeHtml(key)}" ${attrs} ${other ? 'disabled' : ''}>${escapeHtml(on ? confirmLabel : label)}</button>`;
  }

  function render() {
    const host = $('#kacc-body');
    if (!host) return;
    const s = acc.state;
    if (!s) { host.innerHTML = '<p class="kacc-sub">Could not reach the local backend.</p>'; return; }

    // Waiting: the browser round-trip for every sign-in method.
    if (!s.signed_in && s.oauth_pending) {
      startPoll();
      host.innerHTML = `<div class="kacc-stage"><div class="kacc-form-panel-standalone">
        <img class="kacc-logo" src="assets/img/kryex-logo.png" alt="Kryex Labs">
        <h3 class="kacc-title">Waiting on your browser</h3>
        <p class="kacc-sub">Finish signing in on the page that just opened.</p>
        <div class="kacc-waiting"><span class="kacc-spinner"></span> Kryex signs you in automatically</div>
        <div class="kacc-row"><button type="button" class="btn btn-outline btn-sm" data-cancel-wait>Cancel</button></div>${msgHtml()}
      </div></div>`;
      wireCommon(host);
      return;
    }

    stopPoll();

    if (!s.signed_in) {
      host.innerHTML = `<div class="kacc-stage"><div class="kacc-shellcard">
        <div class="kacc-banner">
          <div class="kacc-banner-fx"></div>
          <div class="kacc-banner-head">
            <img class="kacc-logo" src="assets/img/kryex-logo.png" alt="Kryex Labs">
            <div>
              <h3 class="kacc-brand-title">Kryex Account</h3>
              <p class="kacc-brand-sub">Free models, zero API keys.</p>
            </div>
          </div>
          <div class="kacc-feature-row">
            <div class="kacc-feature"><span class="kacc-feature-ico"><svg class="ico ico-sm"><use href="#i-check"/></svg></span><span>Free Kryex-hosted models out of the box</span></div>
            <div class="kacc-feature"><span class="kacc-feature-ico"><svg class="ico ico-sm"><use href="#i-check"/></svg></span><span>No API key setup needed to get started</span></div>
            <div class="kacc-feature"><span class="kacc-feature-ico"><svg class="ico ico-sm"><use href="#i-check"/></svg></span><span>Your own configured models and keys always stay local</span></div>
          </div>
        </div>
        <div class="kacc-panel-row kacc-panel-row-solo">
          <div class="kacc-illustration">
            <div class="kacc-hello">
              <h4 class="kacc-hello-title">Welcome</h4>
              <p class="kacc-hello-sub">Sign in or create an account — opens in your browser.</p>
            </div>
            <div class="kacc-hologram" aria-hidden="true">
              <div class="kacc-holo-glow"></div>
              <div class="kacc-holo-beam"></div>
              <img class="kacc-holo-logo" src="assets/img/kryex-logo.png" alt="">
              <div class="kacc-holo-base"></div>
            </div>
          </div>
          <div class="kacc-form-panel kacc-form-panel-solo">
            ${s.locked ? `<div class="kacc-notice">You're still signed in${s.email ? ` as ${escapeHtml(s.email)}` : ''}, but macOS hasn't let Kryex open your saved sign-in yet. Click “Allow Keychain access” in the banner, then choose “Always Allow”. Signing in again here also works.</div>` : ''}
            ${!s.locked && (s.session_ended?.message || acc.signedOutNotice) ? `<div class="kacc-notice">${escapeHtml(s.session_ended?.message || acc.signedOutNotice)}</div>` : ''}
            <button type="button" class="kacc-primary" data-signin-browser>Sign in</button>
            <p class="kacc-sub" style="margin-top:12px;text-align:center;">Email, Google, Microsoft — pick any on the page that opens.</p>
            ${msgHtml()}
          </div>
        </div>
      </div></div>`;
      wireCommon(host);
      return;
    }

    // ── signed in ─────────────────────────────────────────────────────────
    acc.signedOutNotice = '';
    const a = s.account;
    if (!acc.details) acc.fieldStatus = {};
    const d = acc.details;
    const prof = d?.profile || {};
    const local = d?.local || { full_name: a.full_name, display_name: a.display_name, name: a.name, avatar: a.avatar };
    const suspended = !!a.suspended;
    const tierClass = suspended ? 'suspended' : (a.tier === 'pro' ? 'pro' : a.tier === 'enterprise' ? 'ent' : 'free');
    const tierLabel = suspended ? 'Suspended' : a.tier;
    const loading = !d && !acc.detailsErr;
    const dis = d ? '' : 'disabled';
    const workRoles = d?.work_roles || [];
    // "Other: <their words>" shows as Other plus the words in their own box.
    const workRaw = prof.work_role || '';
    const workChoice = workRaw.startsWith('Other: ') ? 'Other' : workRaw;
    const workOther = workRaw.startsWith('Other: ') ? workRaw.slice(7) : '';
    const sessions = d?.sessions || [];
    const others = sessions.filter(x => !x.current);
    const provider = PROVIDER_LABEL[prof.sign_in_provider] || prof.sign_in_provider || '';

    host.innerHTML = `<div class="kacc-signed-in kacc-v2">
      <div class="kacc-hero">
        ${avatarHtml(local, a.email, 'kacc-hero-avatar')}
        <div class="kacc-hero-id">
          <div class="kacc-hero-name">${escapeHtml(local.name || a.email.split('@')[0])}</div>
          <div class="kacc-hero-meta">
            <span>${escapeHtml(a.email)}</span>
            <span class="kacc-tier kacc-tier-${tierClass}">${escapeHtml(tierLabel)}</span>
            ${provider && provider !== 'email' ? `<span class="kacc-via">Signed in with ${escapeHtml(provider)}</span>` : ''}
          </div>
        </div>
      </div>
      ${suspended ? `<div class="kacc-suspended-banner">This account has been suspended, so Kryex-provided models are unavailable. If you think this is a mistake, email support@kryexlabs.com (or ask your organization's admin, if you have one). You can still use your own configured models.</div>` : ''}
      ${acc.detailsErr ? `<div class="kacc-warn">${escapeHtml(acc.detailsErr)} <button type="button" class="btn btn-outline btn-sm" data-retry>Try again</button></div>` : ''}

      <h3 class="set-subhead">Profile</h3>
      <div class="kacc-card">
        <div class="set-row">
          <div class="set-info"><div class="set-title">Profile photo</div><div class="set-desc">PNG, JPEG, or WebP, up to 10 MB.</div></div>
          <div class="set-ctl kacc-photo-ctl">
            <span class="kacc-photo-wrap${acc.busy.photo || acc.busy.photoRemove ? ' busy' : ''}">${avatarHtml(local, a.email, 'kacc-photo')}${acc.busy.photo || acc.busy.photoRemove ? `<span class="kacc-photo-busy">${SPIN}</span>` : ''}</span>
            ${busyBtn('photo', local.avatar ? 'Change' : 'Upload', 'Uploading…', `data-photo-pick ${dis} ${acc.busy.photoRemove ? 'disabled' : ''}`, 'btn btn-outline btn-sm')}
            ${local.avatar ? busyBtn('photoRemove', 'Remove', 'Removing…', `data-photo-remove ${dis} ${acc.busy.photo ? 'disabled' : ''}`, 'btn btn-ghost btn-sm') : ''}
            <input type="file" id="kacc-photo-file" accept="image/png,image/jpeg,image/webp" hidden>
          </div>
        </div>
        <div class="set-row">
          <div class="set-info"><label class="set-title" for="kacc-fullname">Full name</label></div>
          <div class="set-ctl"><input type="text" id="kacc-fullname" class="kacc-field" maxlength="80" autocomplete="name"
            value="${escapeHtml(prof.full_name ?? local.full_name ?? '')}" placeholder="${loading ? 'Loading…' : 'Your name'}" ${dis} data-profile-field="full_name">${fieldStatusHtml('full_name')}</div>
        </div>
        <div class="set-row">
          <div class="set-info"><label class="set-title" for="kacc-callme">What should Kryex call you?</label></div>
          <div class="set-ctl"><input type="text" id="kacc-callme" class="kacc-field" maxlength="40"
            value="${escapeHtml(prof.display_name ?? local.display_name ?? '')}" placeholder="${loading ? 'Loading…' : 'e.g. your first name'}" ${dis} data-profile-field="display_name">${fieldStatusHtml('display_name')}</div>
        </div>
        <div class="set-row">
          <div class="set-info"><label class="set-title" for="kacc-work">What best describes your work?</label></div>
          <div class="set-ctl"><select id="kacc-work" class="kacc-field kacc-select" ${dis} data-profile-field="work_role">
            <option value="">Select</option>
            ${workRoles.map(w => `<option value="${escapeHtml(w)}" ${workChoice === w ? 'selected' : ''}>${escapeHtml(w)}</option>`).join('')}
          </select>${fieldStatusHtml('work_role')}</div>
        </div>
        <div class="set-row kacc-work-other-row" style="${workChoice === 'Other' ? '' : 'display:none'}">
          <div class="set-info"><label class="set-title" for="kacc-work-other">Tell us what you do</label>
            <div class="set-desc">Kryex uses this to pitch its answers to your field.</div></div>
          <div class="set-ctl"><input type="text" id="kacc-work-other" class="kacc-field" maxlength="50" autocomplete="organization-title"
            value="${escapeHtml(workOther)}" placeholder="e.g. Scientist, lawyer, musician" ${dis}><span class="kacc-fstat" aria-hidden="true"></span></div>
        </div>
        <div class="set-row">
          <div class="set-info"><label class="set-title" for="kacc-reply">How should Kryex reply?</label>
            <div class="set-desc">Applies in every chat, on every device.</div></div>
          <div class="set-ctl"><select id="kacc-reply" class="kacc-field kacc-select" ${dis} data-profile-field="reply_style">
            ${[['default', 'Balanced (default)'], ['concise', 'Short and direct'], ['detailed', 'Thorough, with explanations']]
              .map(([v, l]) => `<option value="${v}" ${(prof.reply_style || 'default') === v ? 'selected' : ''}>${l}</option>`).join('')}
          </select>${fieldStatusHtml('reply_style')}</div>
        </div>
        ${orgInstructionsHtml()}
        <div class="set-row kacc-row-col">
          <div class="set-info">
            <label class="set-title" for="kacc-instr">Instructions for Kryex</label>
            <div class="set-desc">Kryex keeps these in mind in every chat on every device, within your organization's rules.</div>
          </div>
          <textarea id="kacc-instr" class="kacc-field kacc-textarea" maxlength="4000" rows="4" ${dis}
            placeholder="e.g. Keep answers short. I work mostly in TypeScript and Python.">${escapeHtml(prof.instructions || '')}</textarea>
          <div class="kacc-instr-foot">
            <span class="kacc-count" id="kacc-instr-count">${(prof.instructions || '').length} / 4000</span>
            ${busyBtn('instr', 'Save', 'Saving…', `data-save-instr ${acc.busy.instr || acc.instrDirty ? '' : 'hidden'}`, 'btn btn-primary btn-sm')}
          </div>
        </div>
      </div>

      <h3 class="set-subhead">Account</h3>
      <div class="kacc-card">
        <div class="set-row">
          <div class="set-info"><div class="set-title">Log out of all devices</div><div class="set-desc">Signs you out everywhere, this device included.</div></div>
          <div class="set-ctl">${signoutBtn('all', 'Log out', 'Confirm log out', `data-signout-scope="all" ${dis}`)}</div>
        </div>
        <div class="set-row">
          <div class="set-info"><div class="set-title">Your role</div></div>
          <div class="set-ctl"><span class="kacc-pill">${escapeHtml(d ? (ROLE_LABEL[d.role] || d.role) : '…')}</span></div>
        </div>
        ${d?.organization?.name ? `<div class="set-row">
          <div class="set-info"><div class="set-title">Organization</div></div>
          <div class="set-ctl kacc-val">${escapeHtml(d.organization.name)}</div>
        </div>` : ''}
        ${d?.team || d?.groups?.length ? `<div class="set-row">
          <div class="set-info"><div class="set-title">Team</div></div>
          <div class="set-ctl kacc-val">${escapeHtml([d.team, ...(d.groups || [])].filter(Boolean).join(' · '))}</div>
        </div>` : ''}
        ${d?.organization?.id ? `<div class="set-row">
          <div class="set-info"><div class="set-title">Organization ID</div></div>
          <div class="set-ctl"><button type="button" class="kacc-mono" data-copy="${escapeHtml(d.organization.id)}" title="Copy">${escapeHtml(d.organization.id)}</button></div>
        </div>` : ''}
        ${prof.member_since ? `<div class="set-row">
          <div class="set-info"><div class="set-title">Member since</div></div>
          <div class="set-ctl kacc-val">${escapeHtml(fmtDay(prof.member_since))}</div>
        </div>` : ''}
      </div>

      <h3 class="set-subhead">Models included with your plan</h3>
      <div class="kacc-chips">${a.gateway_models.length
        ? a.gateway_models.map(m => `<span class="kacc-chip">${escapeHtml(m)}</span>`).join('')
        : '<span class="kacc-hint">None yet — try Sync below</span>'}</div>

      <div class="kacc-sess-head">
        <h3 class="set-subhead">Active sessions</h3>
        ${others.length ? signoutBtn('others', 'Sign out of other devices', 'Confirm sign out', 'data-signout-scope="others"', 'btn btn-ghost btn-sm') : ''}
      </div>
      <div class="kacc-card kacc-sessions">
        ${loading ? `<div class="kacc-hint kacc-loading">${SPIN}Loading your devices…</div>` : !sessions.length
          ? '<div class="kacc-hint" style="padding:14px 16px">No devices to show.</div>' : `
        <table class="kacc-table">
          <thead><tr><th>Device</th><th>IP address</th><th>Created</th><th>Updated</th><th><span class="sr-only">Actions</span></th></tr></thead>
          <tbody>${sessions.map(x => `<tr>
            <td><span class="kacc-dev">${escapeHtml(deviceName(x))}</span>
              ${x.current ? '<span class="kacc-current">Current</span>' : ''}
              ${x.blocked ? '<span class="kacc-blocked" title="Your admin blocked this device">Blocked</span>' : ''}
              ${x.app_version ? `<span class="kacc-ver">v${escapeHtml(x.app_version)}</span>` : ''}</td>
            <td class="kacc-muted">${escapeHtml(x.ip || '—')}</td>
            <td class="kacc-muted">${escapeHtml(fmtDate(x.created_at))}</td>
            <td class="kacc-muted">${escapeHtml(fmtDate(x.updated_at))}</td>
            <td class="kacc-td-act">${x.current ? '' : signoutBtn('dev:' + x.device_id, 'Sign out', 'Confirm', `data-signout-device="${escapeHtml(x.device_id)}"`, 'btn btn-ghost btn-sm')}</td>
          </tr>`).join('')}</tbody>
        </table>`}
      </div>

      <h3 class="set-subhead">This device</h3>
      <div class="kacc-card">
        <div class="set-row">
          <div class="set-info">
            <div class="set-title">Sync account</div>
            <div class="set-desc">Pull your latest plan, models and profile from Kryex Cloud.${suspended ? '' : ` License renews in ~${escapeHtml(a.license_hours_left)}h.`}</div>
          </div>
          <div class="set-ctl">${busyBtn('sync', 'Sync', 'Syncing…', 'data-refresh', 'btn btn-outline btn-sm')}</div>
        </div>
        <div class="set-row">
          <div class="set-info">
            <div class="set-title">Reset learned model behaviour</div>
            <div class="set-desc">Kryex notes what it observes about models (for example a model that once refused an image). If a model seems wrongly limited, this clears those notes so they are re-learned. Your keys, sessions and settings are not touched.</div>
          </div>
          <div class="set-ctl">${busyBtn('reset-learned', 'Reset', 'Resetting…', 'data-reset-learned', 'btn btn-outline btn-sm')}</div>
        </div>
        <div class="set-row">
          <div class="set-info"><div class="set-title">Sign out</div><div class="set-desc">Sign out of your Kryex account on this device.</div></div>
          <div class="set-ctl">${signoutBtn('this', 'Sign out', 'Confirm sign out', 'data-signout', 'btn btn-danger btn-sm')}</div>
        </div>
      </div>
      ${msgHtml()}
    </div>`;
    wireCommon(host);
    wireSignedIn(host);
  }

  function wireCommon(host) {
    host.querySelector('[data-signin-browser]')?.addEventListener('click', signinBrowser);
    host.querySelector('[data-cancel-wait]')?.addEventListener('click', cancelWait);
    host.querySelector('[data-refresh]')?.addEventListener('click', refresh);
    host.querySelector('[data-reset-learned]')?.addEventListener('click', () => withBusy('reset-learned', async () => {
      try {
        const { body } = await window.__rpc('POST', '/account/reset-learned', {});
        if (body.ok) { window.__kryexReloadModels?.(); toast(body.cleared?.length ? 'Learned model behaviour reset' : 'Nothing learned to reset', 'success'); }
        else toast(body.error || 'Reset failed', 'error');
      } catch (e) { toast(`Reset failed — ${e.message}`, 'error'); }
    }));
  }

  function wireSignedIn(host) {
    host.querySelector('[data-retry]')?.addEventListener('click', () => { acc.detailsErr = ''; render(); loadDetails(); });

    // Text fields save when you leave them (or press Enter); the select saves on change.
    host.querySelectorAll('input[data-profile-field]').forEach((el) => {
      const save = () => saveField(el.dataset.profileField, el.value);
      el.addEventListener('blur', save);
      el.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); el.blur(); } });
    });
    // Work: picking Other opens a box for their own words ("Other: Astrophysicist" is what gets saved).
    const otherRow = host.querySelector('.kacc-work-other-row');
    const otherIn = host.querySelector('#kacc-work-other');
    host.querySelector('#kacc-work')?.addEventListener('change', (e) => {
      const v = e.target.value;
      if (otherRow) otherRow.style.display = v === 'Other' ? '' : 'none';
      if (v === 'Other') {
        const words = (otherIn?.value || '').trim();
        saveField('work_role', words ? `Other: ${words}` : 'Other');
        setTimeout(() => otherIn?.focus(), 0);
      } else saveField('work_role', v);
    });
    if (otherIn) {
      const saveOther = () => { const words = otherIn.value.trim(); saveField('work_role', words ? `Other: ${words}` : 'Other'); };
      otherIn.addEventListener('blur', saveOther);
      otherIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); otherIn.blur(); } });
    }
    host.querySelector('#kacc-reply')?.addEventListener('change', (e) => saveField('reply_style', e.target.value));

    const ta = host.querySelector('#kacc-instr');
    const saveBtn = host.querySelector('[data-save-instr]');
    if (ta && saveBtn) {
      const orig = acc.details?.profile?.instructions || '';
      if (acc.instrDraft != null) { ta.value = acc.instrDraft; $('#kacc-instr-count').textContent = `${ta.value.length} / 4000`; }
      ta.addEventListener('input', () => {
        $('#kacc-instr-count').textContent = `${ta.value.length} / 4000`;
        acc.instrDraft = ta.value;
        acc.instrDirty = ta.value !== orig;
        saveBtn.hidden = !acc.instrDirty;
      });
      saveBtn.addEventListener('click', () => withBusy('instr', async () => {
        const ok = await saveField('instructions', ta.value, true);
        if (ok) { acc.instrDraft = null; acc.instrDirty = false; toast('Instructions saved', 'success'); }
      }));
    }

    const file = host.querySelector('#kacc-photo-file');
    host.querySelector('[data-photo-pick]')?.addEventListener('click', () => file?.click());
    file?.addEventListener('change', () => { if (file.files?.[0]) uploadPhoto(file.files[0]); file.value = ''; });
    host.querySelector('[data-photo-remove]')?.addEventListener('click', removePhoto);

    host.querySelectorAll('[data-copy]').forEach((b) => b.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(b.dataset.copy); toast('Copied', 'success'); } catch { /* clipboard unavailable */ }
    }));

    // Sign-out buttons: first click asks, second click does it.
    host.querySelectorAll('[data-signout-key]').forEach((b) => b.addEventListener('click', () => {
      const key = b.dataset.signoutKey;
      if (acc.confirming !== key) {
        acc.confirming = key; render();
        clearTimeout(acc.confirmTimer);
        acc.confirmTimer = setTimeout(() => { if (acc.confirming === key) { acc.confirming = ''; render(); } }, 4000);
        return;
      }
      acc.confirming = '';
      if (key === 'this') signout();
      else if (key === 'all') signOutSessions({ scope: 'all' }, key);
      else if (key === 'others') signOutSessions({ scope: 'others' }, key);
      else signOutSessions({ scope: 'one', device_id: b.dataset.signoutDevice }, key);
    }));
  }

  async function saveField(field, value, quietly) {
    const d = acc.details;
    if (!d) return false;
    const cur = (d.profile || {})[field] ?? '';
    if (String(value).trim() === String(cur).trim() && field !== 'instructions') return true;
    const inline = field !== 'instructions';
    if (inline) setFieldStatus(field, 'saving');
    try {
      const { body } = await window.__rpc('POST', '/account/profile', { [field]: value });
      if (!body.ok) { if (inline) setFieldStatus(field, 'error'); toast(body.error || 'Could not save', 'error'); return false; }
      d.profile = { ...(d.profile || {}), [field]: String(value).trim() };
      d.local = { ...(d.local || {}), full_name: body.full_name, display_name: body.display_name, name: body.name, avatar: body.avatar ?? d.local?.avatar };
      if (inline) setFieldStatus(field, 'saved');
      else if (!quietly) toast('Saved', 'success');
      if (field === 'full_name') {
        // Update the header and the sidebar in place: re-rendering would steal focus from the next field.
        const hn = document.querySelector('.kacc-hero-name');
        if (hn) hn.textContent = d.local.name || hn.textContent;
        window.__kryexReloadAccount?.();
      }
      return true;
    } catch (e) { if (inline) setFieldStatus(field, 'error'); toast(`Could not save — ${e.message}`, 'error'); return false; }
  }

  // The photo is resized here to a 256 px square (centre crop) before upload.
  function resizeImage(fileObj) {
    return new Promise((resolve, reject) => {
      if (!/^image\/(png|jpeg|webp)$/.test(fileObj.type)) { reject(new Error('Use a PNG, JPEG or WebP image.')); return; }
      if (fileObj.size > 10 * 1024 * 1024) { reject(new Error('That image is over 10 MB.')); return; }
      const url = URL.createObjectURL(fileObj);
      const img = new Image();
      img.onload = () => {
        const S = 256, side = Math.min(img.naturalWidth, img.naturalHeight);
        const c = document.createElement('canvas'); c.width = S; c.height = S;
        const ctx = c.getContext('2d');
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, S, S);
        URL.revokeObjectURL(url);
        let out = c.toDataURL('image/webp', 0.9);
        if (!out.startsWith('data:image/webp')) out = c.toDataURL('image/png');
        resolve(out);
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("That image couldn't be read.")); };
      img.src = url;
    });
  }

  function uploadPhoto(fileObj) {
    return withBusy('photo', async () => {
      try {
        const dataUrl = await resizeImage(fileObj);
        const { body } = await window.__rpc('POST', '/account/avatar', { data: dataUrl });
        if (!body.ok) { toast(body.error || 'Could not save your photo', 'error'); return; }
        if (acc.details) acc.details.local = { ...(acc.details.local || {}), ...body };
        window.__kryexReloadAccount?.();
        toast('Photo updated', 'success');
      } catch (e) { toast(e.message, 'error'); }
    });
  }

  function removePhoto() {
    return withBusy('photoRemove', async () => {
      try {
        const { body } = await window.__rpc('POST', '/account/avatar-remove', {});
        if (!body.ok) { toast(body.error || 'Could not remove your photo', 'error'); return; }
        if (acc.details) acc.details.local = { ...(acc.details.local || {}), ...body };
        window.__kryexReloadAccount?.();
      } catch (e) { toast(e.message, 'error'); }
    });
  }

  function signOutSessions(req, key) {
    return withBusy('signout:' + key, async () => {
      try {
        const { body } = await window.__rpc('POST', '/account/sessions-signout', req);
        if (!body.ok) { toast(body.error || 'Could not sign out', 'error'); return; }
        if (body.this_device) { afterSignedOut(''); return; }
        toast(body.signed_out === 1 ? 'Signed out of that device' : `Signed out of ${body.signed_out} devices`, 'success');
        await loadDetails();
      } catch (e) { toast(`Could not sign out — ${e.message}`, 'error'); }
    });
  }

  function afterSignedOut(notice) {
    acc.details = null;
    acc.signedOutNotice = notice || '';
    window.__kryexReloadModels?.();
    window.__kryexReloadAccount?.();
    loadState();
  }

  async function signinBrowser() {
    const btn = $('[data-signin-browser]');
    if (btn) { btn.disabled = true; btn.innerHTML = SPIN + 'Opening browser…'; btn.setAttribute('aria-busy', 'true'); }
    acc.signedOutNotice = '';
    try {
      const { body } = await window.__rpc('POST', '/account/signin-browser', {});
      if (!body.ok) {
        setMsg(body.error || 'Could not start sign-in', false);
        if (btn) { btn.disabled = false; btn.textContent = 'Sign in'; }
        return;
      }
      window.__hostCommand({ command: 'openExternalUrl', url: body.url });
      loadState();
    } catch (e) {
      setMsg(`Sign-in failed — ${e.message}`, false);
      if (btn) { btn.disabled = false; btn.textContent = 'Sign in'; }
    }
  }

  function cancelWait() {
    acc.state = { signed_in: false };
    render();
  }

  function refresh() {
    return withBusy('sync', async () => {
      try {
        const { body } = await window.__rpc('POST', '/account/refresh', {});
        if (body.ok) {
          window.__kryexReloadModels?.(); window.__kryexReloadAccount?.();
          await loadDetails();
          toast('Account synced', 'success');
          loadState(true);
        } else toast(body.error || 'Sync failed', 'error');
      } catch (e) { toast(`Sync failed — ${e.message}`, 'error'); }
    });
  }

  function signout() {
    return withBusy('signout:this', async () => {
      try {
        await window.__rpc('POST', '/account/signout', {});
        log('signed out');
        afterSignedOut('');
      } catch (e) { toast(`Sign out failed — ${e.message}`, 'error'); }
    });
  }

  async function checkSignedOutNotice() {
    try {
      const { body } = await window.__rpc('POST', '/account/signed-out-notice', {});
      if (body.signed_out_elsewhere || body.notice?.message) {
        acc.signedOutNotice = body.notice?.message || 'This device was signed out from another device. Sign in again to continue.';
        if (sectionIsOpen()) render();
        // Once per sign-out, not on every look (the notice stays until the next sign-in).
        const at = body.notice?.at || 0;
        if (body.signed_out_elsewhere || (at && at !== acc.noticeShownAt)) {
          acc.noticeShownAt = at;
          window.__kryexToast?.(body.notice?.reason === 'refresh_invalid' ? 'Your Kryex session ended — sign in again'
            : 'Signed out of Kryex from another device', { level: 'info', duration: 6000 });
        }
        window.__kryexReloadModels?.();
        window.__kryexReloadAccount?.();
      }
    } catch { /* backend not up yet */ }
  }

  function mount() {
    const content = $('#settings-content');
    if (!content) return;
    content.innerHTML = `<div class="kacc-shell"><h2>Account</h2><div id="kacc-body" class="kacc-body-fill"><p class="kacc-sub">Loading…</p></div></div>`;
    acc.confirming = '';
    checkSignedOutNotice().then(() => loadState());
  }

  window.addEventListener('kryex:settings-section-shown', (e) => {
    if (e.detail?.section === 'account') mount();
    else stopPoll();
  });
  window.addEventListener('kryex:backend-ready', () => setTimeout(checkSignedOutNotice, 1500));
  // Back from the browser sign-in ("Return to Kryex Code" -> kryex://open):
  // pick up the new session now rather than at the next poll.
  window.addEventListener('kryex:deep-link', () => {
    loadState(true);
    window.__kryexReloadAccount?.();
  });
  // Connection back: reload what failed (no manual Try again needed).
  window.addEventListener('kryex:online', () => {
    if (sectionIsOpen() && acc.state?.signed_in && (acc.detailsErr || !acc.details)) { acc.detailsErr = ''; loadDetails(); }
  });

  // Sidebar account-menu popover's "View changelog": the release notes of every version, in the browser. (It used to
  // be a button with nothing behind it -- a user's report, KX-660.)
  const CHANGELOG_URL = 'https://github.com/Kryex-labs/kryex-code-releases/releases';
  window.__kryexOpenChangelog = () => {
    document.querySelectorAll('.popover').forEach(p => p.classList.remove('open'));
    if (HAS_HOST) window.__hostCommand?.({ command: 'openExternalUrl', url: CHANGELOG_URL });
    else window.open(CHANGELOG_URL, '_blank', 'noopener');
  };
  document.getElementById('menu-changelog')?.addEventListener('click', () => window.__kryexOpenChangelog());

  // Sidebar account-menu popover's "Log out".
  document.getElementById('menu-signout')?.addEventListener('click', () => {
    document.querySelectorAll('.popover').forEach(p => p.classList.remove('open'));
    signout();
  });
})();
