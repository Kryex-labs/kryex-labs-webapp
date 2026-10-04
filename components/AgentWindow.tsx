"use client";

import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import * as I from "./Icons";
import { WORKFLOWS, cellsAt, type Cell, type DiffLine, type Workflow } from "./workflows";
import Markdown from "./Markdown";
import { ALL_MODELS, DEFAULT_MODEL, MODES, ModeMenu, ModelMenu, modelIcon } from "./Menus";
import Palette from "./Palette";
import MemoryPane from "./MemoryPane";
import ContextPopover from "./ContextPopover";
import PlanPane from "./PlanPane";

/* ═══════════════════════════════════════════════════════════════════════
   The hero's centerpiece — a working Kryex Code window.

   It has two modes, and they never run at once:

     demo   a scripted session (workflows.ts), started by clicking one of
            the four suggested prompts. Types into the composer, sends,
            then replays real tool calls and governance decisions.

     live   the visitor's own conversation, answered by Mistral through
            /api/chat. The assistant has no workspace here, so anything
            that needs a real repo gets redirected to the desktop app.

   Typing a message of your own switches to live and drops the script.
   ═══════════════════════════════════════════════════════════════════════ */

type Phase = "idle" | "typing" | "running" | "done";
type ChatMsg = { role: "user" | "assistant"; content: string; error?: boolean; streaming?: boolean };

const THINKING = [
  "Reading your question…",
  "Checking the governance model…",
  "Composing an answer…",
];

/* ── Auto mode ─────────────────────────────────────────────────────────
   The window starts playing a random workflow on its own the moment the
   page loads — it never sits there as a static screenshot waiting for a
   click — and keeps cycling forever until a visitor actually does
   something.

   Three delays, each answering a different question:
   AUTO_INITIAL_MS is "how long to wait before the very first auto-play
   ever" — effectively immediate, just enough for the mount to settle,
   because the demo should already feel alive from the first frame.
   AUTO_RESUME_MS is "how long to wait, after a visitor picks something
   themselves, before handing control back to auto mode" — 30s of no
   further activity after either (a) picking a workflow from the Recent
   tab and letting it finish, or (b) opening a New session and not typing
   anything. AUTO_CYCLE_MS is "how long to sit on a just-finished demo
   before showing the next one" once auto mode is already running
   uninterrupted — much shorter, since the point there is just to keep
   feeling alive between one demo and the next.

   The one rule that overrides all three: a visitor's own typed, unsent
   text in the composer, or a real submitted /api/chat conversation, is
   never touched by any of this. `live` (chat.length > 0 || pending)
   covers a genuine LLM reply in progress or already sitting there, and
   the effect below bails before scheduling anything the instant either
   that or a non-empty composer is true — so real content can never be
   timed out or overwritten by auto mode, regardless of how long it sits
   idle. */
const AUTO_INITIAL_MS = 800;
const AUTO_RESUME_MS = 30_000;
const AUTO_CYCLE_MS = 6_000;

export default function AgentWindow() {
  /* demo */
  const [wf, setWf] = useState<Workflow | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [step, setStep] = useState(-1);
  const [typed, setTyped] = useState(0);

  /* live */
  const [chat, setChat] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const [thought, setThought] = useState(0);

  /* Composer chips. The model choice is presentational — Kryex is BYOM, so
     the picker shows the range you can point it at; the demo replies on this
     page are served by one small model either way (see Menus.MODEL_NOTE). */
  const [model, setModel] = useState(DEFAULT_MODEL);
  const [mode, setMode] = useState("manual");
  const [menu, setMenu] = useState<null | "model" | "mode" | "ctx">(null);

  /* Dock + chrome toggles, all real state — every icon that looks
     clickable now does something, rather than sitting there as decoration. */
  const [showTerminal, setShowTerminal] = useState(true);
  const [showBrowser, setShowBrowser] = useState(true);
  const [showMemory, setShowMemory] = useState(false);
  /* Plan pane — opened automatically the moment the run's `plan` cell
     exists (see `planCell` below), the same trigger the Browser pane
     already uses for `wf.url`, not a titlebar toggle like Browser/
     Terminal since there's nothing to show until the agent actually
     calls submit_plan. Closeable per run; `start`/`reset` below put it
     back for the next one. */
  const [planClosed, setPlanClosed] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  /* Below 820px the sidebar leaves normal flow and becomes a drawer —
     closed by default so it doesn't cover the chat on first paint. The
     PanelLeft button is real now, not decoration. */
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [theme, setTheme] = useState<"dark" | "light">("dark");

  /* File viewer — opened from a tool row's diff, not a titlebar toggle
     like Browser/Terminal, since there's nothing to show until a file
     is actually picked. Real state, not scripted: mode genuinely
     switches what's rendered, and edit mode is a real, typable
     textarea (seeded from the diff's own post-edit lines — never
     fabricated content) rather than a decorative button. */
  const [fileViewer, setFileViewer] = useState<{ path: string; diff: DiffLine[] } | null>(null);
  const [fvMode, setFvMode] = useState<"inline" | "side" | "edit">("inline");
  const [fvEditText, setFvEditText] = useState("");

  const openFileViewer = useCallback((path: string, diff: DiffLine[]) => {
    setFileViewer({ path, diff });
    setFvMode("inline");
    setFvEditText(
      diff
        .filter((d) => d.n !== undefined)
        .map((d) => d.t.replace(/^[+\- ] ?/, ""))
        .join("\n"),
    );
  }, []);

  /* The suggestion cards land a beat after the empty state itself, so a
     fresh visitor sees "Start a task" register before the options arrive —
     one thing at a time, not everything at once. `idleGen` bumps on every
     "New session" so returning to idle (not just first REACHING it) replays
     the same two-step reveal — depending on `idle` alone doesn't re-fire an
     effect when idle was already true. */
  const [showSuggest, setShowSuggest] = useState(false);
  const [idleGen, setIdleGen] = useState(0);

  /* True until the first real interaction of any kind — a click, a
     keystroke, a submitted message. Auto mode only ever runs while this
     is true, and once it flips false, only a return to a genuinely
     empty, idle window can flip it back. */
  const [autoMode, setAutoMode] = useState(true);
  const autoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasAutoStartedRef = useRef(false);

  const streamRef = useRef<HTMLDivElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const reduced = useReducedMotion();

  const markInteraction = useCallback(() => {
    if (autoTimerRef.current) {
      clearTimeout(autoTimerRef.current);
      autoTimerRef.current = null;
    }
    setAutoMode(false);
  }, []);

  const live = chat.length > 0 || pending;
  const hasStreamingAssistant = chat.length > 0 && chat[chat.length - 1].role === "assistant" && !!chat[chat.length - 1].streaming;
  /* The user bubble must not appear until the turn is actually SENT — while
     the script is still typing, the composer owns the text and the stream
     stays on the empty state, exactly as the real app behaves. */
  const showStream = live || (!!wf && phase !== "typing");
  const idle = !showStream;

  /* `isAuto` distinguishes auto mode picking a workflow for itself from a
     visitor actually clicking one — same underlying playback either way,
     but only the latter counts as "the visitor took over." */
  const start = useCallback(
    (w: Workflow, isAuto = false) => {
      if (!isAuto) markInteraction();
      setChat([]);
      setInput("");
      setPending(false);
      setWf(w);
      setStep(-1);
      setTyped(0);
      setPlanClosed(false);
      if (reduced) {
        setPhase("done");
        setStep(w.steps.length - 1);
      } else {
        setPhase("typing");
      }
    },
    [reduced, markInteraction],
  );

  const reset = useCallback(() => {
    markInteraction();
    setWf(null);
    setPhase("idle");
    setStep(-1);
    setTyped(0);
    setChat([]);
    setInput("");
    setPending(false);
    setPlanClosed(false);
    setIdleGen((n) => n + 1);
    requestAnimationFrame(() => taRef.current?.focus());
  }, [markInteraction]);

  /* ── auto mode: schedules its own next move, never fires blind ──
     Re-evaluated on every change to the handful of things that decide
     whether it's safe to act: never while the composer has a draft in
     it, never while a live conversation or demo is actually in flight.
     Effect cleanup (React re-running this on any dependency change)
     is what cancels a scheduled auto-play the instant any of those
     stop being true — there's no separate cancellation path to keep in
     sync by hand. */
  useEffect(() => {
    if (reduced) return;
    if (input.trim() || pending || live) return;

    if (autoMode) {
      if (wf && phase !== "done") return; // a demo is actively typing/running
      const delay = hasAutoStartedRef.current ? AUTO_CYCLE_MS : AUTO_INITIAL_MS;
      const lastId = wf?.id;
      const t = setTimeout(() => {
        hasAutoStartedRef.current = true;
        const pool = WORKFLOWS.filter((w) => w.id !== lastId);
        start(pool[Math.floor(Math.random() * pool.length)], true);
      }, delay);
      autoTimerRef.current = t;
      return () => clearTimeout(t);
    }

    // Paused by a real interaction — resume once the window has been
    // sitting idle for 30s with nothing actively playing: either a
    // picked Recent-tab workflow that already finished (wf set, phase
    // "done"), or a New session nobody typed into (wf null). A demo
    // still typing/running is left alone, same guard as the branch above.
    if (wf && phase !== "done") return;
    const t = setTimeout(() => setAutoMode(true), AUTO_RESUME_MS);
    autoTimerRef.current = t;
    return () => clearTimeout(t);
  }, [reduced, autoMode, input, pending, live, wf, phase, start]);

  /* ── demo: typewriter, then send ── */
  useEffect(() => {
    if (phase !== "typing" || !wf) return;
    if (typed >= wf.prompt.length) {
      const t = setTimeout(() => {
        setPhase("running");
        setStep(0);
      }, 420);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => setTyped((n) => n + 1), 26);
    return () => clearTimeout(t);
  }, [phase, typed, wf]);

  /* ── demo: step driver ── */
  useEffect(() => {
    if (phase !== "running" || !wf || step < 0) return;
    if (step >= wf.steps.length - 1) {
      setPhase("done");
      return;
    }
    const t = setTimeout(() => setStep((n) => n + 1), wf.steps[step].ms);
    return () => clearTimeout(t);
  }, [phase, step, wf]);

  /* ── live: rotate the thinking phrase while waiting ── */
  useEffect(() => {
    if (!pending) return;
    setThought(0);
    const t = setInterval(() => setThought((n) => (n + 1) % THINKING.length), 2200);
    return () => clearInterval(t);
  }, [pending]);

  /* Keep the newest cell in view — but only while the visitor was already
     at the bottom. Once they scroll up to reread something, new tokens
     streaming in must NOT yank them back down.

     This does NOT track "did the user scroll" via an onScroll listener —
     that made the decision depend on a DOM scroll event's dispatch timing
     relative to React's commit, which is a real race during fast token
     bursts (confirmed while building this: a scroll fired in the same tick
     as a content update could lose to the auto-scroll effect). Instead it
     compares metrics ACROSS renders: browsers never move `scrollTop` on
     their own when content is appended below the fold, so `el.scrollTop`
     read RIGHT NOW always reflects wherever the visitor (or our own last
     forced scroll) actually left it — it must be read fresh here, never
     cached, or a manual scroll that happens between two effect runs goes
     unnoticed and a stale cached position "confirms" bottom-ness that no
     longer holds (confirmed while building this: caching scrollTop caused
     exactly that self-reinforcing snap-back). Only the content BOUNDS
     (scrollHeight/clientHeight as of the previous update) need to persist,
     so "was near the old bottom" can be judged before this update's new
     height makes that comparison impossible. */
  const lastBounds = useRef({ height: 0, client: 0 });
  useLayoutEffect(() => {
    const el = streamRef.current;
    if (!el) return;
    const { height: prevHeight, client: prevClient } = lastBounds.current;
    const wasAtBottom = prevHeight === 0 || prevHeight - el.scrollTop - prevClient < 72;
    if (wasAtBottom) el.scrollTop = el.scrollHeight;
    lastBounds.current = { height: el.scrollHeight, client: el.clientHeight };
  }, [step, phase, chat, pending]);

  /* Suggestions arrive ~10s after the empty state does, not instantly —
     and every fresh return to idle (idleGen) replays that reveal. */
  useEffect(() => {
    if (!idle) {
      setShowSuggest(false);
      return;
    }
    if (reduced) {
      setShowSuggest(true);
      return;
    }
    setShowSuggest(false);
    const t = setTimeout(() => setShowSuggest(true), 10_000);
    return () => clearTimeout(t);
  }, [idle, reduced, idleGen]);

  /* Read the theme Nav.tsx set on <html>, so the chip-menu and palette can
     reflect and flip the SAME toggle rather than owning a second one. */
  useEffect(() => {
    const read = () =>
      setTheme((document.documentElement.getAttribute("data-theme") as "dark" | "light") || "dark");
    read();
    const obs = new MutationObserver(read);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => obs.disconnect();
  }, []);

  const toggleTheme = useCallback(() => {
    const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    try {
      localStorage.setItem("kryex-theme", next);
    } catch {
      /* private mode — the choice just won't persist */
    }
  }, []);

  /* Ctrl/Cmd+K opens the palette from anywhere on the window. */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  /* ── live: send ── */
  /* Streams /api/chat's newline-delimited `{t}` / `{done}` / `{error}`
     events into the last chat message, token by token. */
  const send = useCallback(async () => {
    const text = input.trim();
    if (!text || pending) return;

    markInteraction();
    /* Typing your own message ends the scripted demo — one session at a time. */
    setWf(null);
    setPhase("idle");
    setStep(-1);

    const next: ChatMsg[] = [...chat, { role: "user", content: text }];
    setChat(next);
    setInput("");
    setPending(true);

    /* Every updater below is a PURE function of (c, args) — "is there already
       a streaming assistant message?" is derived from `c` itself, never from
       an outer mutable flag. React 18 Strict Mode deliberately invokes each
       setState updater twice in dev to catch impure ones; an earlier version
       of this used a closure `let started = false` that flipped on the first
       call, so the SECOND (discarded, but still executed) invocation saw
       `started` already true and appended the token straight onto the user's
       own message instead of creating the assistant one — corrupting the
       committed state. Deriving from `c` makes both invocations agree. */
    const appendToken = (t: string) => {
      setChat((c) => {
        const last = c[c.length - 1];
        if (last?.role === "assistant" && last.streaming) {
          const copy = c.slice();
          copy[copy.length - 1] = { ...last, content: last.content + t };
          return copy;
        }
        return [...c, { role: "assistant", content: t, streaming: true }];
      });
    };
    const finishStreaming = () => {
      setChat((c) => {
        const last = c[c.length - 1];
        if (last?.role !== "assistant" || !last.streaming) return c;
        const copy = c.slice();
        copy[copy.length - 1] = { ...last, streaming: false };
        return copy;
      });
    };
    /* Failure with no tokens yet → a fresh error bubble. Failure mid-stream
       → keep what already rendered rather than replacing a visible partial
       answer with an error card. */
    const fail = (msg: string) => {
      setChat((c) => {
        const last = c[c.length - 1];
        if (last?.role === "assistant" && last.streaming) {
          const copy = c.slice();
          copy[copy.length - 1] = { ...last, streaming: false };
          return copy;
        }
        return [...c, { role: "assistant", content: msg, error: true }];
      });
    };

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: next.filter((m) => !m.error).map(({ role, content }) => ({ role, content })),
        }),
      });

      if (!res.ok || !res.body) {
        const data = await res.json().catch(() => ({}));
        fail(data.error || "Something went wrong reaching the model.");
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });

        const lines = buf.split("\n");
        buf = lines.pop() ?? "";
        for (const raw of lines) {
          const line = raw.trim();
          if (!line) continue;
          let evt: { t?: string; done?: boolean; error?: string };
          try {
            evt = JSON.parse(line);
          } catch {
            continue;
          }
          if (evt.error) {
            fail(evt.error);
            await reader.cancel().catch(() => {});
            return;
          }
          if (evt.t) appendToken(evt.t);
          if (evt.done) finishStreaming();
        }
      }
      /* The connection closed without an explicit {done} — still finalize
         rather than leaving the caret blinking forever. finishStreaming is
         a safe no-op if no assistant message was ever created. */
      finishStreaming();
    } catch {
      fail("Couldn't reach the server. Check your connection and try again.");
    } finally {
      setPending(false);
    }
  }, [input, pending, chat, markInteraction]);

  const onKey = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void send();
    }
  };

  const cells = wf && step >= 0 && phase !== "typing" ? cellsAt(wf, step) : [];
  const status = wf && step >= 0 ? wf.steps[step].status : "";
  const demoRunning = phase === "running" && !live;
  const showPage = !!wf?.url && step >= 2 && !live;
  /* Opens the moment the run's own plan exists — same "the dock reacts to
     what's actually happening" rule showPage above already follows for
     the Browser pane, not a titlebar toggle the visitor has to find. */
  const planCell = !live ? cells.find((c): c is Extract<Cell, { k: "plan" }> => c.k === "plan") : undefined;
  /* The dock itself disappears — not an empty placeholder — the instant
     nothing is docked, the same as the real app (prototype/js/
     prototype.js: `app.classList.toggle('dock-hidden', vis.length === 0)`,
     which simply display:none's the dock and lets the center column's
     own flex:1 reclaim the width). .kx-center is already flex:1, so
     removing <aside> from the layout is the whole fix — no CSS needed. */
  const dockOpen = !!fileViewer || !!(planCell && !planClosed) || showMemory || showBrowser || showTerminal;

  const pct = live ? Math.min(46, chat.length * 4) : wf && step >= 0 ? Math.round(((step + 1) / wf.steps.length) * 46) : 0;
  const tokens = Math.round((pct / 100) * 200);

  const selectedModel = ALL_MODELS.find((m) => m.id === model);
  const modelLabel = selectedModel?.label ?? model;
  const ModelIcon = selectedModel ? modelIcon(selectedModel) : undefined;
  const activeMode = MODES.find((m) => m.id === mode) ?? MODES[0];
  const otherWorkflows = WORKFLOWS.filter((w) => w.id !== wf?.id);

  return (
    <div className={`kx ${sidebarOpen ? "kx-sidebar-open" : ""}`}>
      {/* ═══ Titlebar ═══ */}
      <div className="kx-titlebar">
        <div className="kx-tb-row kx-tb-row-1">
          <div className="kx-tb-left">
            <div className="kx-win-controls" aria-hidden="true">
              <span />
              <span />
              <span />
            </div>
            <button
              type="button"
              className={`kx-icon-btn kx-sidebar-toggle ${sidebarOpen ? "active" : ""}`}
              onClick={() => setSidebarOpen((v) => !v)}
              title="Toggle sidebar"
              aria-pressed={sidebarOpen}
              aria-expanded={sidebarOpen}
            >
              <I.PanelLeft className="ico ico-sm" />
            </button>
            <div className="kx-session-id">
              <span className={`kx-dot ${demoRunning || pending ? "kx-dot-run" : phase === "done" || live ? "kx-dot-ok" : "kx-dot-done"}`} />
              <span className="kx-session-name">{live ? "New chat" : wf ? wf.short : "New session"}</span>
              <span className="kx-ws-badge">
                <span>ledger-api</span>
                <I.ChevronDown className="ico ico-xs kx-chev" />
              </span>
            </div>
          </div>
          <button type="button" className="kx-search-pill" onClick={() => setPaletteOpen(true)}>
            <I.Search className="ico ico-sm" />
            <span>Search or run a command…</span>
            <span className="kx-kbd">Ctrl</span>
            <span className="kx-kbd">K</span>
          </button>
        </div>
        <div className="kx-tb-row kx-tb-row-2">
          <div className="kx-tb-right">
            <button
              type="button"
              className={`kx-icon-btn ${showMemory ? "active" : ""}`}
              onClick={() => setShowMemory((v) => !v)}
              title="Agent memory"
              aria-pressed={showMemory}
            >
              <I.Brain className="ico ico-sm" />
            </button>
            <button
              type="button"
              className="kx-icon-btn"
              onClick={toggleTheme}
              title="Toggle theme"
              aria-pressed={theme === "light"}
            >
              <I.Contrast className="ico ico-sm" />
            </button>
            <button
              type="button"
              className={`kx-icon-btn ${showTerminal ? "active" : ""}`}
              onClick={() => setShowTerminal((v) => !v)}
              title="Terminal"
              aria-pressed={showTerminal}
            >
              <I.Terminal className="ico ico-sm" />
            </button>
            <button
              type="button"
              className={`kx-icon-btn ${showBrowser ? "active" : ""}`}
              onClick={() => setShowBrowser((v) => !v)}
              title="Browser"
              aria-pressed={showBrowser}
            >
              <I.Globe className="ico ico-sm" />
            </button>
            <span className="kx-icon-btn" aria-hidden="true"><I.MoreVert className="ico ico-sm" /></span>
          </div>
        </div>
      </div>

      {/* ═══ Main ═══ */}
      <div className="kx-main">
        {/* Mobile-only scrim behind the sidebar drawer — CSS keeps this
            inert (display:none) above the 820px drawer breakpoint, so it
            never affects the desktop layout where the sidebar is static. */}
        {sidebarOpen && (
          <div className="kx-sidebar-backdrop" onClick={() => setSidebarOpen(false)} aria-hidden="true" />
        )}

        {/* ── Sidebar ── */}
        <nav className="kx-sidebar">
          <div className="kx-sidebar-top">
            <button
              className="kx-new-session"
              onClick={() => {
                reset();
                setSidebarOpen(false);
              }}
              title="Start a new session"
            >
              <I.Plus className="ico ico-sm kx-plus" /> New session
              <span className="kx-kbd">Ctrl</span>
              <span className="kx-kbd">N</span>
            </button>
            <button type="button" className="kx-sidebar-search" onClick={() => setPaletteOpen(true)}>
              <I.Search className="ico ico-sm kx-lens" />
              <span>Filter sessions…</span>
            </button>
          </div>

          <div className="kx-session-scroll">
            {(wf || live) && (
              <div className="kx-sess-group">
                <div className="kx-sess-group-label">
                  {demoRunning || pending ? "Running" : "Done"} <span className="kx-count">1</span>
                </div>
                <div className="kx-sess-item active">
                  <span className={`kx-dot ${demoRunning || pending ? "kx-dot-run" : "kx-dot-ok"}`} />
                  <span className="kx-sess-title">{live ? firstLine(chat) : wf!.short}</span>
                  <span className="kx-sess-meta num">now</span>
                </div>
              </div>
            )}
            {/* Each recent row IS one of the other workflows — clicking it starts
                that session, the same as clicking its suggestion card. */}
            <div className="kx-sess-group">
              <div className="kx-sess-group-label">
                Recent <span className="kx-count">{otherWorkflows.length}</span>
              </div>
              {otherWorkflows.map((w, n) => (
                <button
                  type="button"
                  className="kx-sess-item clickable"
                  key={w.id}
                  onClick={() => {
                    start(w);
                    setSidebarOpen(false);
                  }}
                  title={w.prompt}
                >
                  <span className="kx-dot kx-dot-done" />
                  <span className="kx-sess-title">{w.short}</span>
                  <span className="kx-sess-meta num">{["24m", "2h", "5h", "1d", "3d", "4d"][n]}</span>
                </button>
              ))}
            </div>
          </div>

          <hr className="kx-hr" />
          <div className="kx-account">
            <span className="kx-avatar">DK</span>
            <span>
              <div className="kx-acc-name">Deepak K</div>
              <div className="kx-acc-tier">Enterprise · self-hosted</div>
            </span>
            <I.ChevronDown className="ico ico-xs kx-chev" />
          </div>
        </nav>

        {/* ── Center ── */}
        <section className="kx-center">
          <div className="kx-stream" ref={streamRef}>
            {!showStream ? (
              <div className="kx-empty">
                <div className="kx-empty-glyph"><I.Code className="ico" /></div>
                <h3>Start a task</h3>
                <p>
                  Describe what you want done — the agent reads, edits, and runs commands in
                  your workspace, with approval on anything risky.
                </p>
                {showSuggest && (
                  <>
                    <div className="kx-suggest kx-enter">
                      {WORKFLOWS.map((w) => (
                        <button
                          className="kx-suggest-card"
                          key={w.id}
                          onClick={() => start(w)}
                          disabled={phase === "typing"}
                        >
                          <span className="kx-suggest-cat">{w.category}</span>
                          <span className="kx-suggest-text">{w.prompt}</span>
                          <I.ArrowRight className="ico ico-xs kx-suggest-go" />
                        </button>
                      ))}
                    </div>
                    <p className="kx-empty-or kx-enter">or ask anything in the composer below</p>
                  </>
                )}
              </div>
            ) : live ? (
              /* ── the visitor's own conversation ── */
              <div className="kx-stream-inner">
                {chat.map((m, n) =>
                  m.role === "user" ? (
                    <div className="kx-cell-user kx-enter" key={n}>
                      <div className="kx-bubble">{m.content}</div>
                    </div>
                  ) : (
                    <div className="kx-cell-assistant" key={n}>
                      {m.error ? (
                        <div className="kx-err-card kx-enter">
                          <div className="kx-err-head">
                            <I.Alert className="ico ico-sm kx-err-ico" />
                            <span className="kx-err-summary">{m.content}</span>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="kx-enter">
                            <Markdown text={m.content} />
                            {m.streaming && <span className="kx-stream-caret" aria-hidden="true" />}
                          </div>
                          {!m.streaming && (
                            <div className="kx-turn-meta">
                              <I.Spark className="ico ico-sm ico-fill kx-spark" />
                              <span>{modelLabel}</span>
                              <span className="kx-sep">·</span>
                              <span>no workspace attached</span>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  ),
                )}
                {pending && !hasStreamingAssistant && (
                  <div className="kx-cell-assistant">
                    <div className="kx-turn-meta thinking">
                      <I.Spark className="ico ico-sm ico-fill kx-spark" />
                      <span className="kx-think-phrase" key={thought}>{THINKING[thought]}</span>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              /* ── the scripted session ── */
              <div className="kx-stream-inner">
                <div className="kx-cell-user kx-enter">
                  <div className="kx-bubble">{wf!.prompt}</div>
                </div>
                <div className="kx-cell-assistant">
                  {cells.map((c, n) => (
                    <Fragment key={n}>{renderCell(c, openFileViewer, reduced)}</Fragment>
                  ))}
                  {demoRunning && (
                    <div className="kx-turn-meta thinking">
                      <I.Spark className="ico ico-sm ico-fill kx-spark" />
                      <span className="num">{tokens}k tokens</span>
                      <span className="kx-sep">·</span>
                      <span className="kx-think-phrase" key={status}>{status}</span>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* ── Composer — a real input, except while the script types ── */}
          <div className="kx-composer-wrap">
            {phase === "done" && !live && (
              <div className="kx-another">
                <span className="kx-another-label">Try another</span>
                {WORKFLOWS.filter((w) => w.id !== wf?.id).map((w) => (
                  <button className="kx-another-pill" key={w.id} onClick={() => start(w)}>
                    {w.short}
                  </button>
                ))}
              </div>
            )}
            <div className={`kx-composer ${phase === "typing" ? "focused" : ""}`}>
              <div className="kx-composer-input-row">
                {phase === "typing" && wf ? (
                  <div className="kx-composer-text">
                    {wf.prompt.slice(0, typed)}
                    <span className="kx-caret" />
                  </div>
                ) : (
                  <textarea
                    ref={taRef}
                    className="kx-composer-ta"
                    rows={1}
                    value={input}
                    placeholder="Ask anything, or describe a task…"
                    onChange={(e) => {
                      if (e.target.value.trim()) markInteraction();
                      setInput(e.target.value);
                    }}
                    onKeyDown={onKey}
                    disabled={pending}
                    aria-label="Message Kryex"
                  />
                )}
                <button
                  className={`kx-send-btn ${!input.trim() || pending ? "idle" : ""}`}
                  onClick={() => void send()}
                  disabled={!input.trim() || pending || phase === "typing"}
                  aria-label="Send message"
                >
                  <I.Send className="ico ico-sm ico-fill" />
                </button>
              </div>
            </div>
            <div className="kx-composer-bar">
              <span className="kx-chip"><I.Paperclip className="ico ico-sm" /></span>

              <div className="kx-chip-wrap">
                <button
                  type="button"
                  className={`kx-chip pick ${menu === "model" ? "open" : ""}`}
                  onClick={() => setMenu((m) => (m === "model" ? null : "model"))}
                  aria-haspopup="menu"
                  aria-expanded={menu === "model"}
                >
                  {ModelIcon && <ModelIcon className="kx-chip-model-ico" />}
                  <span className="kx-chip-text">{modelLabel}</span> <I.ChevronDown className="ico ico-xs" />
                </button>
                <ModelMenu
                  open={menu === "model"}
                  current={model}
                  onPick={setModel}
                  onClose={() => setMenu(null)}
                />
              </div>

              <span className="kx-spacer" />
              <div className="kx-chip-wrap">
                <button
                  type="button"
                  className={`kx-chip pick muted ${menu === "ctx" ? "open" : ""}`}
                  onClick={() => setMenu((m) => (m === "ctx" ? null : "ctx"))}
                  aria-haspopup="dialog"
                  aria-expanded={menu === "ctx"}
                >
                  <span className={`kx-meter ${pct > 28 ? "lvl-mid" : ""}`}>
                    <i style={{ width: `${pct}%` }} />
                  </span>
                  {tokens}k / 200k
                </button>
                <ContextPopover open={menu === "ctx"} onClose={() => setMenu(null)} pct={pct} tokens={tokens} />
              </div>
              <span className="kx-spacer" />

              <div className="kx-chip-wrap">
                <button
                  type="button"
                  className={`kx-chip pick mode ${menu === "mode" ? "open" : ""}`}
                  data-mode={mode}
                  onClick={() => setMenu((m) => (m === "mode" ? null : "mode"))}
                  aria-haspopup="menu"
                  aria-expanded={menu === "mode"}
                >
                  <span className="kx-mode-ico">{activeMode.icon}</span>
                  <span className="kx-chip-text">{activeMode.label}</span>
                  <I.ChevronDown className="ico ico-xs kx-mode-chev" />
                </button>
                <ModeMenu
                  open={menu === "mode"}
                  current={mode}
                  onPick={setMode}
                  onClose={() => setMenu(null)}
                />
              </div>
            </div>
          </div>
        </section>

        {/* ── Dock — not rendered at all while nothing is docked, so the
            center column's own flex:1 reclaims the width immediately. ── */}
        {dockOpen && (
        <aside className="kx-dock">
          {fileViewer && (
            <div className="kx-pane kx-pane-fileviewer">
              <div className="kx-pane-head">
                <span className="kx-pane-title"><I.Code className="ico ico-sm" /> File Viewer</span>
                <span className="kx-fv-path" title={fileViewer.path}>{fileViewer.path}</span>
                <span className="kx-spacer" />
                <button type="button" className="kx-icon-btn" onClick={() => setFileViewer(null)} title="Close">
                  <I.X className="ico ico-sm" />
                </button>
              </div>
              <div className="kx-fv-toolbar">
                <div className="kx-fv-modes">
                  <button
                    type="button"
                    className={`kx-fv-mode-btn ${fvMode === "inline" ? "active" : ""}`}
                    onClick={() => setFvMode("inline")}
                  >
                    Inline
                  </button>
                  <button
                    type="button"
                    className={`kx-fv-mode-btn ${fvMode === "side" ? "active" : ""}`}
                    onClick={() => setFvMode("side")}
                  >
                    Side by side
                  </button>
                  <button
                    type="button"
                    className={`kx-fv-mode-btn ${fvMode === "edit" ? "active" : ""}`}
                    onClick={() => setFvMode("edit")}
                  >
                    <I.Pencil className="ico ico-xs" /> Edit
                  </button>
                </div>
              </div>
              <div className="kx-fv-body">
                {fvMode === "inline" && (
                  <div className="kx-tdiff kx-fv-inline">
                    {fileViewer.diff.map((d, n) => (
                      <div className={`kx-tdiff-line ${d.k ?? ""}`} key={n}>
                        <span className="kx-tdiff-num">{d.o ?? ""}</span>
                        <span className="kx-tdiff-num">{d.n ?? ""}</span>
                        <span className="kx-tdiff-content">{d.t}</span>
                      </div>
                    ))}
                  </div>
                )}
                {fvMode === "side" && (
                  <div className="kx-fv-side">
                    <div className="kx-fv-side-col">
                      <div className="kx-fv-side-label">Before</div>
                      {fileViewer.diff
                        .filter((d) => d.k !== "add")
                        .map((d, n) => (
                          <div className={`kx-tdiff-line ${d.k ?? ""}`} key={n}>
                            <span className="kx-tdiff-num">{d.o ?? ""}</span>
                            <span className="kx-tdiff-content">{d.t}</span>
                          </div>
                        ))}
                    </div>
                    <div className="kx-fv-side-col">
                      <div className="kx-fv-side-label">After</div>
                      {fileViewer.diff
                        .filter((d) => d.k !== "del")
                        .map((d, n) => (
                          <div className={`kx-tdiff-line ${d.k ?? ""}`} key={n}>
                            <span className="kx-tdiff-num">{d.n ?? ""}</span>
                            <span className="kx-tdiff-content">{d.t}</span>
                          </div>
                        ))}
                    </div>
                  </div>
                )}
                {fvMode === "edit" && (
                  <textarea
                    className="kx-fv-editor"
                    value={fvEditText}
                    onChange={(e) => setFvEditText(e.target.value)}
                    spellCheck={false}
                  />
                )}
              </div>
            </div>
          )}

          {planCell && !planClosed && <PlanPane plan={planCell} onClose={() => setPlanClosed(true)} />}
          {showMemory && <MemoryPane active={showStream} />}
          {showBrowser && <div className="kx-pane kx-pane-browser">
            <div className="kx-pane-head">
              <span className="kx-pane-title"><I.Globe className="ico ico-sm" /> Browser</span>
              <span className="kx-spacer" />
              <span className="kx-icon-btn"><I.Expand className="ico ico-sm" /></span>
              <button type="button" className="kx-icon-btn" onClick={() => setShowBrowser(false)} title="Close">
                <I.X className="ico ico-sm" />
              </button>
            </div>
            <div className="kx-pane-body">
              <div className="kx-browser-nav">
                <span className="kx-icon-btn"><I.ArrowLeft className="ico ico-sm" /></span>
                <span className="kx-icon-btn"><I.ArrowRight className="ico ico-sm" /></span>
                <span className="kx-icon-btn"><I.Refresh className="ico ico-sm" /></span>
                <div className="kx-url-bar">
                  <I.Lock className="ico ico-xs" style={{ color: showPage ? "var(--ok)" : "var(--text-4)" }} />
                  <span className={`kx-url-input ${!showPage ? "empty" : ""}`}>
                    {showPage ? wf!.url : "Enter a URL — localhost or http(s)://…"}
                  </span>
                </div>
                <span className="kx-browser-tools">
                  <span className="kx-icon-btn" title="Edit page"><I.Pencil className="ico ico-xs" /></span>
                  <span className="kx-icon-btn" title="Bookmark"><I.Flag className="ico ico-xs" /></span>
                  <span className="kx-icon-btn kx-accent" title="Send page to agent">
                    <I.Spark className="ico ico-sm ico-fill" />
                  </span>
                </span>
              </div>
              <div className="kx-browser-view">
                {showPage ? (
                  <BrowserPage wf={wf!} />
                ) : (
                  <div className="kx-browser-empty">
                    <span className="kx-glow"><I.Globe className="ico" style={{ width: 18, height: 18 }} /></span>
                    <div className="kx-big">Kryex Browser</div>
                    <div className="kx-sub">
                      Point this at a local dev server or any URL. The agent can read this
                      page once you send it over.
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>}

          {showTerminal && <div className="kx-pane kx-pane-terminal">
            <div className="kx-pane-head">
              <span className="kx-pane-title"><I.Terminal className="ico ico-sm" /> Terminal</span>
              <span className="kx-spacer" />
              <span className="kx-icon-btn"><I.Expand className="ico ico-sm" /></span>
              <button type="button" className="kx-icon-btn" onClick={() => setShowTerminal(false)} title="Close">
                <I.X className="ico ico-sm" />
              </button>
            </div>
            <div className="kx-pane-body">
              <div className="kx-term">
                {wf && !live ? (
                  wf.term
                    .filter((l) => step >= l.at)
                    .map((l, n) => (
                      <div key={n} className={l.tone ? `kx-t-${l.tone}` : undefined}>
                        {l.line}
                      </div>
                    ))
                ) : (
                  <div className="kx-t-dim">ledger-api $</div>
                )}
              </div>
            </div>
          </div>}
        </aside>
        )}
      </div>

      <Palette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onNewSession={reset}
        onToggleTerminal={() => setShowTerminal((v) => !v)}
        onToggleBrowser={() => setShowBrowser((v) => !v)}
        onToggleTheme={toggleTheme}
        onSwitchModel={() => setMenu("model")}
        onPickWorkflow={start}
      />
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════════
   Cell renderers
   ═══════════════════════════════════════════════════════════════════════ */

export function renderCell(c: Cell, onOpenFile: (path: string, diff: DiffLine[]) => void, reduced: boolean) {
  switch (c.k) {
    case "tools": {
      const diffTarget = c.diff && (c.rows.find(([v]) => v === "Edit")?.[1] ?? c.rows[0]?.[1]);
      return (
        <div className={`kx-tool-group kx-enter ${c.open ? "open" : ""}`}>
          <div className={`kx-tool-group-head ${c.isRunning ? "running" : ""}`}>
            <span className="kx-summary">{c.isRunning ? c.running : c.done}</span>
            {!c.isRunning && <span className="kx-count num">{c.count}</span>}
            <I.ChevronRight className="ico ico-xs kx-chev" />
          </div>
          {c.open && (
            <div className="kx-tool-group-body">
              {c.rows.map(([v, t, s]) => (
                <div className="kx-tool-row" key={t}>
                  <div className="kx-trow-head">
                    <span className="kx-t-verb">{v}</span>
                    <span className="kx-t-target">{t}</span>
                    <span className="kx-fill" />
                    <span className={`kx-t-stat ${s === "applied" || s.includes("OK") || s === "present" ? "ok" : ""}`}>{s}</span>
                    <I.ChevronRight className="ico ico-xs kx-chev" />
                  </div>
                </div>
              ))}
              {c.diff && (
                <>
                  {/* Staggered per-line so a patch reads as being written,
                      not pasted in whole — the "the agent is actually
                      writing this" beat the demo was missing. */}
                  <div className="kx-tdiff">
                    {c.diff.map((d, n) => (
                      <div
                        className={`kx-tdiff-line ${d.k ?? ""} ${reduced ? "" : "kx-enter"}`}
                        key={n}
                        style={reduced ? undefined : { animationDelay: `${n * 55}ms` }}
                      >
                        <span className="kx-tdiff-num">{d.o ?? ""}</span>
                        <span className="kx-tdiff-num">{d.n ?? ""}</span>
                        <span className="kx-tdiff-content">{d.t}</span>
                      </div>
                    ))}
                  </div>
                  {diffTarget && (
                    <button
                      type="button"
                      className="kx-tdiff-open"
                      onClick={() => onOpenFile(diffTarget, c.diff!)}
                    >
                      <I.Expand className="ico ico-xs" /> Open in file viewer
                    </button>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      );
    }

    case "md":
      return (
        <div className="kx-enter">
          <Markdown text={c.text} />
        </div>
      );

    case "todo":
      return (
        <div className="kx-todo kx-enter">
          <div className="kx-todo-head">
            <I.List className="ico ico-sm" /> Plan · {Math.max(0, c.done)}/{c.items.length}
          </div>
          {/* Staggered so the plan reads as being drafted item by item —
              the "the agent is actually planning" beat the demo was
              missing, not a fully-formed list appearing all at once. */}
          {c.items.map((t, n) => {
            const state = n < c.done ? "done" : n === c.done ? "now" : "";
            return (
              <div
                className={`kx-todo-item ${state} ${reduced ? "" : "kx-enter"}`}
                key={t}
                style={reduced ? undefined : { animationDelay: `${n * 90}ms` }}
              >
                <span className="kx-box">
                  {state === "done" && <I.Check className="ico" style={{ width: 9, height: 9, strokeWidth: 3 }} />}
                </span>
                {t}
              </div>
            );
          })}
        </div>
      );

    case "approval": {
      const approved = c.state === "approved";
      return (
        <div className={`kx-approval ${approved ? "resolved approved" : ""}`}>
          {approved ? (
            <div className="kx-approval-head">
              <I.Check className="ico ico-sm kx-res-icon" />
              {`Allowed once — ${c.tool} · ${c.okNote ?? "ran clean"}`}
            </div>
          ) : (
            <>
              <div className="kx-approval-head">
                <div className="kx-approval-title">Allow Kryex to run this command?</div>
                <div className="kx-approval-reason">Manual mode asks before every action — {c.tool}</div>
              </div>
              <div className="kx-approval-body">
                <code className="kx-cmd">{c.cmd}</code>
              </div>
              <div className="kx-approval-actions">
                <div className="kx-approval-group">
                  <span className="kx-approval-btn">Deny<span className="kx-approval-kbd">Esc</span></span>
                  <span className="kx-approval-btn"><I.Pencil className="ico ico-xs" /> Revise</span>
                </div>
                <div className="kx-approval-group">
                  <span className="kx-approval-btn">Allow for session<span className="kx-approval-kbd">⇧⏎</span></span>
                  <span className="kx-approval-btn primary">
                    Allow once<span className="kx-approval-kbd on-primary">⏎</span>
                  </span>
                </div>
              </div>
            </>
          )}
        </div>
      );
    }

    /* The execution boundary. Not "this is production" — the call simply
       exceeds the caller's grant, so the gateway refuses it and the agent
       offers to request the level it's missing. */
    case "blocked": {
      const requested = c.state === "requested";
      return (
        <div className="kx-err-card kx-enter">
          <div className="kx-err-head">
            <I.Lock className="ico ico-sm kx-err-ico" />
            <span className="kx-err-summary">Blocked — {c.tool}</span>
            <span className="kx-caps">
              <span className="kx-cap have">{c.have}</span>
              <I.ArrowRight className="ico ico-xs" />
              <span className="kx-cap need">{c.need}</span>
            </span>
          </div>
          <div className="kx-err-hint">
            Your grant on <strong>{c.conn}</strong> is <strong>{c.have}</strong>. {c.reason}
            <span className="kx-err-audit">
              <I.Shield className="ico ico-xs" /> Denied server-side before execution · written to the audit log
            </span>
          </div>
          <div className="kx-err-actions">
            {requested ? (
              <span className="kx-requested">
                <I.Check className="ico ico-xs" /> Requested · {c.need} — sent to platform-admins · approval #4021
              </span>
            ) : (
              <>
                <span className="kx-approval-btn primary">Request {c.need} access</span>
                <span className="kx-approval-btn">Not now</span>
              </>
            )}
          </div>
        </div>
      );
    }

    case "meta":
      return (
        <div className="kx-turn-meta kx-enter">
          <I.Spark className="ico ico-sm ico-fill kx-spark" />
          <span className="num">Done · {c.time}</span>
          <span className="kx-sep">·</span>
          <span className="num">{c.tokens} tokens</span>
          {c.note && (
            <>
              <span className="kx-sep">·</span>
              <span>{c.note}</span>
            </>
          )}
        </div>
      );

    /* No stream rendering of its own — it only feeds the Plan dock pane
       (see the `planCell` lookup in AgentWindow, and PlanPane.tsx). The
       compact "Used 1 tool · submit_plan" row visitors see right before
       it is an ordinary `tools` cell, same as any other tool call. */
    case "plan":
      return null;
  }
}

function BrowserPage({ wf }: { wf: Workflow }) {
  if (wf.id === "data") {
    return (
      <div className="kx-page kx-enter">
        <div className="kx-page-h">
          <span>Customer 8842</span>
          <span className="kx-page-pill">read-only</span>
        </div>
        {[
          ["name", "Nordwind Handels GmbH", false],
          ["billing_city", "Berlin", false],
          ["tax_region", "EU-FR", true],
          ["updated_at", "2026-03-14", false],
        ].map(([k, v, bad]) => (
          <div className="kx-rec-row" key={k as string}>
            <span className="kx-rec-k">{k}</span>
            <span className={`kx-rec-v ${bad ? "bad" : ""}`}>{v}</span>
          </div>
        ))}
      </div>
    );
  }
  if (wf.id === "feature") {
    return (
      <div className="kx-page kx-enter">
        <div className="kx-page-h">
          <span>Sign in</span>
          <span className="kx-page-pill">200 OK</span>
        </div>
        <div className="kx-sso">
          <I.Server className="ico ico-xs" /> Sign in with Microsoft
        </div>
        <div className="kx-page-divider">or</div>
        <div className="kx-field">work email</div>
        <div className="kx-field">password</div>
      </div>
    );
  }
  if (wf.id === "security") {
    return (
      <div className="kx-page kx-enter">
        <div className="kx-page-h">
          <span>Route diagnostics</span>
          <span className="kx-page-pill">214 routes</span>
        </div>
        {[
          ["/reports/consolidated", "ReportsRead"],
          ["/invoices/search", "InvoicesRead"],
          ["/exports/bulk", "ExportsWrite"],
          ["/health/ready", "internal"],
        ].map(([r, p]) => (
          <div className="kx-page-row" key={r}>
            <span>{r}</span>
            <span className="kx-b" />
            <span className="kx-amt">{p}</span>
          </div>
        ))}
      </div>
    );
  }
  return (
    <div className="kx-page kx-enter">
      <div className="kx-page-h">
        <span>ledger-api · errors</span>
        <span className="kx-page-pill danger">500 × 1,284</span>
      </div>
      <div className="kx-spark-chart">
        {[14, 22, 9, 31, 18, 44, 27, 52, 20, 38, 12, 47].map((h, n) => (
          <span key={n} style={{ height: `${h}%` }} />
        ))}
      </div>
      {[
        ["InvoiceExportJob", "NullReference"],
        ["ExportsController", "500"],
        ["RetryWrapper", "swallowed"],
      ].map(([r, p]) => (
        <div className="kx-page-row" key={r}>
          <span>{r}</span>
          <span className="kx-b" />
          <span className="kx-amt">{p}</span>
        </div>
      ))}
    </div>
  );
}

function firstLine(chat: ChatMsg[]) {
  const first = chat.find((m) => m.role === "user")?.content ?? "New chat";
  return first.length > 34 ? first.slice(0, 34) + "…" : first;
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const on = () => setReduced(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return reduced;
}
