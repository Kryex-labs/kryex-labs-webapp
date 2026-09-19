import fs from "node:fs";
import path from "node:path";

/* ═══════════════════════════════════════════════════════════════════════
   The EULA page renders content/legal/eula.txt — a byte-identical copy of
   the LICENSE.txt that ships inside the installer. This file only turns
   that plain text into blocks (title, meta, headings, paragraphs, the
   (a)-(h) restrictions list) so it can be laid out readably; it never
   rewrites, reorders, or drops a word. To publish a new agreement
   version, replace eula.txt with the new LICENSE.txt. ════════════════ */

export type EulaBlock =
  | { type: "title"; text: string }
  | { type: "meta"; lines: string[] }
  | { type: "heading"; text: string }
  | { type: "p"; text: string }
  | { type: "list"; items: { label: string; text: string }[] };

const HEADING = /^\d+\.\s+[A-Z][A-Z0-9 ,&;'\-]+$/;
const LIST_ITEM_START = /^\s{2}(\([a-z]\))\s+(.*)$/;

export function loadEula(): EulaBlock[] {
  const raw = fs.readFileSync(path.join(process.cwd(), "content/legal/eula.txt"), "utf8");
  const groups = raw
    .replace(/\r\n/g, "\n")
    .trim()
    .split(/\n\s*\n/)
    .map((g) => g.replace(/\s+$/, ""))
    .filter(Boolean);

  const blocks: EulaBlock[] = [];
  groups.forEach((group, i) => {
    const lines = group.split("\n");

    if (i === 0) {
      blocks.push({ type: "title", text: lines.join(" ").trim() });
    } else if (i === 1) {
      blocks.push({ type: "meta", lines: lines.map((l) => l.trim()) });
    } else if (lines.length === 1 && HEADING.test(lines[0].trim())) {
      blocks.push({ type: "heading", text: lines[0].trim() });
    } else if (LIST_ITEM_START.test(lines[0])) {
      const items: { label: string; text: string }[] = [];
      for (const line of lines) {
        const m = line.match(LIST_ITEM_START);
        if (m) items.push({ label: m[1], text: m[2].trim() });
        else if (items.length) items[items.length - 1].text += ` ${line.trim()}`;
      }
      blocks.push({ type: "list", items });
    } else {
      blocks.push({ type: "p", text: lines.map((l) => l.trim()).join(" ") });
    }
  });

  return blocks;
}
