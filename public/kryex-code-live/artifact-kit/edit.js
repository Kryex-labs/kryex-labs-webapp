/* Kryex Artifacts — edit mode.
   Loaded into the artifact frame only when the person turns on Edit in the
   Artifacts pane (kit.js injects it on {type:'kx-edit', on:true}). Lets them
   work on the page directly:

     Text  — click any heading, paragraph, cell, KPI or pill and type.
             Double-click a chart to edit its labels and values.
     Move  — drag cards, KPI tiles, sections and table rows to reorder them;
             hover a block for Duplicate and Delete.
     Draw  — pen and highlighter over the page; click a stroke in Erase to remove it.

   Done serializes the page (minus everything the kit draws at runtime and
   all edit-mode markup) and posts {type:'kx-save', html} to the host, which
   saves it as a new version and tells the agent. Undo covers moves, deletes,
   duplicates, chart edits and strokes; typing uses the browser's own undo. */
(function () {
  'use strict';
  if (window.__kxEdit) { window.__kxEdit.enter(); return; }

  const TEXT_SEL = 'h1,h2,h3,h4,p,li,td,th,summary,label,blockquote,figcaption,' +
    '.kx-eyebrow,.kx-sub,.kx-kpi-label,.kx-kpi-value,.kx-kpi-delta,.kx-pill,.kx-callout,.kx-tab,.kx-meta > span,.kx-foot';
  const MOVE_SEL = '.kx-page > *,.kx-grid > *,.kx-card,.kx-kpi,.kx-section,details.kx-collapse,.kx-callout,tbody > tr,[data-kx-panel] > *';
  const NS = 'http://www.w3.org/2000/svg';
  const INKS = [
    { name: 'Blue', color: '#2f6fed' }, { name: 'Red', color: '#d6334a' },
    { name: 'Green', color: '#12a37f' }, { name: 'Yellow', color: '#f2c230', hl: true },
  ];

  let mode = 'text';
  let dirty = false;
  let ink = INKS[0];
  const undo = [];

  // ── Styles + toolbar (removed again on save) ─────────────────────────
  const style = document.createElement('style');
  style.setAttribute('data-kx-edit', '');
  style.textContent = `
    .kx-edit-bar { position: fixed; z-index: 2147483000; left: 50%; bottom: max(14px, env(safe-area-inset-bottom, 0px)); transform: translateX(-50%);
      display: flex; align-items: center; gap: 4px; padding: 5px; border-radius: 12px; background: var(--kx-text); color: var(--kx-bg);
      box-shadow: 0 8px 28px rgba(0,0,0,.28); font: 600 12.5px var(--kx-font); user-select: none; }
    .kx-edit-bar button { appearance: none; border: 0; background: transparent; color: inherit; font: inherit; height: 30px; padding: 0 11px; border-radius: 8px; cursor: pointer; opacity: .78; }
    .kx-edit-bar button:hover { opacity: 1; background: color-mix(in srgb, var(--kx-bg) 14%, transparent); }
    .kx-edit-bar button[aria-pressed="true"] { opacity: 1; background: color-mix(in srgb, var(--kx-bg) 22%, transparent); }
    .kx-edit-bar .sep { width: 1px; height: 18px; background: color-mix(in srgb, var(--kx-bg) 30%, transparent); margin: 0 3px; }
    .kx-edit-bar .swatch { width: 18px; height: 18px; padding: 0; border-radius: 50%; border: 2px solid transparent; opacity: 1; }
    .kx-edit-bar .swatch[aria-pressed="true"] { border-color: var(--kx-bg); }
    .kx-edit-bar .done { background: var(--kx-accent); color: #fff; opacity: 1; }
    .kx-edit-bar [data-draw-only] { display: none; }
    .kx-edit-bar.drawing [data-draw-only] { display: inline-flex; }
    body.kx-mode-text [contenteditable="true"]:hover { outline: 1px dashed color-mix(in srgb, var(--kx-accent) 55%, transparent); outline-offset: 2px; cursor: text; }
    body.kx-mode-text [contenteditable="true"]:focus { outline: 2px solid var(--kx-accent); outline-offset: 2px; }
    body.kx-mode-text .kx-chart { cursor: pointer; }
    body.kx-mode-move [data-kx-movable] { cursor: grab; }
    body.kx-mode-move [data-kx-movable]:hover { outline: 1px dashed var(--kx-accent); outline-offset: 3px; }
    .kx-drop-before { box-shadow: 0 -3px 0 0 var(--kx-accent) !important; }
    .kx-drop-after { box-shadow: 0 3px 0 0 var(--kx-accent) !important; }
    .kx-dragging { opacity: .35; }
    .kx-block-tools { position: absolute; z-index: 2147482000; display: flex; gap: 3px; }
    .kx-block-tools button { appearance: none; border: 0; height: 24px; padding: 0 8px; border-radius: 6px; background: var(--kx-text); color: var(--kx-bg); font: 600 11.5px var(--kx-font); cursor: pointer; }
    .kx-block-tools button.del { background: var(--kx-bad); color: #fff; }
    svg.kx-ink { position: absolute; left: 0; top: 0; pointer-events: none; z-index: 2147481000; overflow: visible; }
    body.kx-mode-draw svg.kx-ink { pointer-events: auto; cursor: crosshair; touch-action: none; }
    body.kx-mode-erase svg.kx-ink { pointer-events: auto; }
    body.kx-mode-erase svg.kx-ink path { cursor: pointer; }
    body.kx-mode-erase svg.kx-ink path:hover { opacity: .4; }
    .kx-data-editor { position: fixed; z-index: 2147483100; inset: 0; display: grid; place-items: center; background: rgba(0,0,0,.32); }
    .kx-data-editor .kx-data-form { width: min(520px, calc(100vw - 32px)); background: var(--kx-surface); color: var(--kx-text); border-radius: 12px; padding: 16px; display: flex; flex-direction: column; gap: 10px; box-shadow: 0 12px 40px rgba(0,0,0,.3); }
    .kx-data-editor label { font-size: 12px; font-weight: 600; color: var(--kx-text-3); display: flex; flex-direction: column; gap: 4px; }
    .kx-data-editor textarea, .kx-data-editor select { font: 12.5px var(--kx-mono); background: var(--kx-surface-2); color: var(--kx-text); border: 1px solid var(--kx-line); border-radius: 8px; padding: 8px; }
    .kx-data-editor .row { display: flex; justify-content: flex-end; gap: 8px; }
    .kx-data-editor .err { color: var(--kx-bad); font-size: 12px; min-height: 16px; }`;

  const bar = document.createElement('div');
  bar.className = 'kx-edit-bar';
  bar.setAttribute('data-kx-edit', '');
  bar.innerHTML = `
    <button data-mode="text" title="Edit text (double-click a chart to edit its data)">Text</button>
    <button data-mode="move" title="Drag blocks and rows; hover for duplicate / delete">Move</button>
    <button data-mode="draw" title="Draw on the page">Draw</button>
    <span data-draw-only>${INKS.map((k, i) => `<button class="swatch" data-ink="${i}" title="${k.name}${k.hl ? ' highlighter' : ''}" style="background:${k.color}"></button>`).join('')}</span>
    <button data-mode="erase" data-draw-only title="Click a stroke to remove it">Erase</button>
    <span class="sep"></span>
    <button data-cmd="undo" title="Undo">Undo</button>
    <button data-cmd="done" class="done" title="Save as a new version">Done</button>`;

  // ── Ink layer ─────────────────────────────────────────────────────────
  function inkLayer() {
    let svg = document.querySelector('svg.kx-ink');
    if (!svg) {
      svg = document.createElementNS(NS, 'svg');
      svg.setAttribute('class', 'kx-ink');
      svg.setAttribute('aria-hidden', 'true');
      document.body.appendChild(svg);
    }
    const w = Math.max(document.documentElement.scrollWidth, document.body.scrollWidth);
    const h = Math.max(document.documentElement.scrollHeight, document.body.scrollHeight);
    svg.setAttribute('width', w); svg.setAttribute('height', h);
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    return svg;
  }

  function snapshot() {
    undo.push(document.body.innerHTML);
    if (undo.length > 40) undo.shift();
  }
  function markDirty() {
    dirty = true;
    window.parent.postMessage({ type: 'kx-dirty', dirty: true }, '*');
  }

  // ── Modes ─────────────────────────────────────────────────────────────
  function applyMode() {
    document.body.classList.remove('kx-mode-text', 'kx-mode-move', 'kx-mode-draw', 'kx-mode-erase');
    document.body.classList.add('kx-mode-' + mode);
    bar.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
    bar.querySelectorAll('[data-ink]').forEach(b => b.setAttribute('aria-pressed', String(INKS[Number(b.dataset.ink)] === ink)));
    bar.classList.toggle('drawing', mode === 'draw' || mode === 'erase');
    document.querySelectorAll(TEXT_SEL).forEach(el => {
      if (el.closest('[data-kx-edit], .kx-chart, svg')) return;
      if (mode === 'text') el.setAttribute('contenteditable', 'true');
      else el.removeAttribute('contenteditable');
    });
    document.querySelectorAll(MOVE_SEL).forEach(el => {
      if (el.closest('[data-kx-edit]') || el.matches('svg.kx-ink, style, script')) return;
      if (mode === 'move') { el.setAttribute('data-kx-movable', ''); el.setAttribute('draggable', 'true'); }
      else { el.removeAttribute('data-kx-movable'); el.removeAttribute('draggable'); }
    });
    if (mode !== 'move') hideTools();
    inkLayer();
  }

  // ── Text ──────────────────────────────────────────────────────────────
  let typingSnap = false;
  document.addEventListener('beforeinput', (e) => {
    if (mode !== 'text' || !e.target.closest?.('[contenteditable="true"]')) return;
    if (!typingSnap) { snapshot(); typingSnap = true; setTimeout(() => { typingSnap = false; }, 1500); }
  }, true);
  document.addEventListener('input', (e) => { if (e.target.closest?.('[contenteditable="true"]')) markDirty(); }, true);
  // Keep pasted content as plain text so foreign styles never leak in.
  document.addEventListener('paste', (e) => {
    if (mode !== 'text' || !e.target.closest?.('[contenteditable="true"]')) return;
    e.preventDefault();
    const t = (e.clipboardData || window.clipboardData)?.getData('text/plain') || '';
    document.execCommand('insertText', false, t);
  }, true);
  // Text inside a sortable header must not sort while typing; links must not navigate.
  document.addEventListener('click', (e) => {
    if (mode === 'text' && e.target.closest?.('[contenteditable="true"]')) e.stopPropagation();
  }, true);

  // ── Chart data editor ─────────────────────────────────────────────────
  document.addEventListener('dblclick', (e) => {
    if (mode !== 'text') return;
    const chart = e.target.closest?.('[data-kx-chart]');
    if (!chart) return;
    e.preventDefault();
    const wrap = document.createElement('div');
    wrap.className = 'kx-data-editor';
    wrap.setAttribute('data-kx-edit', '');
    wrap.innerHTML = `<div class="kx-data-form">
      <strong>Chart data</strong>
      <label>Type <select name="type">${['bar', 'hbar', 'line', 'area', 'stacked', 'donut'].map(t => `<option ${t === chart.dataset.kxChart ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      <label>Labels (JSON list) <textarea name="labels" rows="2"></textarea></label>
      <label>Series (JSON: [{"name":"…","values":[…]}]) <textarea name="series" rows="5"></textarea></label>
      <div class="err"></div>
      <div class="row"><button type="button" class="kx-btn" data-x="cancel">Cancel</button><button type="button" class="kx-btn primary" data-x="apply">Apply</button></div></div>`;
    wrap.querySelector('[name=labels]').value = chart.dataset.labels || '[]';
    wrap.querySelector('[name=series]').value = chart.dataset.series || '[]';
    document.body.appendChild(wrap);
    const close = () => wrap.remove();
    wrap.querySelector('[data-x=cancel]').addEventListener('click', close);
    wrap.addEventListener('click', (ev) => { if (ev.target === wrap) close(); });
    // No <form>: the sandboxed frame blocks form submission (no allow-forms).
    const f = wrap.querySelector('.kx-data-form');
    const field = (n) => f.querySelector(`[name="${n}"]`);
    f.querySelector('[data-x=apply]').addEventListener('click', () => {
      try {
        const labels = JSON.parse(field('labels').value), series = JSON.parse(field('series').value);
        if (!Array.isArray(labels) || !Array.isArray(series)) throw new Error('Both must be JSON lists.');
        snapshot();
        chart.dataset.kxChart = field('type').value;
        chart.dataset.labels = JSON.stringify(labels);
        chart.dataset.series = JSON.stringify(series);
        window.kx?.chart(chart);
        markDirty();
        close();
      } catch (err) { f.querySelector('.err').textContent = 'Not valid: ' + err.message; }
    });
  }, true);

  // ── Move: drag to reorder, duplicate, delete ──────────────────────────
  let dragEl = null, dropEl = null, dropAfter = false;
  const clearDrop = () => { document.querySelectorAll('.kx-drop-before,.kx-drop-after').forEach(n => n.classList.remove('kx-drop-before', 'kx-drop-after')); };
  document.addEventListener('dragstart', (e) => {
    if (mode !== 'move') return;
    const el = e.target.closest?.('[data-kx-movable]');
    if (!el) return;
    dragEl = el;
    el.classList.add('kx-dragging');
    e.dataTransfer.effectAllowed = 'move';
    try { e.dataTransfer.setData('text/plain', 'kx'); } catch (_) {}
    hideTools();
  });
  document.addEventListener('dragover', (e) => {
    if (!dragEl) return;
    let t = e.target.closest?.('[data-kx-movable]');
    // Rows only reorder among rows; blocks never drop inside a table.
    if (t && (dragEl.matches('tr') !== t.matches('tr'))) t = null;
    if (!t || t === dragEl || dragEl.contains(t)) { clearDrop(); dropEl = null; return; }
    e.preventDefault();
    const r = t.getBoundingClientRect();
    const sideways = getComputedStyle(t.parentElement).display.includes('grid') || getComputedStyle(t.parentElement).flexDirection === 'row';
    dropAfter = sideways ? e.clientX > r.left + r.width / 2 : e.clientY > r.top + r.height / 2;
    if (t !== dropEl) clearDrop();
    dropEl = t;
    t.classList.toggle('kx-drop-after', dropAfter);
    t.classList.toggle('kx-drop-before', !dropAfter);
  });
  document.addEventListener('drop', (e) => {
    if (!dragEl || !dropEl) return;
    e.preventDefault();
    snapshot();
    dropEl.parentNode.insertBefore(dragEl, dropAfter ? dropEl.nextSibling : dropEl);
    markDirty();
    requestAnimationFrame(() => window.kx?.render());
  });
  document.addEventListener('dragend', () => {
    dragEl?.classList.remove('kx-dragging');
    dragEl = null; dropEl = null; clearDrop();
  });

  const tools = document.createElement('div');
  tools.className = 'kx-block-tools';
  tools.setAttribute('data-kx-edit', '');
  tools.innerHTML = '<button data-t="dup" title="Duplicate">Duplicate</button><button data-t="del" class="del" title="Delete">Delete</button>';
  tools.hidden = true;
  let toolsFor = null;
  function hideTools() { tools.hidden = true; toolsFor = null; }
  document.addEventListener('mouseover', (e) => {
    if (mode !== 'move' || dragEl) return;
    if (e.target.closest?.('.kx-block-tools')) return;
    const el = e.target.closest?.('[data-kx-movable]');
    if (!el) return;
    toolsFor = el;
    const r = el.getBoundingClientRect();
    tools.style.left = (r.right + window.scrollX - 150) + 'px';
    tools.style.top = (r.top + window.scrollY - 28 < 0 ? r.top + window.scrollY + 4 : r.top + window.scrollY - 28) + 'px';
    tools.hidden = false;
  });
  tools.addEventListener('click', (e) => {
    const b = e.target.closest('[data-t]');
    if (!b || !toolsFor) return;
    snapshot();
    if (b.dataset.t === 'del') toolsFor.remove();
    else {
      const copy = toolsFor.cloneNode(true);
      copy.querySelectorAll('[id]').forEach(n => n.removeAttribute('id'));
      copy.removeAttribute('id');
      toolsFor.after(copy);
    }
    hideTools();
    markDirty();
    requestAnimationFrame(() => { applyMode(); window.kx?.render(); });
  });

  // ── Draw ──────────────────────────────────────────────────────────────
  let stroke = null, pts = [];
  document.addEventListener('pointerdown', (e) => {
    if (mode === 'erase') {
      const p = e.target.closest?.('svg.kx-ink path');
      if (p) { snapshot(); p.remove(); markDirty(); }
      return;
    }
    if (mode !== 'draw' || !e.target.closest?.('svg.kx-ink')) return;
    e.preventDefault();
    const svg = inkLayer();
    snapshot();
    pts = [[e.pageX, e.pageY]];
    stroke = document.createElementNS(NS, 'path');
    stroke.setAttribute('fill', 'none');
    stroke.setAttribute('stroke', ink.color);
    stroke.setAttribute('stroke-width', ink.hl ? '16' : '3');
    stroke.setAttribute('stroke-linecap', 'round');
    stroke.setAttribute('stroke-linejoin', 'round');
    if (ink.hl) stroke.setAttribute('opacity', '0.35');
    stroke.setAttribute('d', `M ${e.pageX} ${e.pageY}`);
    svg.appendChild(stroke);
    try { e.target.setPointerCapture(e.pointerId); } catch (_) {}
  });
  document.addEventListener('pointermove', (e) => {
    if (!stroke) return;
    pts.push([e.pageX, e.pageY]);
    stroke.setAttribute('d', 'M ' + pts.map(p => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' L '));
  });
  document.addEventListener('pointerup', () => {
    if (!stroke) return;
    if (pts.length < 2) stroke.setAttribute('d', `M ${pts[0][0]} ${pts[0][1]} l 0.1 0`);
    stroke = null; pts = [];
    markDirty();
  });

  // ── Toolbar ───────────────────────────────────────────────────────────
  bar.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.mode) { mode = b.dataset.mode; applyMode(); }
    else if (b.dataset.ink) { ink = INKS[Number(b.dataset.ink)]; mode = 'draw'; applyMode(); }
    else if (b.dataset.cmd === 'undo') doUndo();
    else if (b.dataset.cmd === 'done') done();
  });
  function doUndo() {
    const prev = undo.pop();
    if (prev == null) return;
    document.body.innerHTML = prev;
    // The toolbar and tools were part of that markup; reattach the live ones.
    document.querySelectorAll('[data-kx-edit]:not(style)').forEach(n => n.remove());
    document.body.append(bar, tools);
    markDirty();
    requestAnimationFrame(() => { applyMode(); window.kx?.render(); });
  }
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.target.closest?.('[contenteditable="true"]')) { e.preventDefault(); doUndo(); }
    if (e.key === 'Escape') document.querySelector('.kx-data-editor')?.remove();
  });

  // ── Save ──────────────────────────────────────────────────────────────
  function cleanHtml() {
    const root = document.body.cloneNode(true);
    root.querySelectorAll('[data-kx-edit], script[src$="kit.js"], script[src$="edit.js"], .kx-tip, .kx-legend, .kx-chart-error').forEach(n => n.remove());
    root.querySelectorAll('.kx-chart > svg, .kx-spark > svg').forEach(n => n.remove());
    root.querySelectorAll('[contenteditable],[data-kx-movable],[draggable]').forEach(n => { n.removeAttribute('contenteditable'); n.removeAttribute('data-kx-movable'); n.removeAttribute('draggable'); });
    root.querySelectorAll('.kx-dragging,.kx-drop-before,.kx-drop-after').forEach(n => n.classList.remove('kx-dragging', 'kx-drop-before', 'kx-drop-after'));
    root.querySelectorAll('[data-kx-panel]').forEach(n => n.removeAttribute('hidden'));
    root.querySelectorAll('.kx-empty-row').forEach(n => n.remove());
    root.querySelectorAll('tr[hidden]').forEach(n => n.removeAttribute('hidden'));
    const ink = root.querySelector('svg.kx-ink');
    if (ink && !ink.querySelector('path')) ink.remove();
    root.classList.remove('kx-mode-text', 'kx-mode-move', 'kx-mode-draw', 'kx-mode-erase');
    return root.innerHTML.trim();
  }
  function done() {
    exit();
    window.parent.postMessage({ type: 'kx-save', html: cleanHtml(), changed: dirty }, '*');
    dirty = false;
  }
  function exit() {
    mode = 'off';
    document.querySelectorAll('[contenteditable]').forEach(n => n.removeAttribute('contenteditable'));
    document.querySelectorAll('[data-kx-movable]').forEach(n => { n.removeAttribute('data-kx-movable'); n.removeAttribute('draggable'); });
    document.body.classList.remove('kx-mode-text', 'kx-mode-move', 'kx-mode-draw', 'kx-mode-erase');
    bar.remove(); tools.remove(); style.remove();
    document.querySelector('.kx-data-editor')?.remove();
  }
  function enter() {
    if (!style.isConnected) document.head.appendChild(style);
    if (!bar.isConnected) document.body.appendChild(bar);
    if (!tools.isConnected) document.body.appendChild(tools);
    mode = 'text';
    applyMode();
  }

  window.addEventListener('message', (e) => {
    if (e.source !== window.parent || !e.data) return;
    if (e.data.type === 'kx-edit-cmd' && e.data.cmd === 'done') { if (bar.isConnected) done(); }
    else if (e.data.type === 'kx-edit-cmd' && e.data.cmd === 'cancel') { exit(); window.parent.postMessage({ type: 'kx-edit-cancelled' }, '*'); }
  });

  window.__kxEdit = { enter, exit, done };
  enter();
})();
