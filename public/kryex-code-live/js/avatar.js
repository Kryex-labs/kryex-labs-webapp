/* ═══════════════════════════════════════════════════════════════════════
   KRYEX CODE — Settings > Avatar.

   Same "mount and take over" pattern as capabilities.js/account.js —
   prototype.js's SECTIONS.avatar is just an `<h2>Avatar</h2>` placeholder
   shown for the instant before this file's listener replaces it.

   Three independent switches (state owned by avatar-settings.js, never
   here — this file only renders and reacts) plus a live preview of the
   character sitting calmly at the top, so a toggle's effect is visible
   without leaving the page. Exists because the character now does real
   work (live turn state, the done/error bubble, the follow-up-adjacent
   speech bubble) for some users and reads as off-brand chrome for others
   (e.g. an enterprise/compliance-facing demo) — this is the opt-out.
   ═══════════════════════════════════════════════════════════════════════ */
(() => {
  const $ = (s, r = document) => r.querySelector(s);

  const content = () => $('#settings-content');
  const sectionOpen = () => window.__kryexCurrentSettingsSection?.() === 'avatar';

  function switchRow({ id, title, desc, on }) {
    return `<div class="set-row">
      <div class="set-info">
        <div class="set-title">${title}</div>
        <div class="set-desc">${desc}</div>
      </div>
      <div class="set-ctl">
        <span class="switch" role="switch" aria-checked="${on ? 'true' : 'false'}" tabindex="0" id="${id}"></span>
      </div>
    </div>`;
  }

  function bindToggle(id, getFn, setFn, onChange) {
    const el = $(`#${id}`);
    if (!el) return;
    const sync = () => el.setAttribute('aria-checked', getFn() ? 'true' : 'false');
    const toggle = (e) => { e.stopPropagation(); setFn(!getFn()); sync(); onChange?.(); };
    el.addEventListener('click', toggle);
    el.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); toggle(e); } });
    sync();
  }

  // A single effective 3-way choice out of the two underlying settings
  // (the boolean "live" toggle + the character/ambient style string) —
  // "Off" here is a real, full kill switch: it just sets `live` false,
  // the exact same flag mountLive/onHistoryLoaded/onConvActivated already
  // check before mounting ANYTHING (no canvas, no rAF loop, zero
  // overhead) — not a new code path, a friendlier front door onto one
  // that was already fully built and tested.
  function effectiveChoice() {
    if (!(window.__kryexAvatarLiveEnabled?.() ?? true)) return 'off';
    return window.__kryexAvatarStyle?.() === 'ambient' ? 'ambient' : 'character';
  }

  function styleCaption(choice) {
    if (choice === 'off') return 'Turn Character or Ambient back on to preview it.';
    return choice === 'ambient'
      ? 'Click it — the same tour, shown as the dot-field.'
      : 'Click it — a quick tour through what it looks like at work.';
  }

  function render() {
    if (!sectionOpen()) return;
    const c = content(); if (!c) return;
    const choice = effectiveChoice();
    const isOff = choice === 'off';
    c.innerHTML = `
      <h2>Avatar</h2>
      <div class="use-card" style="display:flex;flex-direction:column;justify-content:center;align-items:center;padding:32px 0;gap:10px">
        <div id="avatar-preview" style="width:140px;height:140px${isOff ? ';display:flex;align-items:center;justify-content:center;color:var(--text-4);font-size:12px;text-align:center' : ''}">${isOff ? 'Avatar disabled' : ''}</div>
        <div class="use-caption" id="avatar-preview-caption">${styleCaption(choice)}</div>
      </div>
      <h3 class="set-subhead">Behavior</h3>
      <div class="set-row">
        <div class="set-info">
          <div class="set-title">Avatar style</div>
          <div class="set-desc">Character is the animated mascot. Ambient swaps it for a state-reactive dot field — same real-time signal, no character, built for governance-facing contexts where a mascot reads as off-register. Off is a full kill switch — nothing mounts, nothing renders, no ongoing cost at all.</div>
        </div>
        <div class="set-ctl">
          <div class="seg3" id="av-style-seg" role="radiogroup">
            <button class="seg3-btn${choice === 'character' ? ' active' : ''}" data-style-choice="character">Character</button>
            <button class="seg3-btn${choice === 'ambient' ? ' active' : ''}" data-style-choice="ambient">Ambient</button>
            <button class="seg3-btn${choice === 'off' ? ' active' : ''}" data-style-choice="off">Off</button>
          </div>
        </div>
      </div>
      ${switchRow({
        id: 'av-dashboard-switch', title: 'Dashboard companion',
        desc: 'The hanging character near the window controls while the New Session dashboard is showing. Purely decorative — no functional signal.',
        on: window.__kryexAvatarDashboardEnabled?.() ?? true,
      })}
      ${switchRow({
        id: 'av-live-switch', title: 'Live agent avatar',
        desc: 'The reactive indicator on the most recent turn — character or ambient, per the style above — that reflects what the agent is actually doing: thinking, running a tool, waiting on approval.',
        on: window.__kryexAvatarLiveEnabled?.() ?? true,
      })}
      ${switchRow({
        id: 'av-bubbles-switch', title: 'Speech bubbles',
        desc: 'Hover greetings and the short aside shown when a turn finishes. Only visible when the dashboard or live avatar above is also on.',
        on: window.__kryexAvatarBubblesEnabled?.() ?? true,
      })}`;

    bindToggle('av-dashboard-switch', window.__kryexAvatarDashboardEnabled, window.__kryexSetAvatarDashboardEnabled);
    // Re-render on change (not just re-sync its own switch) — this row
    // and the style selector's "Off" button both read/write the SAME
    // underlying flag, so flipping one has to visibly move the other too.
    bindToggle('av-live-switch', window.__kryexAvatarLiveEnabled, window.__kryexSetAvatarLiveEnabled, render);
    bindToggle('av-bubbles-switch', window.__kryexAvatarBubblesEnabled, window.__kryexSetAvatarBubblesEnabled);

    $('#av-style-seg')?.querySelectorAll('.seg3-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pick = btn.dataset.styleChoice;
        if (pick === 'off') {
          // THE BUG THIS FIXES: this used to flip ONLY `live`, but the
          // description above promises "Off is a full kill switch —
          // nothing mounts, nothing renders" — a promise it didn't keep,
          // because the Dashboard companion (mountDashboard() in
          // companion.js) is gated on a fully separate flag
          // (dashboardAvatarOn()) that this never touched. Real report:
          // picking Off here left the hanging character on the New
          // Session dashboard fully visible. Off now actually turns off
          // every avatar surface, matching what it already claimed to do.
          window.__kryexSetAvatarLiveEnabled?.(false);
          window.__kryexSetAvatarDashboardEnabled?.(false);
          window.__kryexSetAvatarBubblesEnabled?.(false);
        } else {
          window.__kryexSetAvatarStyle?.(pick);
          // Picking a real style always means "and turn it all back on"
          // if any of it was off — same reasoning already applied to
          // `live` alone before this fix, now consistently covering the
          // other two flags this same kill switch turns off together.
          window.__kryexSetAvatarLiveEnabled?.(true);
          window.__kryexSetAvatarDashboardEnabled?.(true);
          window.__kryexSetAvatarBubblesEnabled?.(true);
        }
        // Re-render rather than just re-mounting the preview — the style
        // description text, the caption below the preview, AND the two
        // other switch rows below all need to agree with the new choice,
        // not just the segmented control and the visual preview.
        render();
      });
    });

    // Preview is intentionally independent of the "Dashboard companion"/
    // "Speech bubbles" switches — it's a "here's what it looks like"
    // reference, not gated by whether the real dashboard instance is
    // currently allowed to show. It DOES follow the style choice
    // (including Off — showing nothing IS the accurate preview of Off).
    if (isOff) window.__kryexCompanion?.unmountPreview();
    else window.__kryexCompanion?.mountPreview($('#avatar-preview'));
  }

  window.addEventListener('kryex:settings-section-shown', (e) => {
    if (e.detail?.section !== 'avatar') { window.__kryexCompanion?.unmountPreview(); return; }
    render();
  });
})();
