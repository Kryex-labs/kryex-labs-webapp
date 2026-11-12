/* Browser pane — the in-page tools (prototype/js/browser.js injects PAGE_TOOLS_SCRIPT into a tab, then drives it).

   Runs INSIDE the page the tab shows. Four tools, one at a time:
     select   hover highlights an element; click picks it and opens a comment box pinned to it. The comment goes to
              the chat with the element's selector, text and a screenshot, so Kryex can change exactly that.
     edit     click an element to edit it visually: its text live (in the panel and straight on the page) and a
              panel of styles in groups (typography, colour, box, layout) with Kryex's own dropdowns. Every change
              is remembered as {selector, text?, styles} so Kryex can turn the visual edits into real code.
     draw     line / arrow / rectangle / ellipse / step-number / text annotations on a canvas over the page, in a
              chosen colour and width; undo; the drawing is part of the screenshot that goes to the chat.
     off      everything removed, the page untouched.
   The page is never navigated or changed by these except the edits the person makes themselves.

   Everything the page wants to tell the pane is queued in window.__kxq (the pane polls __kxPoll()); the pane's own
   commands arrive as calls to window.__kxTools.<fn>(). Idempotent: injecting twice is a no-op. */
(() => {
  'use strict';
  window.__kryexPageToolsScript = String.raw`(() => {
  if (window.__kxTools) return 'ready';
  const q = window.__kxq = [];
  const emit = (type, data) => q.push({ type, ...data, at: Date.now() });
  window.__kxPoll = () => { const out = q.splice(0); return JSON.stringify(out); };
  const S = {};                       // state: mode, hover, picked, edits[], drawings
  const edits = [];                   // {selector, text?, styles:{prop:value}}
  const NS = 'kx-tools';
  const style = document.createElement('style');
  style.id = NS + '-style';
  style.textContent = [
    '.kx-hl{position:fixed;pointer-events:none;z-index:2147483600;border:2px solid #2E90FF;border-radius:4px;background:rgba(46,144,255,.08);box-shadow:0 0 0 1px rgba(255,255,255,.6);transition:all .06s ease;display:none}',
    '.kx-tag{position:fixed;pointer-events:none;z-index:2147483601;background:#2E90FF;color:#fff;font:600 11px/1.6 system-ui,sans-serif;padding:0 6px;border-radius:4px;white-space:nowrap;display:none;max-width:60vw;overflow:hidden;text-overflow:ellipsis}',
    '.kx-pick{outline:2px solid #2E90FF!important;outline-offset:1px!important}',
    '.kx-box{position:fixed;z-index:2147483602;width:340px;max-width:calc(100vw - 24px);background:#15171c;color:#e8eaf0;border-radius:12px;box-shadow:0 0 0 1px rgba(255,255,255,.1),0 16px 48px rgba(0,0,0,.5);font:13px/1.45 system-ui,sans-serif;padding:10px;display:flex;flex-direction:column;gap:8px}',
    '.kx-box.light{background:#fff;color:#1b1e24;box-shadow:0 0 0 1px rgba(0,0,0,.1),0 16px 48px rgba(0,0,0,.25)}',
    '.kx-box textarea{width:100%;min-height:62px;resize:vertical;border:0;border-radius:8px;padding:8px 10px;font:inherit;background:rgba(127,127,127,.12);color:inherit;outline:none;box-sizing:border-box}',
    '.kx-box textarea:focus{box-shadow:0 0 0 2px #2E90FF}',
    '.kx-box.kx-editor{width:330px;padding:0;gap:0;overflow:hidden}',
    '.kx-ed-head{display:flex;align-items:center;gap:8px;padding:10px 12px 9px;border-bottom:1px solid rgba(127,127,127,.18)}',
    '.kx-ed-head .kx-sel{flex:1;min-width:0}',
    '.kx-ed-dot{width:8px;height:8px;border-radius:50%;background:#2E90FF;box-shadow:0 0 0 3px rgba(46,144,255,.25);flex:none}',
    '.kx-x{width:26px;height:26px;border:0;border-radius:6px;background:transparent;color:inherit;opacity:.7;cursor:pointer;display:grid;place-items:center;flex:none}.kx-x:hover{background:rgba(127,127,127,.16);opacity:1}',
    '.kx-ed-body{max-height:50vh;overflow:auto;padding:2px 12px 10px;display:flex;flex-direction:column;gap:4px;overscroll-behavior:contain}',
    '.kx-grp{font:600 11px/1 system-ui,sans-serif;letter-spacing:.05em;text-transform:uppercase;opacity:.5;padding:12px 0 5px}',
    '.kx-hint{font:11px/1.4 system-ui,sans-serif;opacity:.55;margin-top:-2px}',
    '.kx-row{display:flex;align-items:center;gap:8px;min-height:30px}',
    '.kx-row label{flex:1;opacity:.8;font-size:12px}',
    '.kx-ctl{display:inline-flex;align-items:center;gap:6px;flex:none}',
    '.kx-row input{height:28px;border:0;border-radius:6px;padding:0 8px;font:12px system-ui,sans-serif;background:rgba(127,127,127,.16);color:inherit;outline:none;width:132px;box-sizing:border-box}',
    '.kx-row input[type=number]{width:76px;-moz-appearance:textfield;font-variant-numeric:tabular-nums}',
    '.kx-row input::-webkit-inner-spin-button,.kx-row input::-webkit-outer-spin-button{-webkit-appearance:none;margin:0}',
    '.kx-row input:focus{box-shadow:0 0 0 2px #2E90FF}',
    '.kx-unit{font:11px system-ui,sans-serif;opacity:.5;width:14px}',
    '.kx-swatch{width:28px;height:28px;border-radius:6px;position:relative;overflow:hidden;box-shadow:inset 0 0 0 1px rgba(127,127,127,.4);flex:none;cursor:pointer}',
    '.kx-swatch i{position:absolute;inset:0;background:var(--c)}',
    '.kx-swatch input{position:absolute;inset:-10px;width:auto;height:auto;padding:0;border:0;opacity:0;cursor:pointer}',
    '.kx-row input.kx-hex{width:98px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;text-transform:lowercase}',
    '.kx-dd{height:28px;min-width:132px;display:inline-flex;align-items:center;justify-content:space-between;gap:6px;padding:0 6px 0 9px;border:0;border-radius:6px;background:rgba(127,127,127,.16);color:inherit;font:12px system-ui,sans-serif;cursor:pointer;text-align:left}',
    '.kx-dd:hover{background:rgba(127,127,127,.24)}.kx-dd:focus-visible{box-shadow:0 0 0 2px #2E90FF;outline:none}.kx-dd svg{opacity:.6;flex:none}',
    '.kx-dd-menu{position:fixed;z-index:2147483606;background:#1b1e24;color:#e8eaf0;border-radius:8px;box-shadow:0 0 0 1px rgba(255,255,255,.12),0 12px 32px rgba(0,0,0,.5);padding:4px;max-height:240px;overflow:auto;font:12px system-ui,sans-serif;display:flex;flex-direction:column;gap:1px}',
    '.kx-dd-menu.light{background:#fff;color:#1b1e24;box-shadow:0 0 0 1px rgba(0,0,0,.1),0 12px 32px rgba(0,0,0,.2)}',
    '.kx-dd-item{display:block;width:100%;text-align:left;border:0;background:none;color:inherit;font:inherit;padding:6px 10px;border-radius:5px;cursor:pointer;white-space:nowrap}',
    '.kx-dd-item:hover{background:rgba(46,144,255,.18)}.kx-dd-item.on{color:#2E90FF;font-weight:600}',
    '.kx-text{width:100%;min-height:34px;resize:vertical;border:0;border-radius:8px;padding:7px 10px;font:13px/1.4 system-ui,sans-serif;background:rgba(127,127,127,.14);color:inherit;outline:none;box-sizing:border-box}',
    '.kx-text:focus{box-shadow:0 0 0 2px #2E90FF}',
    '.kx-ed-foot{display:flex;gap:6px;align-items:center;padding:8px 12px 10px;border-top:1px solid rgba(127,127,127,.18)}',
    '.kx-live{outline:2px dashed #2E90FF!important;outline-offset:2px!important;cursor:text}',
    '.kx-sel{font:11px ui-monospace,monospace;opacity:.6;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.kx-btns{display:flex;gap:6px;justify-content:flex-end}',
    '.kx-btn{height:28px;padding:0 12px;border:0;border-radius:6px;font:600 12px system-ui,sans-serif;cursor:pointer;background:rgba(127,127,127,.16);color:inherit}',
    '.kx-btn.p{background:#2E90FF;color:#fff}.kx-btn.d{color:#f0707a}',
    '.kx-canvas{position:fixed;inset:0;z-index:2147483590;cursor:crosshair;touch-action:none}',
    '.kx-note{position:absolute;z-index:2147483591;font:600 13px system-ui,sans-serif;padding:2px 6px;border-radius:4px;background:rgba(0,0,0,.65);color:#fff;white-space:pre;pointer-events:none}',
  ].join('\n');
  document.documentElement.appendChild(style);
  const hl = Object.assign(document.createElement('div'), { className: 'kx-hl' });
  const tag = Object.assign(document.createElement('div'), { className: 'kx-tag' });
  document.documentElement.append(hl, tag);
  let box = null, canvas = null, ctx = null, notes = null;
  const isOurs = (el) => !!(el && el.closest && (el.closest('.kx-box,.kx-hl,.kx-tag,.kx-canvas,.kx-note,.kx-dd-menu,.kx-textentry,#' + NS + '-style')));
  const light = () => { const c = getComputedStyle(document.body).backgroundColor; const m = /\d+/g; const n = (c.match(m) || []).map(Number); return n.length >= 3 && (n[0] * .299 + n[1] * .587 + n[2] * .114) > 150; };

  // ── a stable, readable selector for an element (ids, classes, nth-of-type) ──
  function selectorFor(el) {
    if (!el || el === document.body) return 'body';
    if (el.id && /^[A-Za-z][\w-]*$/.test(el.id) && document.querySelectorAll('#' + CSS.escape(el.id)).length === 1) return '#' + el.id;
    const parts = [];
    for (let e = el; e && e !== document.body && parts.length < 5; e = e.parentElement) {
      let part = e.tagName.toLowerCase();
      if (e.id && /^[A-Za-z][\w-]*$/.test(e.id)) { parts.unshift('#' + e.id); break; }
      const cls = [...e.classList].filter((c) => !c.startsWith('kx-') && /^[A-Za-z_][\w-]*$/.test(c) && !/^(active|hover|focus|open|selected|is-|has-)/.test(c)).slice(0, 2);
      if (cls.length) part += '.' + cls.join('.');
      const sibs = e.parentElement ? [...e.parentElement.children].filter((s) => s.tagName === e.tagName) : [];
      if (sibs.length > 1 && !cls.length) part += ':nth-of-type(' + (sibs.indexOf(e) + 1) + ')';
      parts.unshift(part);
      if (e.parentElement && document.querySelectorAll(parts.join(' > ')).length === 1) break;
    }
    return parts.join(' > ');
  }
  function describe(el) {
    const t = (el.innerText || el.value || el.getAttribute('aria-label') || el.alt || '').trim().replace(/\s+/g, ' ');
    return el.tagName.toLowerCase() + (t ? ' "' + t.slice(0, 60) + (t.length > 60 ? '…' : '') + '"' : '');
  }
  function rectOf(el) { const r = el.getBoundingClientRect(); return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) }; }
  function place(el) {
    const r = el.getBoundingClientRect();
    hl.style.cssText = 'display:block;left:' + r.left + 'px;top:' + r.top + 'px;width:' + r.width + 'px;height:' + r.height + 'px';
    tag.textContent = describe(el);
    tag.style.display = 'block';
    const top = r.top > 24 ? r.top - 22 : r.bottom + 4;
    tag.style.left = Math.max(4, Math.min(r.left, innerWidth - tag.offsetWidth - 8)) + 'px';
    tag.style.top = Math.max(4, top) + 'px';
  }
  function hideHl() { hl.style.display = 'none'; tag.style.display = 'none'; }
  function closeBox() { closeDd(); stopLive(); if (box) { box.remove(); box = null; } if (S.picked) { S.picked.classList.remove('kx-pick'); S.picked = null; } }
  function pinBox(el, r) {
    document.documentElement.appendChild(el);
    const w = el.offsetWidth, h = el.offsetHeight;
    let left = r.x, top = r.y + r.h + 8;
    if (top + h > innerHeight - 8) top = Math.max(8, r.y - h - 8);
    if (left + w > innerWidth - 8) left = Math.max(8, innerWidth - w - 8);
    el.style.left = left + 'px'; el.style.top = Math.max(8, top) + 'px';
  }
  const snapshot = (el) => ({ selector: selectorFor(el), tag: el.tagName.toLowerCase(), text: (el.innerText || el.value || '').trim().slice(0, 400),
    html: el.outerHTML.slice(0, 1500), rect: rectOf(el), page: location.href, title: document.title });

  // ── hover / click handling ──
  function onMove(e) {
    if (S.mode !== 'select' && S.mode !== 'edit') return;
    if (box) return;
    const el = document.elementFromPoint(e.clientX, e.clientY);
    if (!el || isOurs(el) || el === document.documentElement || el === document.body) { hideHl(); S.hover = null; return; }
    S.hover = el; place(el);
  }
  function onDown(e) {
    if (S.mode !== 'select' && S.mode !== 'edit') return;
    if (S.dd && !S.dd.contains(e.target)) closeDd();
    if (isOurs(e.target)) return;
    if (box) {
      if (box.contains(e.target) || (S.live && S.live.contains(e.target))) return;   // the panel, or typing on the page itself
      e.preventDefault(); e.stopPropagation(); closeBox(); return;
    }
    const el = S.hover || document.elementFromPoint(e.clientX, e.clientY);
    if (!el || isOurs(el)) return;
    e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
    hideHl();
    if (S.mode === 'select') openComment(el); else openEditor(el);
  }
  function onKey(e) {
    if (e.key === 'Escape' && S.mode && S.mode !== 'off') {
      if (S.dd) { e.preventDefault(); e.stopPropagation(); closeDd(); return; }
      if (box) { e.preventDefault(); e.stopPropagation(); closeBox(); }
    }
  }
  document.addEventListener('mousemove', onMove, true);
  document.addEventListener('mousedown', onDown, true);
  document.addEventListener('click', (e) => { if ((S.mode === 'select' || S.mode === 'edit') && !isOurs(e.target) && !(S.live && S.live.contains(e.target))) { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); } }, true);
  document.addEventListener('keydown', onKey, true);
  addEventListener('scroll', () => { closeDd(); if (S.hover && !box) place(S.hover); if (box && S.picked && !box.classList.contains('kx-editor')) { const r = rectOf(S.picked); box.style.top = (r.y + r.h + 8) + 'px'; } }, true);

  // ── select: comment on an element ──
  function openComment(el) {
    S.picked = el; el.classList.add('kx-pick');
    const r = rectOf(el);
    box = document.createElement('div'); box.className = 'kx-box' + (light() ? ' light' : '');
    box.innerHTML = '<div class="kx-sel"></div><textarea placeholder="Describe the change for Kryex… e.g. make this button blue and bigger"></textarea>' +
      '<div class="kx-btns"><button class="kx-btn" data-a="cancel">Cancel</button><button class="kx-btn p" data-a="send">Add to chat</button></div>';
    box.querySelector('.kx-sel').textContent = describe(el) + '  ·  ' + selectorFor(el);
    pinBox(box, r);
    const ta = box.querySelector('textarea'); ta.focus();
    const send = () => { const text = ta.value.trim(); emit('comment', { ...snapshot(el), comment: text }); closeBox(); };
    box.addEventListener('mousedown', (e) => e.stopPropagation(), true);
    box.querySelector('[data-a=cancel]').onclick = closeBox;
    box.querySelector('[data-a=send]').onclick = send;
    ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); send(); } e.stopPropagation(); }, true);
  }

  // ── edit: visual editing ──
  // The panel: the element's text (live, both in the panel and on the page itself) and its styles in groups.
  // kinds: color (swatch + hex), px (number + unit), num, text, choice (Kryex's own dropdown — a native <select>
  // paints its list with the OS theme, which is unreadable over a dark page).
  const GROUPS = [
    ['Typography', [['font-size', 'Size', 'px'], ['font-weight', 'Weight', 'choice', ['300', '400', '500', '600', '700', '800']], ['line-height', 'Line height', 'text'], ['letter-spacing', 'Spacing', 'px'], ['text-align', 'Align', 'choice', ['left', 'center', 'right', 'justify']], ['font-family', 'Font', 'text']]],
    ['Colour', [['color', 'Text', 'color'], ['background-color', 'Background', 'color'], ['opacity', 'Opacity', 'num']]],
    ['Box', [['width', 'Width', 'text'], ['height', 'Height', 'text'], ['padding', 'Padding', 'text'], ['margin', 'Margin', 'text'], ['border-radius', 'Radius', 'px'], ['border', 'Border', 'text']]],
    ['Layout', [['display', 'Display', 'choice', ['block', 'inline-block', 'flex', 'grid', 'inline', 'none']], ['justify-content', 'Justify', 'choice', ['flex-start', 'center', 'flex-end', 'space-between', 'space-around']], ['align-items', 'Align items', 'choice', ['stretch', 'flex-start', 'center', 'flex-end']], ['gap', 'Gap', 'px']]],
  ];
  const toHex = (c) => { const m = (c || '').match(/\d+(\.\d+)?/g); if (!m || m.length < 3) return '#000000'; if (m.length >= 4 && parseFloat(m[3]) === 0) return '#000000'; return '#' + m.slice(0, 3).map((n) => (+n | 0).toString(16).padStart(2, '0')).join(''); };
  function recordEdit(el, patch) {
    const sel = selectorFor(el);
    let e = edits.find((x) => x.selector === sel);
    if (!e) { e = { selector: sel, describe: describe(el), styles: {} }; edits.push(e); }
    if (patch.text !== undefined) e.text = patch.text;
    if (patch.styles) Object.assign(e.styles, patch.styles);
    emit('edit', { selector: sel, ...patch, count: edits.length });
  }
  function forgetEdits(el) { const sel = selectorFor(el); const i = edits.findIndex((x) => x.selector === sel); if (i >= 0) edits.splice(i, 1); emit('edit', { selector: sel, reset: true, count: edits.length }); }
  // Text: a pure-text element is edited whole; an element with children keeps them and only its own text nodes change.
  const textNodesOf = (el) => [...el.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim());
  function textEditable(el) { if (/^(INPUT|TEXTAREA|SELECT|IMG|SVG|VIDEO|CANVAS|IFRAME|HR|BR)$/i.test(el.tagName)) return false; return el.children.length === 0 ? (el.innerText || '').length < 4000 : textNodesOf(el).length > 0; }
  function readText(el) { return el.children.length === 0 ? (el.innerText || '') : textNodesOf(el).map((n) => n.textContent).join(' ').replace(/\s+/g, ' ').trim(); }
  function writeText(el, t) {
    if (el.children.length === 0) { if (el.innerText !== t) el.innerText = t; return; }
    const nodes = textNodesOf(el);
    if (!nodes.length) { el.prepend(document.createTextNode(t)); return; }
    nodes[0].textContent = t; nodes.slice(1).forEach((n) => { n.textContent = ''; });
  }
  // Live text on the page itself: the picked element is editable in place while the panel is open.
  function startLive(el, onInput) {
    S.live = el; el.__kxCE = el.getAttribute('contenteditable');
    el.setAttribute('contenteditable', 'plaintext-only'); el.classList.add('kx-live');
    el.__kxKey = (e) => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); closeBox(); } if (e.key === 'Enter' && !e.shiftKey && !/^(TEXTAREA|P|DIV|LI|TD|PRE)$/.test(el.tagName)) e.preventDefault(); };
    el.__kxInput = () => onInput(el.innerText);
    el.addEventListener('keydown', el.__kxKey, true); el.addEventListener('input', el.__kxInput);
  }
  function stopLive() {
    const el = S.live; if (!el) return; S.live = null;
    el.removeEventListener('keydown', el.__kxKey, true); el.removeEventListener('input', el.__kxInput);
    el.classList.remove('kx-live');
    if (el.__kxCE == null) el.removeAttribute('contenteditable'); else el.setAttribute('contenteditable', el.__kxCE);
  }
  // Kryex's own dropdown (a fixed-position list in the panel's theme).
  function closeDd() { if (S.dd) { S.dd.remove(); S.dd = null; } }
  function choice(p, opts, cur) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'kx-dd'; b.dataset.p = p; b.dataset.v = cur;
    b.innerHTML = '<span class="kx-dd-v"></span><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
    b.querySelector('.kx-dd-v').textContent = cur || '—';
    b.addEventListener('click', (e) => {
      e.preventDefault(); e.stopPropagation();
      if (S.dd && S.dd.__for === b) { closeDd(); return; }
      closeDd();
      const m = document.createElement('div'); m.className = 'kx-dd-menu' + (light() ? ' light' : ''); m.__for = b; m.setAttribute('role', 'listbox');
      opts.forEach((o) => {
        const it = document.createElement('button'); it.type = 'button'; it.className = 'kx-dd-item' + (o === b.dataset.v ? ' on' : ''); it.textContent = o; it.setAttribute('role', 'option');
        it.addEventListener('click', (ev) => { ev.preventDefault(); ev.stopPropagation(); b.dataset.v = o; b.querySelector('.kx-dd-v').textContent = o; closeDd(); b.dispatchEvent(new CustomEvent('kx-change', { bubbles: true, detail: { p, value: o } })); b.focus(); });
        m.appendChild(it);
      });
      const r = b.getBoundingClientRect();
      m.style.left = r.left + 'px'; m.style.top = (r.bottom + 4) + 'px'; m.style.minWidth = r.width + 'px';
      document.documentElement.appendChild(m); S.dd = m;
      if (r.bottom + 4 + m.offsetHeight > innerHeight - 8) m.style.top = Math.max(8, r.top - m.offsetHeight - 4) + 'px';
      if (r.left + m.offsetWidth > innerWidth - 8) m.style.left = Math.max(8, innerWidth - m.offsetWidth - 8) + 'px';
    });
    return b;
  }
  function control(p, kind, opts, cs) {
    const v = cs.getPropertyValue(p);
    const wrap = document.createElement('span'); wrap.className = 'kx-ctl';
    if (kind === 'choice') { wrap.appendChild(choice(p, opts, v.trim())); return wrap; }
    if (kind === 'color') {
      const hex = toHex(v);
      wrap.innerHTML = '<span class="kx-swatch" style="--c:' + hex + '"><i></i><input type="color" data-p="' + p + '" value="' + hex + '"></span><input type="text" class="kx-hex" data-p="' + p + '" value="' + hex + '" spellcheck="false" maxlength="24">';
      return wrap;
    }
    if (kind === 'px') { wrap.innerHTML = '<input type="number" step="1" data-p="' + p + '" data-unit="px" value="' + (parseFloat(v) || 0) + '"><span class="kx-unit">px</span>'; return wrap; }
    if (kind === 'num') { wrap.innerHTML = '<input type="number" step="0.05" min="0" max="1" data-p="' + p + '" value="' + (parseFloat(v) || 1) + '">'; return wrap; }
    wrap.innerHTML = '<input type="text" data-p="' + p + '" value="' + v.replace(/"/g, '&quot;').slice(0, 80) + '" spellcheck="false">';
    return wrap;
  }
  function openEditor(el) {
    S.picked = el; el.classList.add('kx-pick');
    if (el.__kxOrig === undefined) el.__kxOrig = { style: el.getAttribute('style'), text: textEditable(el) ? readText(el) : null };
    const r = rectOf(el), cs = getComputedStyle(el);
    box = document.createElement('div'); box.className = 'kx-box kx-editor' + (light() ? ' light' : '');
    const head = document.createElement('div'); head.className = 'kx-ed-head';
    head.innerHTML = '<span class="kx-ed-dot"></span><div class="kx-sel"></div><button type="button" class="kx-x" data-a="done" title="Done (Esc)" aria-label="Done"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button>';
    head.querySelector('.kx-sel').textContent = describe(el) + '  ·  ' + selectorFor(el);
    const body = document.createElement('div'); body.className = 'kx-ed-body';
    let ta = null;
    if (textEditable(el)) {
      const g = document.createElement('div'); g.className = 'kx-grp'; g.textContent = 'Text'; body.appendChild(g);
      ta = document.createElement('textarea'); ta.className = 'kx-text'; ta.value = readText(el); ta.placeholder = 'Text'; ta.spellcheck = false; ta.rows = Math.min(5, Math.max(1, Math.ceil(ta.value.length / 38)));
      body.appendChild(ta);
      const hint = document.createElement('div'); hint.className = 'kx-hint'; hint.textContent = el.children.length === 0 ? 'Type here or straight on the page — it changes live.' : 'Changes this element’s own text; what’s inside it stays.'; body.appendChild(hint);
      ta.addEventListener('input', () => { writeText(el, ta.value); recordEdit(el, { text: ta.value.trim() }); });
      ta.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); closeBox(); } });
      if (el.children.length === 0) startLive(el, (t) => { if (ta.value !== t) ta.value = t; recordEdit(el, { text: t.trim() }); });
    }
    for (const [name, props] of GROUPS) {
      const g = document.createElement('div'); g.className = 'kx-grp'; g.textContent = name; body.appendChild(g);
      for (const [p, label, kind, opts] of props) {
        const row = document.createElement('div'); row.className = 'kx-row';
        const lab = document.createElement('label'); lab.textContent = label; row.append(lab, control(p, kind, opts, cs));
        body.appendChild(row);
      }
    }
    const foot = document.createElement('div'); foot.className = 'kx-ed-foot';
    foot.innerHTML = '<button class="kx-btn d" data-a="hide">Hide</button><button class="kx-btn" data-a="reset">Reset</button><span style="flex:1"></span><button class="kx-btn p" data-a="done">Done</button>';
    box.append(head, body, foot);
    pinBox(box, r);
    const apply = (p, val) => { el.style.setProperty(p, val, 'important'); recordEdit(el, { styles: { [p]: val } }); };
    box.addEventListener('mousedown', (e) => { if (!e.target.closest('.kx-dd')) closeDd(); e.stopPropagation(); }, true);
    box.addEventListener('input', (e) => {
      const i = e.target; const p = i.dataset.p; if (!p) return;
      let val = i.dataset.unit ? i.value + i.dataset.unit : i.value;
      if (i.type === 'color' || i.classList.contains('kx-hex')) {
        if (i.classList.contains('kx-hex') && !/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(val.trim()) && !/^(rgb|hsl)a?\(/i.test(val.trim()) && !/^[a-z]+$/i.test(val.trim())) return;
        const ctl = i.closest('.kx-ctl'); const sw = ctl.querySelector('.kx-swatch'); const hx = ctl.querySelector('.kx-hex'); const pick = ctl.querySelector('input[type=color]');
        if (i.type === 'color') { hx.value = val; } else if (/^#[0-9a-f]{6}$/i.test(val.trim())) pick.value = val.trim();
        sw.style.setProperty('--c', val);
      }
      apply(p, val);
    });
    box.addEventListener('kx-change', (e) => apply(e.detail.p, e.detail.value));
    box.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); if (S.dd) closeDd(); else closeBox(); } });
    box.querySelectorAll('[data-a=done]').forEach((b) => { b.onclick = closeBox; });
    box.querySelector('[data-a=hide]').onclick = () => { el.style.setProperty('display', 'none', 'important'); recordEdit(el, { styles: { display: 'none' } }); closeBox(); };
    box.querySelector('[data-a=reset]').onclick = () => {
      const o = el.__kxOrig || {}; if (o.style == null) el.removeAttribute('style'); else el.setAttribute('style', o.style);
      if (o.text != null) writeText(el, o.text);
      forgetEdits(el); closeBox(); openEditor(el);
    };
    if (ta && el.children.length !== 0) ta.focus();
  }

  // ── draw ──
  const D = { tool: 'arrow', color: '#ff3b30', width: 3, shapes: [], cur: null, step: 1 };
  function ensureCanvas() {
    if (canvas) return;
    canvas = document.createElement('canvas'); canvas.className = 'kx-canvas';
    notes = document.createElement('div'); notes.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483591';
    document.documentElement.append(canvas, notes);
    const fit = () => { canvas.width = innerWidth * devicePixelRatio; canvas.height = innerHeight * devicePixelRatio; canvas.style.width = innerWidth + 'px'; canvas.style.height = innerHeight + 'px'; ctx = canvas.getContext('2d'); ctx.scale(devicePixelRatio, devicePixelRatio); redraw(); };
    fit(); addEventListener('resize', fit);
    canvas.addEventListener('pointerdown', (e) => {
      if (D.tool === 'text') { openTextEntry(e.clientX, e.clientY); return; }
      if (D.tool === 'eraser') { const i = hitShape(e.clientX, e.clientY); if (i >= 0) { D.shapes.splice(i, 1); redraw(); emit('drawing', { count: D.shapes.length }); } return; }
      if (D.tool === 'step') { D.shapes.push({ tool: 'step', x: e.clientX, y: e.clientY, n: D.step++, color: D.color }); redraw(); emit('drawing', { count: D.shapes.length }); return; }
      D.cur = { tool: D.tool, x1: e.clientX, y1: e.clientY, x2: e.clientX, y2: e.clientY, color: D.color, width: D.width, pts: [[e.clientX, e.clientY]] };
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => { if (!D.cur) return; D.cur.x2 = e.clientX; D.cur.y2 = e.clientY; if (D.cur.tool === 'pen') D.cur.pts.push([e.clientX, e.clientY]); redraw(); });
    canvas.addEventListener('pointerup', () => { if (!D.cur) return; if (Math.hypot(D.cur.x2 - D.cur.x1, D.cur.y2 - D.cur.y1) > 3) D.shapes.push(D.cur); D.cur = null; redraw(); emit('drawing', { count: D.shapes.length }); });
  }
  function drawShape(s) {
    ctx.strokeStyle = s.color; ctx.fillStyle = s.color; ctx.lineWidth = s.width || 3; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const { x1, y1, x2, y2 } = s;
    if (s.tool === 'pen') { ctx.beginPath(); s.pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke(); return; }
    if (s.tool === 'line' || s.tool === 'arrow') {
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      if (s.tool === 'arrow') { const a = Math.atan2(y2 - y1, x2 - x1), L = 10 + (s.width || 3) * 2; ctx.beginPath(); ctx.moveTo(x2, y2); ctx.lineTo(x2 - L * Math.cos(a - .5), y2 - L * Math.sin(a - .5)); ctx.lineTo(x2 - L * Math.cos(a + .5), y2 - L * Math.sin(a + .5)); ctx.closePath(); ctx.fill(); }
      return;
    }
    if (s.tool === 'rect') { ctx.strokeRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1)); return; }
    if (s.tool === 'ellipse') { ctx.beginPath(); ctx.ellipse((x1 + x2) / 2, (y1 + y2) / 2, Math.abs(x2 - x1) / 2, Math.abs(y2 - y1) / 2, 0, 0, Math.PI * 2); ctx.stroke(); return; }
    if (s.tool === 'step') { ctx.beginPath(); ctx.arc(s.x, s.y, 13, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#fff'; ctx.font = '700 13px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(s.n), s.x, s.y + 0.5); return; }
    if (s.tool === 'text') { ctx.font = '600 15px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'top'; const w = ctx.measureText(s.text).width; ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(s.x - 4, s.y - 3, w + 8, 22); ctx.fillStyle = s.color; ctx.fillText(s.text, s.x, s.y); }
  }
  function redraw() { if (!ctx) return; ctx.clearRect(0, 0, innerWidth, innerHeight); D.shapes.forEach(drawShape); if (D.cur) drawShape(D.cur); }
  // An editable label on the canvas (window.prompt is blocked inside a sandboxed webview, so the old text tool did nothing).
  function openTextEntry(x, y) {
    const old = document.querySelector('.kx-textentry'); if (old) old.remove();
    const inp = document.createElement('input');
    inp.className = 'kx-textentry'; inp.type = 'text'; inp.placeholder = 'Type a label, Enter to place';
    inp.style.cssText = 'position:fixed;z-index:2147483605;left:' + x + 'px;top:' + (y - 14) + 'px;min-width:160px;padding:4px 8px;border:2px solid ' + D.color + ';border-radius:6px;background:rgba(0,0,0,.75);color:#fff;font:600 15px system-ui,sans-serif;outline:none';
    document.documentElement.appendChild(inp); inp.focus();
    const done = (keep) => { const t = inp.value.trim(); inp.remove(); if (keep && t) { D.shapes.push({ tool: 'text', x, y, text: t, color: D.color }); redraw(); emit('drawing', { count: D.shapes.length }); } };
    inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') done(true); if (e.key === 'Escape') done(false); });
    inp.addEventListener('blur', () => done(true));
    inp.addEventListener('pointerdown', (e) => e.stopPropagation());
  }
  // Which drawing is under a point (topmost first), for the eraser.
  function hitShape(px, py) {
    const near = (x1, y1, x2, y2) => { const L = Math.hypot(x2 - x1, y2 - y1) || 1; const t = Math.max(0, Math.min(1, ((px - x1) * (x2 - x1) + (py - y1) * (y2 - y1)) / (L * L))); return Math.hypot(px - (x1 + t * (x2 - x1)), py - (y1 + t * (y2 - y1))) < 10; };
    for (let i = D.shapes.length - 1; i >= 0; i--) {
      const s = D.shapes[i];
      if (s.tool === 'pen') { if (s.pts.some(([x, y], k) => k && near(s.pts[k - 1][0], s.pts[k - 1][1], x, y))) return i; continue; }
      if (s.tool === 'line' || s.tool === 'arrow') { if (near(s.x1, s.y1, s.x2, s.y2)) return i; continue; }
      if (s.tool === 'rect') { const l = Math.min(s.x1, s.x2), r = Math.max(s.x1, s.x2), t = Math.min(s.y1, s.y2), b = Math.max(s.y1, s.y2); if (near(l, t, r, t) || near(r, t, r, b) || near(r, b, l, b) || near(l, b, l, t) || (px > l && px < r && py > t && py < b)) return i; continue; }
      if (s.tool === 'ellipse') { const cx = (s.x1 + s.x2) / 2, cy = (s.y1 + s.y2) / 2, rx = Math.abs(s.x2 - s.x1) / 2 || 1, ry = Math.abs(s.y2 - s.y1) / 2 || 1; const d = ((px - cx) / rx) ** 2 + ((py - cy) / ry) ** 2; if (d <= 1.25) return i; continue; }
      if (s.tool === 'step') { if (Math.hypot(px - s.x, py - s.y) < 18) return i; continue; }
      if (s.tool === 'text') { if (px >= s.x - 6 && px <= s.x + 12 * s.text.length + 10 && py >= s.y - 6 && py <= s.y + 24) return i; }
    }
    return -1;
  }

  // ── the pane's commands ──
  window.__kxTools = {
    mode(m) {
      if (m === S.mode) return S.mode;
      closeBox(); hideHl();
      S.mode = m;
      if (canvas) canvas.style.pointerEvents = m === 'draw' ? 'auto' : 'none';
      if (m === 'draw') ensureCanvas();
      document.documentElement.style.cursor = (m === 'select' || m === 'edit') ? 'crosshair' : '';
      emit('mode', { mode: m });
      return m;
    },
    draw(opts) { Object.assign(D, opts || {}); if (canvas) { canvas.style.pointerEvents = S.mode === 'draw' ? 'auto' : 'none'; canvas.style.cursor = D.tool === 'eraser' ? 'cell' : D.tool === 'text' ? 'text' : 'crosshair'; } return D.tool; },
    undo() { D.shapes.pop(); redraw(); emit('drawing', { count: D.shapes.length }); return D.shapes.length; },
    clearDrawing() { D.shapes = []; D.step = 1; redraw(); emit('drawing', { count: 0 }); return 0; },
    edits() { return JSON.stringify(edits); },
    clearEdits() { edits.length = 0; return 0; },
    hasDrawing() { return D.shapes.length > 0; },
    __push(shape) { ensureCanvas(); D.shapes.push(shape); redraw(); emit('drawing', { count: D.shapes.length }); },
    __nextStep() { return D.step++; },
    off() {
      this.mode('off');
      if (canvas) { canvas.remove(); canvas = null; ctx = null; notes?.remove(); notes = null; }
      document.documentElement.style.cursor = '';
    },
  };
  return 'ready';
})()`;
})();
