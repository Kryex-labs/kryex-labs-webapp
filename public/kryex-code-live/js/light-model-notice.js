/* ═══════════════════════════════════════════════════════════════════════
   KRYEX CODE — Mode recommendation for small models on bigger tasks.

   Kryex runs many models, including small ones people configure themselves (local 7-14B models, Mistral 7B,
   Ministral, Phi, small Gemma/Qwen …; model_tier.is_small → /models/list `small`). When the conversation on screen
   runs such a model in Bypass mode and the work is bigger — the message reads as a big job, the agent made a
   checklist, or a turn has gone past a few tool calls — a quiet line above the composer recommends Manual or Auto
   mode so the person reviews each step. Capable compact models (Claude Haiku, Gemini Flash, GPT mini) never get it.
   It stays until closed with × (per conversation, remembered on this device) or until the mode changes.
   stream.js calls onTurn at a turn's start and onActivity on every tool call / checklist update.
   ═══════════════════════════════════════════════════════════════════════ */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const KEY = 'kryex.lightNotice.dismissed.v1';
  const BIG_CALLS = 4;
  const dismissed = new Set((() => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; } })());
  const saveDismissed = () => { try { localStorage.setItem(KEY, JSON.stringify([...dismissed].slice(-300))); } catch { /* per device only */ } };

  function modelOf(cv) {
    const id = cv?.modelId || $('#model-chip')?.dataset.modelId || '';
    return (window.__kryexModels || []).find((m) => m.id === id) || null;
  }

  function el() {
    let n = $('#light-notice');
    if (n) return n;
    const wrap = $('.composer-wrap'), composer = wrap && $('.composer', wrap);
    if (!composer) return null;
    n = document.createElement('div');
    n.id = 'light-notice';
    n.className = 'light-notice';
    n.setAttribute('role', 'status');
    n.hidden = true;
    wrap.insertBefore(n, $('#model-suggest', wrap) || composer);
    return n;
  }

  function render() {
    const n = el();
    if (!n) return;
    const cv = window.__kryexActiveConv?.();
    const m = modelOf(cv);
    const mode = window.__kryexPermMode?.() || 'manual';
    if (!cv || !cv._lightBig || !m?.small || mode !== 'bypass' || dismissed.has(cv.convId)) { n.hidden = true; return; }
    const name = m.label || m.model_id || m.id;
    n.innerHTML = `
      <svg class="ico ico-sm ln-ico"><use href="#i-shield"/></svg>
      <div class="ln-text">With ${esc(name)}, we recommend <b>Manual</b> or <b>Auto</b> mode for bigger tasks, so you can review each step.</div>
      <div class="ln-actions">
        <button type="button" class="btn btn-outline btn-sm ln-mode" data-mode="manual">Manual</button>
        <button type="button" class="btn btn-outline btn-sm ln-mode" data-mode="auto">Auto</button>
        <button type="button" class="btn btn-icon btn-sm ln-x" title="Close" aria-label="Close"><svg class="ico ico-xs"><use href="#i-x"/></svg></button>
      </div>`;
    n.hidden = false;
    n.querySelectorAll('.ln-mode').forEach((b) => b.addEventListener('click', () => { window.__kryexRequestPermMode?.(b.dataset.mode); setTimeout(render, 50); }));
    n.querySelector('.ln-x').addEventListener('click', () => { dismissed.add(cv.convId); saveDismissed(); n.hidden = true; });
  }

  function markBig(cv) {
    if (!cv || cv._lightBig) return;
    cv._lightBig = true;
    if (cv === window.__kryexActiveConv?.()) render();
  }

  window.__kryexLightNotice = {
    onTurn(cv, text) {
      if (!cv) return;
      try { if (window.__kryexModelSuggest?.classifyTask(text || '').size === 'heavy') markBig(cv); } catch { /* classifier optional */ }
      if (cv === window.__kryexActiveConv?.()) render();
    },
    onActivity(cv, cell, kind) {
      if (!cv || !cell) return;
      if (kind === 'plan') { markBig(cv); return; }
      cell._lnCalls = (cell._lnCalls || 0) + 1;
      if (cell._lnCalls >= BIG_CALLS) markBig(cv);
    },
    render,
  };
  ['kryex:conv-activated', 'kryex:model-chip-changed', 'kryex:perm-mode-changed'].forEach((ev) => window.addEventListener(ev, () => setTimeout(render, 0)));
})();
