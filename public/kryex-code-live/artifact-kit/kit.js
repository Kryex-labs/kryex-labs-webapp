/* Kryex Artifacts — interactive kit.
   Turns declarative markup into working UI so a model (big or small) writes
   data, not chart code:

     Tabs      <div class="kx-tabs" data-kx-tabs>
                 <div class="kx-tablist"><button class="kx-tab" data-kx-tab="a">A</button>…</div>
                 <section data-kx-panel="a">…</section>…</div>
     Sorting   <table class="kx-table" data-kx-sortable> — click a header
     Search    <input type="search" data-kx-filter="#tableId">
     Column    <select data-kx-filter-col="#tableId" data-col="2"></select> (options filled from the column)
     Charts    <div class="kx-chart" data-kx-chart="bar|hbar|line|area|donut|stacked"
                    data-labels='["Jan","Feb"]'
                    data-series='[{"name":"Revenue","values":[10,12]}]'
                    data-format="number|percent|currency:INR|currency:USD" data-height="260"></div>
     Sparkline <span class="kx-spark" data-kx-spark="[3,5,4,8]"></span>

   window.kx.render() re-scans the page (safe to call repeatedly); it runs on
   load. Never throws into the page: a bad chart shows a small notice. */
(function () {
  'use strict';
  if (window.kx && window.kx.__v) return;

  const NS = 'http://www.w3.org/2000/svg';
  const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const seriesColor = (i) => css(`--kx-series-${(i % 6) + 1}`) || '#6b9bff';
  const el = (tag, attrs, parent) => {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs || {}) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  };
  const parseJSON = (s, fallback) => { try { return JSON.parse(s); } catch (_) { return fallback; } };

  // ── Number formatting ─────────────────────────────────────────────────
  function fmt(v, format, compact) {
    if (v == null || Number.isNaN(Number(v))) return '';
    const n = Number(v);
    const f = String(format || 'number');
    const opts = compact && Math.abs(n) >= 10000 ? { notation: 'compact', maximumFractionDigits: 1 } : { maximumFractionDigits: Math.abs(n) < 10 ? 2 : 0 };
    try {
      if (f === 'percent') return new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 }).format(n) + '%';
      if (f.startsWith('currency:')) {
        const cur = f.split(':')[1] || 'USD';
        return new Intl.NumberFormat(cur === 'INR' ? 'en-IN' : undefined, { style: 'currency', currency: cur, ...opts }).format(n);
      }
      return new Intl.NumberFormat(undefined, opts).format(n);
    } catch (_) { return String(n); }
  }
  function niceScale(min, max, ticks) {
    if (min === max) { max = min + 1; min = Math.min(0, min); }
    const span = max - min;
    const raw = span / Math.max(1, ticks);
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= raw) || raw;
    const lo = Math.floor(min / step) * step;
    const hi = Math.ceil(max / step) * step;
    const out = [];
    for (let v = lo; v <= hi + step / 2; v += step) out.push(+v.toFixed(10));
    return { lo, hi, ticks: out };
  }

  // ── Tooltip ───────────────────────────────────────────────────────────
  function tip(host) {
    let t = host.querySelector(':scope > .kx-tip');
    if (!t) { t = document.createElement('div'); t.className = 'kx-tip'; t.hidden = true; host.appendChild(t); }
    return {
      show(x, y, html) {
        t.innerHTML = html; t.hidden = false;
        const half = (t.offsetWidth || 120) / 2 + 4;
        t.style.left = Math.max(half, Math.min(host.clientWidth - half, x)) + 'px';
        t.style.top = Math.max(t.offsetHeight + 12, y) + 'px';
      },
      hide() { t.hidden = true; },
    };
  }
  const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // ── Charts ────────────────────────────────────────────────────────────
  function drawChart(host) {
    const type = (host.dataset.kxChart || 'bar').toLowerCase();
    const labels = parseJSON(host.dataset.labels || '[]', null);
    let series = parseJSON(host.dataset.series || '[]', null);
    const format = host.dataset.format || 'number';
    if (!Array.isArray(labels) || !Array.isArray(series)) throw new Error('labels/series are not valid JSON arrays');
    series = series.filter(s => s && Array.isArray(s.values));
    if (!series.length) throw new Error('no series');
    const W = Math.max(240, host.clientWidth || 600);
    const H = Number(host.dataset.height) || (type === 'donut' ? 240 : 260);
    host.querySelectorAll(':scope > svg, :scope > .kx-legend, :scope > .kx-chart-error').forEach(n => n.remove());
    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': host.getAttribute('aria-label') || host.dataset.title || 'chart' });
    host.prepend(svg);
    const tt = tip(host);
    const legend = () => {
      if (series.length < 2 && type !== 'donut') return;
      const lg = document.createElement('div'); lg.className = 'kx-legend';
      const items = type === 'donut' ? labels : series.map(s => s.name || '');
      items.forEach((name, i) => {
        const sp = document.createElement('span');
        sp.innerHTML = `<i style="background:${seriesColor(i)}"></i>${esc(name)}`;
        lg.appendChild(sp);
      });
      host.appendChild(lg);
    };

    if (type === 'donut') {
      const vals = series[0].values.map(Number).map(v => (v > 0 ? v : 0));
      const total = vals.reduce((a, b) => a + b, 0) || 1;
      const cx = W / 2, cy = H / 2, r = Math.min(W, H) / 2 - 8, ir = r * 0.62;
      let a0 = -Math.PI / 2;
      vals.forEach((v, i) => {
        const a1 = a0 + (v / total) * Math.PI * 2;
        const large = a1 - a0 > Math.PI ? 1 : 0;
        const p = (rad, ang) => `${cx + rad * Math.cos(ang)} ${cy + rad * Math.sin(ang)}`;
        const d = v >= total ? `M ${p(r, 0)} A ${r} ${r} 0 1 1 ${p(r, Math.PI)} A ${r} ${r} 0 1 1 ${p(r, 0)} M ${p(ir, 0)} A ${ir} ${ir} 0 1 0 ${p(ir, Math.PI)} A ${ir} ${ir} 0 1 0 ${p(ir, 0)} Z`
          : `M ${p(r, a0)} A ${r} ${r} 0 ${large} 1 ${p(r, a1)} L ${p(ir, a1)} A ${ir} ${ir} 0 ${large} 0 ${p(ir, a0)} Z`;
        const path = el('path', { d, fill: seriesColor(i), 'fill-rule': 'evenodd' }, svg);
        path.addEventListener('mousemove', (e) => {
          const b = host.getBoundingClientRect();
          tt.show(e.clientX - b.left, e.clientY - b.top, `<b>${esc(labels[i] ?? '')}</b><br>${fmt(v, format)} · ${(v / total * 100).toFixed(1)}%`);
        });
        path.addEventListener('mouseleave', tt.hide);
        a0 = a1;
      });
      const center = el('text', { x: cx, y: cy + 6, 'text-anchor': 'middle', fill: css('--kx-text'), 'font-size': 18, 'font-weight': 650 }, svg);
      center.textContent = fmt(total, format, true);
      legend();
      return;
    }

    const horizontal = type === 'hbar';
    const stacked = type === 'stacked';
    const n = labels.length;
    const allVals = stacked
      ? labels.map((_, i) => series.reduce((a, s) => a + (Number(s.values[i]) || 0), 0)).concat([0])
      : series.flatMap(s => s.values.map(Number)).filter(v => !Number.isNaN(v)).concat(type === 'line' ? [] : [0]);
    const sc = niceScale(Math.min(...allVals), Math.max(...allVals), 4);
    const padL = horizontal ? Math.min(160, 12 + Math.max(...labels.map(l => String(l).length)) * 6.6) : 12 + Math.max(...sc.ticks.map(t => fmt(t, format, true).length)) * 6.4;
    const pad = { l: padL, r: 12, t: 10, b: horizontal ? 22 : 28 };
    const iw = W - pad.l - pad.r, ih = H - pad.t - pad.b;
    const ax = el('g', { class: 'kx-axis' }, svg);

    if (horizontal) {
      const x = (v) => pad.l + ((v - sc.lo) / (sc.hi - sc.lo)) * iw;
      sc.ticks.forEach(t => {
        el('line', { x1: x(t), x2: x(t), y1: pad.t, y2: pad.t + ih, class: t === 0 ? 'kx-zero-line' : 'kx-grid-line' }, svg);
        const tx = el('text', { x: x(t), y: H - 6, 'text-anchor': 'middle' }, ax); tx.textContent = fmt(t, format, true);
      });
      const band = ih / n, bh = Math.min(26, band * 0.7 / series.length);
      labels.forEach((lab, i) => {
        const ly = el('text', { x: pad.l - 8, y: pad.t + band * i + band / 2 + 4, 'text-anchor': 'end' }, ax); ly.textContent = lab;
        series.forEach((s, si) => {
          const v = Number(s.values[i]) || 0;
          const y = pad.t + band * i + (band - bh * series.length) / 2 + bh * si;
          const r = el('rect', { x: Math.min(x(0), x(v)), y, width: Math.abs(x(v) - x(0)), height: bh, rx: 3, fill: seriesColor(si) }, svg);
          r.addEventListener('mousemove', (e) => { const b = host.getBoundingClientRect(); tt.show(e.clientX - b.left, e.clientY - b.top, `<b>${esc(lab)}</b><br>${esc(s.name || '')} ${fmt(v, format)}`); });
          r.addEventListener('mouseleave', tt.hide);
        });
      });
      legend();
      return;
    }

    const y = (v) => pad.t + ih - ((v - sc.lo) / (sc.hi - sc.lo)) * ih;
    sc.ticks.forEach(t => {
      el('line', { x1: pad.l, x2: pad.l + iw, y1: y(t), y2: y(t), class: t === 0 ? 'kx-zero-line' : 'kx-grid-line' }, svg);
      const ty = el('text', { x: pad.l - 8, y: y(t) + 4, 'text-anchor': 'end' }, ax); ty.textContent = fmt(t, format, true);
    });
    const band = iw / Math.max(1, n);
    const every = Math.ceil(n / Math.max(1, Math.floor(iw / 64)));
    labels.forEach((lab, i) => {
      if (i % every) return;
      const cx = type === 'line' || type === 'area' ? pad.l + (n === 1 ? iw / 2 : (iw / (n - 1)) * i) : pad.l + band * i + band / 2;
      const tx = el('text', { x: cx, y: H - 8, 'text-anchor': 'middle' }, ax); tx.textContent = lab;
    });

    if (type === 'line' || type === 'area') {
      const px = (i) => pad.l + (n === 1 ? iw / 2 : (iw / (n - 1)) * i);
      series.forEach((s, si) => {
        const pts = s.values.map((v, i) => [px(i), y(Number(v) || 0)]);
        const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
        if (type === 'area') el('path', { d: `${d} L ${pts[pts.length - 1][0]} ${y(Math.max(sc.lo, 0))} L ${pts[0][0]} ${y(Math.max(sc.lo, 0))} Z`, fill: seriesColor(si), opacity: 0.14 }, svg);
        el('path', { d, fill: 'none', stroke: seriesColor(si), 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, svg);
        const last = pts[pts.length - 1];
        if (last) el('circle', { cx: last[0], cy: last[1], r: 3.5, fill: seriesColor(si) }, svg);
      });
      const hit = el('rect', { x: pad.l, y: pad.t, width: iw, height: ih, fill: 'transparent' }, svg);
      const guide = el('line', { y1: pad.t, y2: pad.t + ih, stroke: css('--kx-line-strong'), 'stroke-dasharray': '3 3', visibility: 'hidden' }, svg);
      const dots = series.map((s, si) => el('circle', { r: 4, fill: css('--kx-surface') || '#fff', stroke: seriesColor(si), 'stroke-width': 2, visibility: 'hidden', 'pointer-events': 'none' }, svg));
      hit.addEventListener('mousemove', (e) => {
        const b = svg.getBoundingClientRect();
        const sx = (e.clientX - b.left) * (W / b.width);
        const i = Math.max(0, Math.min(n - 1, Math.round(((sx - pad.l) / iw) * (n - 1))));
        guide.setAttribute('x1', px(i)); guide.setAttribute('x2', px(i)); guide.setAttribute('visibility', 'visible');
        dots.forEach((d, si) => {
          d.setAttribute('cx', px(i)); d.setAttribute('cy', y(Number(series[si].values[i]) || 0)); d.setAttribute('visibility', 'visible');
        });
        // The tooltip rides with the pointer, clamped inside the chart.
        const hb = host.getBoundingClientRect();
        const tx = Math.max(70, Math.min(hb.width - 70, e.clientX - hb.left));
        const ty = Math.max(28, e.clientY - hb.top - 6);
        tt.show(tx, ty, `<b>${esc(labels[i] ?? '')}</b>` + series.map(s => `<br>${esc(s.name || '')} ${fmt(s.values[i], format)}`).join(''));
      });
      hit.addEventListener('mouseleave', () => { tt.hide(); guide.setAttribute('visibility', 'hidden'); dots.forEach(d => d.setAttribute('visibility', 'hidden')); });
      legend();
      return;
    }

    // bar / stacked
    const groupW = band * 0.72;
    const bw = stacked ? groupW : groupW / series.length;
    labels.forEach((lab, i) => {
      let acc = 0;
      series.forEach((s, si) => {
        const v = Number(s.values[i]) || 0;
        const bx = pad.l + band * i + (band - groupW) / 2 + (stacked ? 0 : bw * si);
        const y0 = stacked ? y(acc) : y(0);
        const y1 = stacked ? y(acc + v) : y(v);
        acc += stacked ? v : 0;
        const r = el('rect', { x: bx, y: Math.min(y0, y1), width: Math.max(1, bw - (stacked ? 0 : 2)), height: Math.max(1, Math.abs(y1 - y0)), rx: stacked ? 0 : 3, fill: seriesColor(si) }, svg);
        r.addEventListener('mousemove', (e) => { const b = host.getBoundingClientRect(); tt.show(e.clientX - b.left, e.clientY - b.top, `<b>${esc(lab)}</b><br>${esc(s.name || '')} ${fmt(v, format)}`); });
        r.addEventListener('mouseleave', tt.hide);
      });
    });
    legend();
  }

  function drawSpark(host) {
    const vals = parseJSON(host.dataset.kxSpark || '[]', []).map(Number).filter(v => !Number.isNaN(v));
    host.innerHTML = '';
    if (vals.length < 2) return;
    const W = 120, H = 28, lo = Math.min(...vals), hi = Math.max(...vals), span = hi - lo || 1;
    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', width: '100%', height: '100%' }, host);
    const up = vals[vals.length - 1] >= vals[0];
    const color = css(up ? '--kx-ok' : '--kx-bad');
    const pts = vals.map((v, i) => `${(i / (vals.length - 1)) * W},${H - 2 - ((v - lo) / span) * (H - 4)}`);
    el('polyline', { points: pts.join(' '), fill: 'none', stroke: color, 'stroke-width': 1.6, 'vector-effect': 'non-scaling-stroke' }, svg);
  }

  // ── Tables ────────────────────────────────────────────────────────────
  const cellNum = (t) => {
    const s = String(t).replace(/[−–]/g, '-').replace(/[,\s₹$€£%+]/g, '')
      .replace(/^\((.*)\)$/, '-$1').replace(/(cr|l|k|m|bn|b)$/i, '');
    const n = parseFloat(s);
    return Number.isNaN(n) ? null : n;
  };
  function wireTable(tbl) {
    if (tbl.__kxSort) return;
    tbl.__kxSort = true;
    tbl.querySelectorAll('thead th').forEach((th, col) => {
      if (!th.hasAttribute('data-kx-sort')) th.setAttribute('data-kx-sort', '');
      th.tabIndex = 0;
      const go = () => {
        const dir = th.getAttribute('data-kx-sort') === 'asc' ? 'desc' : 'asc';
        tbl.querySelectorAll('thead th').forEach(o => o !== th && o.setAttribute('data-kx-sort', ''));
        th.setAttribute('data-kx-sort', dir);
        const body = tbl.tBodies[0]; if (!body) return;
        const rows = [...body.rows];
        rows.sort((a, b) => {
          const ta = a.cells[col]?.textContent.trim() ?? '', tb = b.cells[col]?.textContent.trim() ?? '';
          const na = cellNum(ta), nb = cellNum(tb);
          const c = na != null && nb != null ? na - nb : ta.localeCompare(tb, undefined, { numeric: true });
          return dir === 'asc' ? c : -c;
        });
        rows.forEach(r => body.appendChild(r));
      };
      th.addEventListener('click', go);
      th.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
    });
  }
  function applyFilters(tbl) {
    const body = tbl?.tBodies[0]; if (!body) return;
    const id = '#' + tbl.id;
    const q = [...document.querySelectorAll(`[data-kx-filter="${id}"]`)].map(i => i.value.trim().toLowerCase()).filter(Boolean);
    const cols = [...document.querySelectorAll(`[data-kx-filter-col="${id}"]`)].map(s => ({ col: Number(s.dataset.col), v: s.value })).filter(c => c.v);
    let shown = 0;
    [...body.rows].forEach(r => {
      if (r.classList.contains('kx-empty-row')) return;
      const text = r.textContent.toLowerCase();
      const ok = q.every(t => text.includes(t)) && cols.every(c => (r.cells[c.col]?.textContent.trim() ?? '') === c.v);
      r.hidden = !ok; if (ok) shown++;
    });
    let empty = body.querySelector('.kx-empty-row');
    if (!shown) {
      if (!empty) { empty = body.insertRow(); empty.className = 'kx-empty-row'; const c = empty.insertCell(); c.colSpan = 99; c.textContent = 'No rows match these filters.'; }
      empty.hidden = false;
    } else if (empty) empty.hidden = true;
  }
  function wireFilters() {
    document.querySelectorAll('[data-kx-filter], [data-kx-filter-col]').forEach(ctl => {
      if (ctl.__kxF) return; ctl.__kxF = true;
      const sel = ctl.getAttribute('data-kx-filter') || ctl.getAttribute('data-kx-filter-col');
      const tbl = sel && document.querySelector(sel);
      if (!tbl) return;
      if (ctl.tagName === 'SELECT' && ctl.hasAttribute('data-kx-filter-col') && ctl.options.length <= 1) {
        const col = Number(ctl.dataset.col);
        const vals = [...new Set([...(tbl.tBodies[0]?.rows || [])].map(r => r.cells[col]?.textContent.trim()).filter(Boolean))].sort();
        if (!ctl.options.length) ctl.add(new Option(ctl.dataset.placeholder || 'All', ''));
        vals.forEach(v => ctl.add(new Option(v, v)));
      }
      ctl.addEventListener(ctl.tagName === 'SELECT' ? 'change' : 'input', () => applyFilters(tbl));
    });
  }

  // ── Tabs ──────────────────────────────────────────────────────────────
  function wireTabs(box) {
    if (box.__kxTabs) return; box.__kxTabs = true;
    const tabs = [...box.querySelectorAll('[data-kx-tab]')];
    const panels = [...box.querySelectorAll('[data-kx-panel]')];
    const select = (id) => {
      tabs.forEach(t => t.setAttribute('aria-selected', String(t.dataset.kxTab === id)));
      panels.forEach(p => { p.hidden = p.dataset.kxPanel !== id; });
      requestAnimationFrame(() => box.querySelectorAll('[data-kx-chart]').forEach(safeChart));
    };
    tabs.forEach(t => { t.setAttribute('role', 'tab'); t.addEventListener('click', () => select(t.dataset.kxTab)); });
    const first = tabs.find(t => t.getAttribute('aria-selected') === 'true') || tabs[0];
    if (first) select(first.dataset.kxTab);
  }

  function safeChart(host) {
    if (!host.offsetParent && host.closest('[hidden]')) return;   // drawn when its tab opens
    try { drawChart(host); }
    catch (e) {
      host.querySelectorAll(':scope > svg, :scope > .kx-legend').forEach(n => n.remove());
      if (!host.querySelector('.kx-chart-error')) {
        const d = document.createElement('div'); d.className = 'kx-chart-error';
        d.textContent = 'Chart data could not be read.'; host.appendChild(d);
      }
    }
  }

  function render() {
    document.querySelectorAll('[data-kx-tabs]').forEach(wireTabs);
    document.querySelectorAll('table[data-kx-sortable]').forEach(wireTable);
    wireFilters();
    document.querySelectorAll('[data-kx-chart]').forEach(safeChart);
    document.querySelectorAll('[data-kx-spark]').forEach(drawSpark);
  }

  let resizeTimer = 0;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => document.querySelectorAll('[data-kx-chart]').forEach(safeChart), 120);
  });

  // Links: the artifact frame has no network, so web links open in the
  // person's browser through the host app; in-page #anchors scroll.
  document.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a[href]');
    if (!a) return;
    const href = a.getAttribute('href') || '';
    if (href.startsWith('#')) return;
    e.preventDefault();
    if (/^https?:\/\//i.test(href) && window.parent !== window) {
      window.parent.postMessage({ type: 'kx-open-link', url: href }, '*');
    }
  }, true);

  // ── Right-click → "Ask Kryex to change this" ──────────────────────────
  // Picks the element under the pointer (a chart, KPI, card, row, heading…),
  // asks what to change, and hands the request plus that element to the host
  // app, which sends it to the main chat. Off while the person is editing.
  const ASK_TARGETS = '.kx-kpi,.kx-pill,tr,th,td,h1,h2,h3,h4,p,li,.kx-callout,details,.kx-card,.kx-section,section,header,table,img,svg:not(.kx-chart svg),button,a';
  function describe(el) {
    if (el.matches('[data-kx-chart]')) return `${el.dataset.kxChart || 'chart'} chart` + (el.closest('.kx-card')?.querySelector('h3,h2')?.textContent ? ` "${el.closest('.kx-card').querySelector('h3,h2').textContent.trim()}"` : '');
    if (el.matches('.kx-kpi')) return `KPI "${(el.querySelector('.kx-kpi-label')?.textContent || '').trim()}"`;
    if (el.matches('tr')) return `table row "${el.textContent.trim().replace(/\s+/g, ' ').slice(0, 48)}"`;
    const t = el.textContent.trim().replace(/\s+/g, ' ');
    const kind = { H1: 'title', H2: 'heading', H3: 'heading', H4: 'heading', P: 'paragraph', LI: 'list item', TD: 'cell', TH: 'column header', TABLE: 'table', IMG: 'image', BUTTON: 'button', A: 'link' }[el.tagName]
      || (el.classList.contains('kx-card') ? 'card' : el.classList.contains('kx-pill') ? 'badge' : el.classList.contains('kx-callout') ? 'note' : 'section');
    return t ? `${kind} "${t.slice(0, 48)}${t.length > 48 ? '…' : ''}"` : kind;
  }
  function snippet(el) {
    const c = el.cloneNode(true);
    c.querySelectorAll('.kx-chart > svg, .kx-spark > svg, .kx-legend, .kx-tip, script').forEach(n => n.remove());
    c.style.removeProperty('outline'); c.style.removeProperty('outline-offset');
    if (!c.getAttribute('style')) c.removeAttribute('style');
    const h = c.outerHTML.replace(/\s+/g, ' ');
    return h.length > 1500 ? h.slice(0, 1500) + ' …' : h;
  }
  let askBox = null, askTarget = null;
  function closeAsk() {
    askTarget?.style.removeProperty('outline'); askTarget?.style.removeProperty('outline-offset');
    askBox?.remove(); askBox = null; askTarget = null;
  }
  document.addEventListener('contextmenu', (e) => {
    // Off outside Kryex Code: a shared link's viewer (data-kx-viewer) has no agent to ask.
    if (window.parent === window || document.querySelector('.kx-edit-bar') || document.documentElement.hasAttribute('data-kx-viewer')) return;
    const el = e.target.closest && (e.target.closest('[data-kx-chart]') || e.target.closest(ASK_TARGETS));
    if (!el || el.closest('.kx-ask')) return;
    e.preventDefault();
    closeAsk();
    askTarget = el;
    el.style.outline = '2px solid var(--kx-accent)'; el.style.outlineOffset = '3px';
    // A div, not a <form>: the artifact frame is sandboxed without
    // allow-forms, which blocks form submission before 'submit' even fires.
    askBox = document.createElement('div');
    askBox.className = 'kx-ask';
    askBox.innerHTML = `<div class="kx-ask-head">Ask Kryex to change this</div>
      <div class="kx-ask-target"></div>
      <textarea rows="3" placeholder="e.g. make this weekly, add a target line, show it in red when negative"></textarea>
      <div class="kx-ask-row"><span class="kx-muted">Enter to send · Esc to close</span><button class="kx-btn primary" type="button" data-ask-send>Send</button></div>`;
    askBox.querySelector('.kx-ask-target').textContent = describe(el);
    document.body.appendChild(askBox);
    const bw = Math.min(340, window.innerWidth - 24);
    askBox.style.width = bw + 'px';
    askBox.style.left = Math.max(12, Math.min(e.clientX, window.innerWidth - bw - 12)) + 'px';
    askBox.style.top = Math.max(12, Math.min(e.clientY, window.innerHeight - askBox.offsetHeight - 12)) + 'px';
    const ta = askBox.querySelector('textarea');
    ta.focus();
    const send = () => {
      const prompt = ta.value.trim();
      if (!prompt || !askTarget) { ta.focus(); return; }
      window.parent.postMessage({ type: 'kx-ask', prompt, target: describe(askTarget), html: snippet(askTarget) }, '*');
      closeAsk();
    };
    ta.addEventListener('keydown', (k) => {
      if (k.key === 'Enter' && !k.shiftKey && !k.isComposing) { k.preventDefault(); send(); }
      if (k.key === 'Escape') closeAsk();
    });
    askBox.querySelector('[data-ask-send]').addEventListener('click', send);
  });
  document.addEventListener('mousedown', (e) => { if (askBox && !e.target.closest('.kx-ask')) closeAsk(); }, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeAsk(); });

  // The host app follows its own light/dark setting; it tells the page.
  // Edit mode (artifact-kit/edit.js) loads only when the person turns it on.
  window.addEventListener('message', (e) => {
    if (e.source !== window.parent || !e.data || e.data.type !== 'kx-edit') return;
    if (!e.data.on) { window.__kxEdit?.exit(); return; }
    if (window.__kxEdit) { window.__kxEdit.enter(); return; }
    const s = document.createElement('script');
    s.src = 'edit.js';
    s.setAttribute('data-kx-edit', '');
    document.body.appendChild(s);
  });

  window.addEventListener('message', (e) => {
    if (e.source !== window.parent || !e.data || e.data.type !== 'kx-theme') return;
    if (e.data.theme === 'dark' || e.data.theme === 'light') {
      document.documentElement.setAttribute('data-theme', e.data.theme);
      document.querySelectorAll('[data-kx-chart]').forEach(safeChart);
      document.querySelectorAll('[data-kx-spark]').forEach(drawSpark);
    }
  });

  window.kx = { __v: 1, render, fmt, chart: safeChart };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', render);
  else render();
})();
