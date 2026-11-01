/* Exporting a shared Kryex Artifact (the viewer's Export menu). The same rules as Kryex Code's own Export
   (kryex-desktop prototype/js/artifact-export.js) — keep the two in step.

   HTML      one standalone file: the page plus the design kit inlined, with a Content-Security-Policy that blocks
             every network request, so the copy opens offline and can't phone home from someone's disk either.
   Markdown  the readable content: headings, paragraphs, lists, tables, links, quotes, code. Charts and other
             drawn parts are noted in place, never guessed at.
   PDF       the browser's print dialog for the artifact frame alone ("Save as PDF"). */

export const FRAME_CSP =
  "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; connect-src 'none'; frame-src 'none'; form-action 'none'; base-uri 'none'";

const escHtml = (t: string) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] as string);
const safeInline = (t: string) => t.replace(/<\/(script|style)/gi, "<\\/$1");

export function fileName(title: string, ext: string) {
  const base = (title || "artifact").replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
  return `${base || "artifact"}.${ext}`;
}

/** The artifact as one self-contained page (kit inlined, network blocked). `extraScript` runs after the kit. */
export function standaloneHtml(html: string, css: string, js: string, theme: string, title: string, extraScript = "") {
  return `<!doctype html><html data-kx-viewer data-theme="${theme === "dark" ? "dark" : "light"}"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${FRAME_CSP}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escHtml(title || "Kryex artifact")}</title>
<style>${safeInline(css)}</style></head><body>${html}<script>${safeInline(js)}</script>${extraScript ? `<script>${safeInline(extraScript)}</script>` : ""}</body></html>`;
}

const SKIP = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE", "HEAD", "BUTTON", "INPUT", "SELECT", "TEXTAREA", "OPTION", "IFRAME", "OBJECT", "EMBED"]);
const BLOCK = new Set(["P", "DIV", "SECTION", "ARTICLE", "MAIN", "HEADER", "FOOTER", "ASIDE", "NAV", "FIGURE", "FIGCAPTION", "DETAILS", "SUMMARY", "FORM", "FIELDSET", "ADDRESS", "DL", "DT", "DD"]);
const mdText = (t: string) => t.replace(/\s+/g, " ").replace(/([\\`*_[\]])/g, "\\$1");
const cell = (t: string) => t.replace(/\|/g, "\\|").replace(/\n+/g, " ").trim();

function inline(n: Node): string {
  if (n.nodeType === 3) return mdText(n.textContent || "");
  if (n.nodeType !== 1) return "";
  const el = n as Element;
  if (SKIP.has(el.tagName.toUpperCase()) || el.hasAttribute("hidden") || el.getAttribute("aria-hidden") === "true") return "";
  const kids = () => Array.from(el.childNodes).map(inline).join("");
  switch (el.tagName.toUpperCase()) {
    case "BR": return "  \n";
    case "STRONG": case "B": { const t = kids().trim(); return t ? `**${t}**` : ""; }
    case "EM": case "I": { const t = kids().trim(); return t ? `*${t}*` : ""; }
    case "S": case "DEL": { const t = kids().trim(); return t ? `~~${t}~~` : ""; }
    case "CODE": { const t = el.textContent || ""; return t ? "`" + t.replace(/`/g, "ˋ") + "`" : ""; }
    case "A": {
      const t = kids().trim(), href = el.getAttribute("href") || "";
      return /^(https?:|mailto:)/i.test(href) ? `[${t || href}](${href.replace(/\)/g, "%29")})` : t;
    }
    case "IMG": {
      const alt = (el.getAttribute("alt") || "").trim(), src = el.getAttribute("src") || "";
      return /^https?:/i.test(src) ? `![${mdText(alt)}](${src})` : alt ? `*[image: ${mdText(alt)}]*` : "";
    }
    case "SVG": case "CANVAS": {
      const label = el.getAttribute("aria-label") || el.getAttribute("title") || "";
      return label ? `*[chart: ${mdText(label)}]*` : "*[chart]*";
    }
    default: return kids();
  }
}

function table(el: Element): string {
  const rows = Array.from(el.querySelectorAll("tr")).map((tr) =>
    Array.from(tr.children).filter((c) => c.tagName.toUpperCase() === "TH" || c.tagName.toUpperCase() === "TD").map((c) => cell(inline(c))));
  if (!rows.length) return "";
  const w = Math.max(...rows.map((r) => r.length));
  const pad = (r: string[]) => [...r, ...Array(w - r.length).fill("")];
  const [head, ...body] = rows;
  return [`| ${pad(head).join(" | ")} |`, `| ${Array(w).fill("---").join(" | ")} |`, ...body.map((r) => `| ${pad(r).join(" | ")} |`)].join("\n");
}

function list(el: Element, depth: number): string {
  const ordered = el.tagName.toUpperCase() === "OL";
  let i = Number(el.getAttribute("start") || 1);
  return Array.from(el.children).filter((li) => li.tagName.toUpperCase() === "LI").map((li) => {
    const lead = ordered ? `${i++}. ` : "- ";
    const own: string[] = [], nested: string[] = [];
    li.childNodes.forEach((c) => {
      if (c.nodeType === 1 && ((c as Element).tagName.toUpperCase() === "UL" || (c as Element).tagName.toUpperCase() === "OL")) nested.push(list(c as Element, depth + 1));
      else if (c.nodeType === 1 && BLOCK.has((c as Element).tagName.toUpperCase())) own.push(blocks(c).trim());
      else own.push(inline(c));
    });
    const text = own.join(" ").replace(/\s*\n\s*/g, " ").trim();
    return "  ".repeat(depth) + lead + text + (nested.length ? "\n" + nested.join("\n") : "");
  }).join("\n");
}

function blocks(n: Node): string {
  if (n.nodeType === 3) return mdText(n.textContent || "");
  if (n.nodeType !== 1) return "";
  const el = n as Element;
  if (SKIP.has(el.tagName.toUpperCase()) || el.hasAttribute("hidden") || el.getAttribute("aria-hidden") === "true") return "";
  const tag = el.tagName.toUpperCase();
  const h = /^H([1-6])$/.exec(tag);
  if (h) { const t = inline(el).trim(); return t ? `\n\n${"#".repeat(Number(h[1]))} ${t}\n\n` : ""; }
  if (tag === "UL" || tag === "OL") return `\n\n${list(el, 0)}\n\n`;
  if (tag === "TABLE") return `\n\n${table(el)}\n\n`;
  if (tag === "PRE") return `\n\n\`\`\`\n${(el.textContent || "").replace(/\n$/, "")}\n\`\`\`\n\n`;
  if (tag === "HR") return "\n\n---\n\n";
  if (tag === "BLOCKQUOTE") {
    const t = Array.from(el.childNodes).map(blocks).join("").trim();
    return t ? "\n\n" + t.split("\n").map((l) => `> ${l}`.trimEnd()).join("\n") + "\n\n" : "";
  }
  if (tag === "SVG" || tag === "CANVAS" || tag === "IMG") return `\n\n${inline(el)}\n\n`;
  const hasBlockChild = Array.from(el.children).some((c) => BLOCK.has(c.tagName.toUpperCase()) || /^(H[1-6]|UL|OL|TABLE|PRE|HR|BLOCKQUOTE|SVG|CANVAS)$/.test(c.tagName.toUpperCase()));
  if (BLOCK.has(tag) || tag === "BODY") {
    if (!hasBlockChild) { const t = inline(el).trim(); return t ? `\n\n${t}\n\n` : ""; }
    // Mixed content: runs of inline nodes become paragraphs, block children recurse.
    let out = "", run = "";
    const flush = () => { const t = run.trim(); if (t) out += `\n\n${t}\n\n`; run = ""; };
    el.childNodes.forEach((c) => {
      const isBlock = c.nodeType === 1 && (BLOCK.has((c as Element).tagName.toUpperCase()) || /^(H[1-6]|UL|OL|TABLE|PRE|HR|BLOCKQUOTE|SVG|CANVAS)$/.test((c as Element).tagName.toUpperCase()));
      if (isBlock) { flush(); out += blocks(c); } else run += inline(c);
    });
    flush();
    return out;
  }
  return inline(el);
}

/** The artifact's readable content as Markdown. Parsed with DOMParser, so nothing in it runs. */
export function htmlToMarkdown(html: string, title: string) {
  const doc = new DOMParser().parseFromString(String(html || ""), "text/html");
  let md = blocks(doc.body).replace(/[ \t]+\n/g, (m) => (m.endsWith("  \n") ? m : "\n")).replace(/\n{3,}/g, "\n\n").trim();
  const firstH1 = doc.body.querySelector("h1")?.textContent?.trim();
  if (title && firstH1 !== title.trim()) md = `# ${mdText(title)}\n\n${md}`;
  return md + "\n";
}

/** Hands the person a file (a normal browser download). */
export function download(name: string, mime: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
