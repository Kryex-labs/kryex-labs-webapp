"use client";

import { useMemo, useState } from "react";
import * as I from "./Icons";
import type { DiffLine } from "./workflows";

/* ═══════════════════════════════════════════════════════════════════════
   File viewer — the dock pane Kryex Code opens on a changed file, laid
   out the way the desktop app shows it: a header with the file's language
   badge, its name, the change count with previous/next, and the pane's
   tools; a project tree on the left; open-file tabs; and a side-by-side
   diff with removed lines on the left and added lines on the right, kept
   on the same row so the change reads straight across.

   Real state: the tree toggle, tree/tab selection of the open file,
   previous/next change and close all work. Styles: app/window.css
   (.kx-fv2-*).
   ═══════════════════════════════════════════════════════════════════════ */

type Row = { l?: { n?: number; t: string; k?: "del" }; r?: { n?: number; t: string; k?: "add" }; change: number };

const strip = (t: string) => t.replace(/^[+\- ] ?/, "");

/* Pair a unified hunk into side-by-side rows: context lines sit on both
   sides; a run of removals and the run of additions after it share rows,
   with blank filler on whichever side runs out first. */
function toRows(diff: DiffLine[]): { rows: Row[]; changes: number } {
  const rows: Row[] = [];
  let changes = 0;
  let i = 0;
  while (i < diff.length) {
    const d = diff[i];
    if (!d.k) {
      rows.push({ l: { n: d.o, t: strip(d.t) }, r: { n: d.n, t: strip(d.t) }, change: -1 });
      i++;
      continue;
    }
    const dels: DiffLine[] = [];
    const adds: DiffLine[] = [];
    while (i < diff.length && diff[i].k === "del") dels.push(diff[i++]);
    while (i < diff.length && diff[i].k === "add") adds.push(diff[i++]);
    const n = Math.max(dels.length, adds.length);
    for (let j = 0; j < n; j++) {
      rows.push({
        l: dels[j] ? { n: dels[j].o, t: strip(dels[j].t), k: "del" } : undefined,
        r: adds[j] ? { n: adds[j].n, t: strip(adds[j].t), k: "add" } : undefined,
        change: changes,
      });
    }
    changes++;
  }
  return { rows, changes };
}

const LANG: Record<string, [string, string]> = {
  js: ["JS", "#F1E05A"], jsx: ["JSX", "#F1E05A"], ts: ["TS", "#3178C6"], tsx: ["TSX", "#3178C6"],
  cs: ["C#", "#9B4F96"], py: ["PY", "#3572A5"], sql: ["SQL", "#E38C00"], go: ["GO", "#00ADD8"],
  java: ["JAVA", "#B07219"], rb: ["RB", "#CC342D"], md: ["MD", "#8B949E"], json: ["{ }", "#8B949E"],
  yml: ["YML", "#CB171E"], yaml: ["YML", "#CB171E"], css: ["CSS", "#563D7C"], html: ["HTML", "#E34C26"],
};
const lang = (path: string) => LANG[path.split(".").pop()?.toLowerCase() ?? ""] ?? ["FILE", "#8B949E"];
const base = (path: string) => path.split("/").pop() ?? path;

type Node = { name: string; path: string; dir: boolean; children: Node[] };
function buildTree(files: string[]): Node[] {
  const root: Node = { name: "", path: "", dir: true, children: [] };
  for (const f of files) {
    const parts = f.split("/");
    let cur = root;
    parts.forEach((p, idx) => {
      const path = parts.slice(0, idx + 1).join("/");
      const dir = idx < parts.length - 1;
      let next = cur.children.find((c) => c.name === p && c.dir === dir);
      if (!next) {
        next = { name: p, path, dir, children: [] };
        cur.children.push(next);
      }
      cur = next;
    });
  }
  const sort = (n: Node) => {
    n.children.sort((a, b) => (a.dir === b.dir ? a.name.localeCompare(b.name) : a.dir ? -1 : 1));
    n.children.forEach(sort);
  };
  sort(root);
  return root.children;
}

const FileGlyph = () => (
  <svg className="ico ico-xs" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><polyline points="14 3 14 8 19 8" />
  </svg>
);

function Tree({ nodes, depth, active, onPick }: { nodes: Node[]; depth: number; active: string; onPick: (p: string) => void }) {
  return (
    <>
      {nodes.map((n) =>
        n.dir ? (
          <div key={n.path}>
            <div className="kx-fv2-node dir" style={{ paddingLeft: 8 + depth * 12 }}>
              <I.ChevronDown className="ico ico-xs kx-fv2-chev" />
              <I.Folder className="ico ico-xs" />
              <span>{n.name}</span>
            </div>
            <Tree nodes={n.children} depth={depth + 1} active={active} onPick={onPick} />
          </div>
        ) : (
          <button
            type="button"
            key={n.path}
            className={`kx-fv2-node file ${n.path === active ? "active" : ""}`}
            style={{ paddingLeft: 20 + depth * 12 }}
            onClick={() => onPick(n.path)}
            title={n.path}
          >
            <FileGlyph />
            <span>{n.name}</span>
          </button>
        ),
      )}
    </>
  );
}

export default function FileViewerPane({
  path,
  diff,
  files,
  onClose,
}: {
  path: string;
  diff: DiffLine[];
  /** Every file this session touched — feeds the tree and the tabs. */
  files: string[];
  onClose: () => void;
}) {
  const [showTree, setShowTree] = useState(true);
  const [active, setActive] = useState(path);
  const [cur, setCur] = useState(0);

  const all = useMemo(() => (files.includes(path) ? files : [...files, path]), [files, path]);
  const tree = useMemo(() => buildTree(all), [all]);
  /* Only the file the agent changed has a diff to show; other files in
     the tree open as tabs with the change list empty. */
  const { rows, changes } = useMemo(() => (active === path ? toRows(diff) : { rows: [], changes: 0 }), [active, path, diff]);
  const tabs = useMemo(() => {
    const others = all.filter((f) => f !== path).slice(-2);
    return active === path || others.includes(active) ? [...others, path] : [...others.slice(-1), path, active];
  }, [all, path, active]);
  const [badge, color] = lang(active);

  return (
    <div className="kx-pane kx-pane-fileviewer kx-fv2">
      <div className="kx-pane-head kx-fv2-head">
        <button
          type="button"
          className={`kx-icon-btn kx-fv2-tree-btn ${showTree ? "active" : ""}`}
          onClick={() => setShowTree((v) => !v)}
          title={showTree ? "Hide files" : "Show files"}
          aria-pressed={showTree}
        >
          <I.Layers className="ico ico-sm" />
        </button>
        <span className="kx-fv2-badge" style={{ color, borderColor: color }}>{badge}</span>
        <span className="kx-fv2-name" title={active}>{base(active)}</span>
        <span className="kx-spacer" />
        <span className="kx-fv2-count">{changes === 1 ? "1 change" : `${changes} changes`}</span>
        <button type="button" className="kx-icon-btn" title="Previous change" disabled={changes < 2} onClick={() => setCur((c) => (c - 1 + changes) % changes)}>
          <I.ChevronDown className="ico ico-sm kx-fv2-up" />
        </button>
        <button type="button" className="kx-icon-btn" title="Next change" disabled={changes < 2} onClick={() => setCur((c) => (c + 1) % changes)}>
          <I.ChevronDown className="ico ico-sm" />
        </button>
        <span className="kx-fv2-sep" aria-hidden="true" />
        <span className="kx-icon-btn" aria-hidden="true"><I.Refresh className="ico ico-sm" /></span>
        <span className="kx-icon-btn" aria-hidden="true"><I.Search className="ico ico-sm" /></span>
        <span className="kx-icon-btn" aria-hidden="true"><I.MoreVert className="ico ico-sm" /></span>
        <span className="kx-icon-btn" aria-hidden="true"><I.Expand className="ico ico-sm" /></span>
        <button type="button" className="kx-icon-btn" onClick={onClose} title="Close">
          <I.X className="ico ico-sm" />
        </button>
      </div>

      <div className={`kx-fv2-body ${showTree ? "" : "no-tree"}`}>
        {showTree && (
          <nav className="kx-fv2-tree" aria-label="Project files">
            <Tree nodes={tree} depth={0} active={active} onPick={setActive} />
          </nav>
        )}
        <div className="kx-fv2-main">
          <div className="kx-fv2-tabs" role="tablist">
            {tabs.map((t) => (
              <button
                type="button"
                role="tab"
                aria-selected={t === active}
                key={t}
                className={`kx-fv2-tab ${t === active ? "active" : ""}`}
                onClick={() => setActive(t)}
                title={t}
              >
                <span>{base(t)}</span>
                {t === active && <I.X className="ico ico-xs" />}
              </button>
            ))}
          </div>
          <div className="kx-fv2-diff">
            {rows.length === 0 ? (
              <div className="kx-fv2-empty">No changes in this file.</div>
            ) : (
              rows.map((r, n) => (
                <div className={`kx-fv2-row ${r.change === cur % Math.max(changes, 1) && r.change >= 0 ? "cur" : ""}`} key={n}>
                  <span className={`kx-fv2-cell ${r.l?.k ?? (r.l ? "" : "pad")}`}>
                    <span className="kx-fv2-num">{r.l ? (r.l.k ? `-${r.l.n ?? ""}` : r.l.n ?? "") : ""}</span>
                    <span className="kx-fv2-code">{r.l?.t ?? ""}</span>
                  </span>
                  <span className={`kx-fv2-cell ${r.r?.k ?? (r.r ? "" : "pad")}`}>
                    <span className="kx-fv2-num">{r.r ? (r.r.k ? `+${r.r.n ?? ""}` : r.r.n ?? "") : ""}</span>
                    <span className="kx-fv2-code">{r.r?.t ?? ""}</span>
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
