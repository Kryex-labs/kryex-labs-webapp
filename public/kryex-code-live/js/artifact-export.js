/* Kryex Artifacts — Markdown export (the Export tab, js/artifacts.js).
 *
 * The artifact's readable content as Markdown: headings, paragraphs, lists, tables, links, quotes, code. Charts and
 * other drawn parts are noted in place, never guessed at. Parsed with DOMParser, so nothing in the page runs.
 * The same rules as the website viewer's export (kryex_labs lib/artifact-export.ts) — keep the two in step.
 * HTML and PDF files are made by the main process (app/src/artifact-export.js).
 */
(function () {
  'use strict';
  const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'HEAD', 'BUTTON', 'INPUT', 'SELECT', 'TEXTAREA', 'OPTION', 'IFRAME', 'OBJECT', 'EMBED']);
  const BLOCK = new Set(['P', 'DIV', 'SECTION', 'ARTICLE', 'MAIN', 'HEADER', 'FOOTER', 'ASIDE', 'NAV', 'FIGURE', 'FIGCAPTION', 'DETAILS', 'SUMMARY', 'FORM', 'FIELDSET', 'ADDRESS', 'DL', 'DT', 'DD']);
  const BLOCKISH = /^(H[1-6]|UL|OL|TABLE|PRE|HR|BLOCKQUOTE|SVG|CANVAS)$/;
  const T = (el) => el.tagName.toUpperCase();
  const mdText = (t) => t.replace(/\s+/g, ' ').replace(/([\\`*_[\]])/g, '\\$1');
  const cell = (t) => t.replace(/\|/g, '\\|').replace(/\n+/g, ' ').trim();
  const hidden = (el) => SKIP.has(T(el)) || el.hasAttribute('hidden') || el.getAttribute('aria-hidden') === 'true';
  const isBlock = (n) => n.nodeType === 1 && (BLOCK.has(T(n)) || BLOCKISH.test(T(n)));

  function inline(n) {
    if (n.nodeType === 3) return mdText(n.textContent || '');
    if (n.nodeType !== 1 || hidden(n)) return '';
    const el = n;
    const kids = () => Array.from(el.childNodes).map(inline).join('');
    switch (T(el)) {
      case 'BR': return '  \n';
      case 'STRONG': case 'B': { const t = kids().trim(); return t ? `**${t}**` : ''; }
      case 'EM': case 'I': { const t = kids().trim(); return t ? `*${t}*` : ''; }
      case 'S': case 'DEL': { const t = kids().trim(); return t ? `~~${t}~~` : ''; }
      case 'CODE': { const t = el.textContent || ''; return t ? '`' + t.replace(/`/g, 'ˋ') + '`' : ''; }
      case 'A': {
        const t = kids().trim(), href = el.getAttribute('href') || '';
        return /^(https?:|mailto:)/i.test(href) ? `[${t || href}](${href.replace(/\)/g, '%29')})` : t;
      }
      case 'IMG': {
        const alt = (el.getAttribute('alt') || '').trim(), src = el.getAttribute('src') || '';
        return /^https?:/i.test(src) ? `![${mdText(alt)}](${src})` : alt ? `*[image: ${mdText(alt)}]*` : '';
      }
      case 'SVG': case 'CANVAS': {
        const label = el.getAttribute('aria-label') || el.getAttribute('title') || '';
        return label ? `*[chart: ${mdText(label)}]*` : '*[chart]*';
      }
      default: return kids();
    }
  }

  function table(el) {
    const rows = Array.from(el.querySelectorAll('tr')).map((tr) =>
      Array.from(tr.children).filter((c) => T(c) === 'TH' || T(c) === 'TD').map((c) => cell(inline(c))));
    if (!rows.length) return '';
    const w = Math.max(...rows.map((r) => r.length));
    const pad = (r) => [...r, ...Array(w - r.length).fill('')];
    const [head, ...body] = rows;
    return [`| ${pad(head).join(' | ')} |`, `| ${Array(w).fill('---').join(' | ')} |`, ...body.map((r) => `| ${pad(r).join(' | ')} |`)].join('\n');
  }

  function list(el, depth) {
    const ordered = T(el) === 'OL';
    let i = Number(el.getAttribute('start') || 1);
    return Array.from(el.children).filter((li) => T(li) === 'LI').map((li) => {
      const lead = ordered ? `${i++}. ` : '- ';
      const own = [], nested = [];
      li.childNodes.forEach((c) => {
        if (c.nodeType === 1 && (T(c) === 'UL' || T(c) === 'OL')) nested.push(list(c, depth + 1));
        else if (c.nodeType === 1 && BLOCK.has(T(c))) own.push(blocks(c).trim());
        else own.push(inline(c));
      });
      const text = own.join(' ').replace(/\s*\n\s*/g, ' ').trim();
      return '  '.repeat(depth) + lead + text + (nested.length ? '\n' + nested.join('\n') : '');
    }).join('\n');
  }

  function blocks(n) {
    if (n.nodeType === 3) return mdText(n.textContent || '');
    if (n.nodeType !== 1 || hidden(n)) return '';
    const el = n, tag = T(el);
    const h = /^H([1-6])$/.exec(tag);
    if (h) { const t = inline(el).trim(); return t ? `\n\n${'#'.repeat(Number(h[1]))} ${t}\n\n` : ''; }
    if (tag === 'UL' || tag === 'OL') return `\n\n${list(el, 0)}\n\n`;
    if (tag === 'TABLE') return `\n\n${table(el)}\n\n`;
    if (tag === 'PRE') return `\n\n\`\`\`\n${(el.textContent || '').replace(/\n$/, '')}\n\`\`\`\n\n`;
    if (tag === 'HR') return '\n\n---\n\n';
    if (tag === 'BLOCKQUOTE') {
      const t = Array.from(el.childNodes).map(blocks).join('').trim();
      return t ? '\n\n' + t.split('\n').map((l) => `> ${l}`.trimEnd()).join('\n') + '\n\n' : '';
    }
    if (tag === 'SVG' || tag === 'CANVAS' || tag === 'IMG') return `\n\n${inline(el)}\n\n`;
    if (BLOCK.has(tag) || tag === 'BODY') {
      if (!Array.from(el.children).some(isBlock)) { const t = inline(el).trim(); return t ? `\n\n${t}\n\n` : ''; }
      let out = '', run = '';
      const flush = () => { const t = run.trim(); if (t) out += `\n\n${t}\n\n`; run = ''; };
      el.childNodes.forEach((c) => { if (isBlock(c)) { flush(); out += blocks(c); } else run += inline(c); });
      flush();
      return out;
    }
    return inline(el);
  }

  function htmlToMarkdown(html, title) {
    const doc = new DOMParser().parseFromString(String(html || ''), 'text/html');
    let md = blocks(doc.body).replace(/[ \t]+\n/g, (m) => (m.endsWith('  \n') ? m : '\n')).replace(/\n{3,}/g, '\n\n').trim();
    const firstH1 = doc.body.querySelector('h1')?.textContent?.trim();
    if (title && firstH1 !== String(title).trim()) md = `# ${mdText(String(title))}\n\n${md}`;
    return md + '\n';
  }

  window.__kxArtifactExport = { htmlToMarkdown };
})();
