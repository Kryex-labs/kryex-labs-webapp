"use client";

import { useState } from "react";

/* ═══════════════════════════════════════════════════════════════════════
   Interactive figures for the product pages (styles: app/product.css,
   frame from app/mcp-docs.css).

   Every label is taken from the real products — the Kryex Code renderer
   (prototype/index.html, js/permissions.js) and the Kryex Admin console
   (app/shell.jsx and its pages). Numbers and names inside the console
   miniature are example data and say so ("Demo data"), the same way the
   real console labels its own mock mode.
   ═══════════════════════════════════════════════════════════════════════ */

function Caption({ title, where, children }: { title: string; where: string; children: React.ReactNode }) {
  return (
    <>
      <div className="mx-cap">
        <span className="mx-cap-t">{title}</span>
        <span className="mx-cap-k">{where}</span>
      </div>
      <div className="mx-cap-sub">{children}</div>
    </>
  );
}

/* ─────────────────────────────────────────────────────────────────────
   Kryex Code · the workspace, region by region
   ───────────────────────────────────────────────────────────────────── */

type Region = { id: string; t: string; k: string; d: string };

const REGIONS: Region[] = [
  { id: "top", t: "Title bar", k: "Ctrl K", d: "The session name and the workspace it's working in, a command palette (“Search or run a command…”), and one-click toggles for the terminal and browser panes." },
  { id: "side", t: "Sessions", k: "Ctrl N", d: "Start a new session, filter past ones, and reach Settings and your usage from the account menu." },
  { id: "stream", t: "Transcript", k: "prompt rail", d: "Everything the agent did, turn by turn. A prompt rail marks each turn — hover to preview, click to jump. A live timer and token count run while it works." },
  { id: "composer", t: "Composer", k: "model · context · mode", d: "Describe the task and attach files, folders or images. Pick the model, watch the context meter (with a full breakdown of what's using it), and set the permission mode." },
  { id: "browser", t: "Browser", k: "Ctrl Shift B", d: "A real browser pane with tabs and a URL bar. Preview your local dev server or any page, then send the page to the agent. Your organization's browser policy applies here too." },
  { id: "terminal", t: "Terminal", k: "Ctrl J", d: "Real shells in tabs, right next to the conversation, so you can see exactly what ran." },
  { id: "files", t: "Files", k: "diffs", d: "Every file this session's agent has touched, with diffs, hunk-by-hunk navigation and find-in-file." },
  { id: "plan", t: "Plan", k: "Plan mode", d: "The live plan and checklist. In Plan mode you can comment on it before anything runs." },
  { id: "bg", t: "Background", k: "long jobs", d: "Builds, test suites and dev servers that keep running while the agent carries on." },
  { id: "subagents", t: "Sub-agents", k: "delegate", d: "Work the agent handed to sub-agents, each with its own context and its own tracked budget." },
  { id: "side-chat", t: "Side chat", k: "own model", d: "A separate thread with its own model, for a quick question that shouldn't clutter the main session." },
];

const DOCK = ["browser", "terminal", "files", "plan", "bg", "subagents", "side-chat"];

export function WorkspaceMap() {
  const [sel, setSel] = useState("composer");
  const r = REGIONS.find((x) => x.id === sel)!;
  const R = (id: string, extra = "", lines = 2) => {
    const reg = REGIONS.find((x) => x.id === id)!;
    return (
      <button
        type="button"
        className={`pd-ws-region ${extra} ${sel === id ? "on" : ""}`}
        aria-pressed={sel === id}
        onClick={() => setSel(id)}
      >
        <span>{reg.t}</span>
        {lines > 0 && (
          <span className="pd-ws-lines" aria-hidden="true">
            {Array.from({ length: lines }).map((_, i) => (
              <i key={i} style={{ width: `${90 - i * 22}%` }} />
            ))}
          </span>
        )}
      </button>
    );
  };

  return (
    <figure className="mx-fig">
      <Caption title="The workspace, region by region" where="Kryex Code · desktop">
        Click any part of the window to see what it does.
      </Caption>
      <div className="mx-frame">
        <div className="pd-ws">
          <div className="pd-ws-map">
            <button
              type="button"
              className={`pd-ws-region pd-ws-top ${sel === "top" ? "on" : ""}`}
              aria-pressed={sel === "top"}
              onClick={() => setSel("top")}
            >
              <span>Title bar</span>
              <span>Search or run a command… Ctrl K</span>
            </button>
            {R("side", "pd-ws-side", 5)}
            {R("stream", "pd-ws-stream", 6)}
            {R("composer", "pd-ws-composer", 1)}
            <div className="pd-ws-dock">
              {DOCK.map((id) => (
                <span key={id} style={{ display: "contents" }}>
                  {R(id, "", 0)}
                </span>
              ))}
            </div>
          </div>
          <div className="pd-ws-info" aria-live="polite">
            <div className="pd-ws-info-body" key={r.id}>
              <div className="pd-ws-info-k">{r.k}</div>
              <div className="pd-ws-info-t">{r.t}</div>
              <div className="pd-ws-info-d">{r.d}</div>
            </div>
          </div>
        </div>
      </div>
    </figure>
  );
}

/* ─────────────────────────────────────────────────────────────────────
   Kryex Code · permission modes
   ───────────────────────────────────────────────────────────────────── */

type V = "ask" | "auto" | "plan";
const MODES: { t: string; d: string; warn?: boolean; rows: [string, string, V][] }[] = [
  {
    t: "Manual",
    d: "Ask before every action — allow once, for the session, or deny.",
    rows: [["File edits", "Asks", "ask"], ["Shell commands", "Asks", "ask"], ["Database & MCP calls", "Asks", "ask"]],
  },
  {
    t: "Accept edits",
    d: "Applies file edits on its own, and asks before anything else.",
    rows: [["File edits", "Runs", "auto"], ["Shell commands", "Asks", "ask"], ["Database & MCP calls", "Asks", "ask"]],
  },
  {
    t: "Plan",
    d: "Clarify first, build a step-by-step plan, then follow it.",
    rows: [["Before it starts", "Plan + your sign-off", "plan"], ["File edits", "Asks", "ask"], ["Shell commands", "Asks", "ask"]],
  },
  {
    t: "Auto",
    d: "The agent decides — runs safe, reversible actions and asks for risky ones.",
    rows: [["File edits", "Runs", "auto"], ["Shell commands", "Asks if destructive", "ask"], ["MCP tools", "READ runs · WRITE/ADMIN ask", "ask"]],
  },
  {
    t: "Bypass permissions",
    warn: true,
    d: "Never asks — your explicit choice, confirmed in a dialog first.",
    rows: [["File edits", "Runs", "auto"], ["Shell commands", "Runs, within your admin's shell policy", "auto"], ["Sandbox boundary", "Still enforced", "plan"]],
  },
];

export function ModePicker() {
  const [m, setM] = useState(0);
  const mode = MODES[m];
  return (
    <figure className="mx-fig">
      <Caption title="Five permission modes" where="Composer → mode">
        The mode decides when the agent stops to ask you. Your server-side grants apply in every
        one of them.
      </Caption>
      <div className="mx-frame">
        <div className="pd-modes" role="tablist" aria-label="Permission modes">
          {MODES.map((x, i) => (
            <button
              type="button"
              role="tab"
              aria-selected={i === m}
              key={x.t}
              className={`pd-mode ${i === m ? "on" : ""} ${x.warn ? "warn" : ""}`}
              onClick={() => setM(i)}
            >
              <span className="pd-mode-n">0{i + 1}</span>
              <span className="pd-mode-t">{x.t}</span>
            </button>
          ))}
        </div>
        <div className="pd-mode-body" role="tabpanel" key={mode.t}>
          <div className="pd-mode-desc">{mode.d}</div>
          <div className="pd-mode-rows">
            {mode.rows.map(([k, v, c]) => (
              <div className="pd-mode-row" key={k}>
                <span>{k}</span>
                <span className={`pd-mode-v ${c}`}>{v}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="mx-bar">
          <span className="mx-bar-note">Admins can lock which modes people may use, in Kryex Admin → Kryex Code.</span>
        </div>
      </div>
    </figure>
  );
}

/* ─────────────────────────────────────────────────────────────────────
   Kryex Admin · test a command against the shell policy
   ───────────────────────────────────────────────────────────────────── */

type Verdict = "allow" | "ask" | "block";
/* The console's command categories (Kryex Admin → Kryex Code → Commands),
   each set to Allow, Ask or Block. Settings shown are an example. */
const RULES: { pat: string; cmds: string; re: RegExp; v: Verdict }[] = [
  { pat: "Destructive file deletes", cmds: "rm -rf · del /s · Remove-Item -Recurse", re: /^(rm -rf|del \/s|Remove-Item .*-Recurse)\b/, v: "block" },
  { pat: "Git history rewrites", cmds: "git push --force · git reset --hard · git clean -fdx", re: /^git (push --force|reset --hard|clean -fdx)\b/, v: "ask" },
  { pat: "Disk and system", cmds: "format · mkfs · dd · diskpart · shutdown", re: /^(format|mkfs|dd|diskpart|shutdown)\b/, v: "block" },
];
const CMDS = ["git status", "npm test", "git push --force", "git reset --hard HEAD~3", "rm -rf build/", "shutdown /r"];
const LABEL: Record<Verdict, string> = { allow: "ALLOW", ask: "ASK", block: "BLOCK" };

export function CommandTester() {
  const [cmd, setCmd] = useState(CMDS[2]);
  const hit = RULES.find((r) => r.re.test(cmd));
  const verdict: Verdict = hit ? hit.v : "allow";

  return (
    <figure className="mx-fig">
      <Caption title="Test a command before anyone runs it" where="Kryex Code policy">
        Admins set each command category once — Allow, Ask or Block — and Kryex Code enforces it on
        every device. Pick a command to see what decides it.
      </Caption>
      <div className="mx-frame">
        <div className="pd-ct">
          <div className="pd-ct-cmds" role="radiogroup" aria-label="Commands to test">
            {CMDS.map((c) => (
              <button
                type="button"
                role="radio"
                aria-checked={c === cmd}
                key={c}
                className={`pd-ct-cmd ${c === cmd ? "on" : ""}`}
                onClick={() => setCmd(c)}
              >
                {c}
              </button>
            ))}
          </div>
          <div className="pd-ct-result" key={cmd} aria-live="polite">
            <span className={`pd-ct-verdict ${verdict}`}>{hit ? LABEL[verdict] : "NOT RESTRICTED"}</span>
            <span className="pd-ct-why">
              {hit ? (
                <>In the category <b>{hit.pat}</b>, set to <b>{hit.v === "block" ? "Block" : "Ask"}</b>. This applies in every mode, Bypass included.</>
              ) : (
                <>Not in a restricted category, so the engineer&apos;s permission mode decides whether the agent asks first.</>
              )}
            </span>
          </div>
          <div className="pd-ct-rules" aria-label="Command categories">
            {RULES.map((r) => (
              <div className={`pd-ct-rule ${hit === r ? "hit" : ""}`} key={r.pat}>
                <span><b>{r.pat}</b><br /><code>{r.cmds}</code></span>
                <span className={`pd-ct-verdict ${r.v}`} style={{ padding: "3px 7px", fontSize: 10.5 }}>{LABEL[r.v]}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="mx-bar">
          <span className="mx-bar-note">Example settings. Your admin chooses Allow, Ask or Block for each category.</span>
        </div>
      </div>
    </figure>
  );
}
