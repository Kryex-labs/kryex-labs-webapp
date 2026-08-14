"use client";

import { useEffect, useRef, useState } from "react";
import * as I from "./Icons";
import Markdown from "./Markdown";

/* ═══════════════════════════════════════════════════════════════════════
   Ask Assistant — every non-home page gets one (per instruction: home
   already has the full interactive product demo, it doesn't need a
   second chat surface).

   The hard requirement this was built against: nothing about the page is
   preloaded into the assistant's context or system prompt. The panel
   extracts the page's own rendered text at the moment a question is
   asked (from #page-content, which every page wraps its real content
   in) and sends it alongside the question — but /api/assistant does NOT
   put that text in the prompt up front. The model only sees it if it
   actually calls the `read_current_page` tool, which the system prompt
   tells it to do. What you get back is genuine tool use, not a content
   dump wearing a chat UI.

   REVISED (2026-08-08): three fixes to the first pass, all per direct
   feedback —
   1. The bar moved from a bottom-right floating pill to a top-center
      one, matching the Claude Docs reference exactly.
   2. The panel no longer overlays the page (no scrim, no covering
      content). Opening it toggles a class on <body> that gives the page
      a `margin-right` equal to the panel's width, so Nav/main/Footer
      genuinely reflow into the narrower remaining space — the same
      "push, don't cover" behavior real docs sites use. Only on wide
      viewports; below 640px there's no room to push, so the panel keeps
      the full-screen overlay behavior there (see site.css media query).
   3. The panel now only closes on the X button — Escape and click-away
      were removed. Once open, it stays open until the visitor explicitly
      dismisses it, even across multiple questions.

   Also: real token-by-token streaming (see /api/assistant's rewrite) and
   a visible "reading this page…" status between the tool-call decision
   and the streamed answer, not just a single blob that appears at once.
   ═══════════════════════════════════════════════════════════════════════ */

type Turn = { role: "user" | "assistant"; content: string; readPage?: boolean; readLabel?: string | null };

type NdjsonEvent = {
  t?: string;
  phase?: string;
  label?: string | null;
  done?: boolean;
  readPage?: boolean;
  readLabel?: string | null;
  error?: string;
};

export type DocsPageRef = { slug: string; title: string };

const MIN_PANEL_W = 320;
const DEFAULT_PANEL_W = 420;
const PANEL_W_KEY = "kryex-ask-panel-w";

export default function AskAssistant({ pageLabel, docsPages }: { pageLabel: string; docsPages?: DocsPageRef[] }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [busy, setBusy] = useState(false);
  const [phase, setPhase] = useState<"asking" | "reading" | "answering" | null>(null);
  const [readingLabel, setReadingLabel] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [panelWidth, setPanelWidth] = useState(DEFAULT_PANEL_W);
  const [resizing, setResizing] = useState(false);
  const barInputRef = useRef<HTMLInputElement>(null);
  const panelInputRef = useRef<HTMLInputElement>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ startX: number; startWidth: number } | null>(null);

  /* Remembered across visits — a user who drags it wider once shouldn't
     have to redo that every time they open a page. */
  useEffect(() => {
    try {
      const saved = Number(localStorage.getItem(PANEL_W_KEY));
      if (saved && saved >= MIN_PANEL_W) setPanelWidth(Math.min(saved, window.innerWidth * 0.8));
    } catch {
      /* private mode — just use the default */
    }
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "i") {
        e.preventDefault();
        if (open) panelInputRef.current?.focus();
        else barInputRef.current?.focus();
      }
      /* Deliberately no Escape-to-close here — the panel only closes via
         the X button, per instruction. */
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  /* Push, don't cover: toggling this class is what makes the rest of the
     page (Nav/main/Footer, all body children) reflow into the narrower
     remaining width instead of the panel floating on top of them. Width
     itself lives on a CSS custom property so the panel and the body-push
     margin always agree — one source of truth, live-updated while
     dragging the resize handle below. */
  useEffect(() => {
    document.documentElement.style.setProperty("--ask-panel-w", `${panelWidth}px`);
  }, [panelWidth]);

  useEffect(() => {
    document.body.classList.toggle("ask-open", open);
    return () => document.body.classList.remove("ask-open");
  }, [open]);

  useEffect(() => {
    document.body.classList.toggle("ask-resizing", resizing);
  }, [resizing]);

  /* Resize — drag the handle on the panel's left edge. Direct 1:1
     pointer tracking with no transition mid-drag (that's what
     `.resizing` on the panel suspends) so the edge stays glued to the
     cursor instead of lagging behind it; the width-change transition
     only comes back once the drag ends. */
  const startResize = (e: React.PointerEvent) => {
    e.preventDefault();
    dragRef.current = { startX: e.clientX, startWidth: panelWidth };
    setResizing(true);
    const onMove = (ev: PointerEvent) => {
      if (!dragRef.current) return;
      const delta = dragRef.current.startX - ev.clientX;
      const max = Math.min(window.innerWidth * 0.7, 860);
      const next = Math.max(MIN_PANEL_W, Math.min(max, dragRef.current.startWidth + delta));
      setPanelWidth(next);
    };
    const onUp = () => {
      dragRef.current = null;
      setResizing(false);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      setPanelWidth((w) => {
        try {
          localStorage.setItem(PANEL_W_KEY, String(w));
        } catch {
          /* private mode — nothing to persist */
        }
        return w;
      });
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [turns, busy]);

  const ask = async (question: string) => {
    const q = question.trim();
    if (!q || busy) return;
    setError(null);
    setOpen(true);
    setValue("");
    const nextTurns: Turn[] = [...turns, { role: "user", content: q }, { role: "assistant", content: "" }];
    setTurns(nextTurns);
    setBusy(true);
    setPhase("asking");
    setReadingLabel(null);

    const pageContent = document.getElementById("page-content")?.innerText ?? "";
    const assistantIndex = nextTurns.length - 1;
    let readPage = false;
    let readLabel: string | null = null;

    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: q,
          pageContent,
          pageLabel,
          docsPages: docsPages ?? [],
          history: nextTurns.slice(0, -2).filter((t) => t.content.trim()),
        }),
      });

      if (!res.ok || !res.body) {
        const json = await res.json().catch(() => null);
        setError(json?.error || "Something went wrong.");
        setTurns((t) => t.slice(0, -1));
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";

      while (true) {
        const { done, value: chunk } = await reader.read();
        if (done) break;
        buf += decoder.decode(chunk, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          let evt: NdjsonEvent;
          try {
            evt = JSON.parse(line);
          } catch {
            continue;
          }
          if (evt.error) {
            setError(evt.error);
            /* An empty-content assistant turn left in history would get
               replayed on the next question and rejected by the model
               provider ("assistant message must have content or
               tool_calls") — drop it here rather than only in the
               non-2xx branch below, since a stream can fail mid-flight
               after the HTTP response already started with 200. */
            setTurns((t) => (t[assistantIndex]?.content ? t : t.slice(0, -1)));
          } else if (evt.phase === "reading") {
            setPhase("reading");
            readPage = true;
            readLabel = evt.label ?? null;
            setReadingLabel(readLabel);
          } else if (typeof evt.t === "string") {
            setPhase("answering");
            setTurns((t) => {
              const copy = [...t];
              copy[assistantIndex] = { ...copy[assistantIndex], content: copy[assistantIndex].content + evt.t };
              return copy;
            });
          } else if (evt.done) {
            setTurns((t) => {
              const copy = [...t];
              copy[assistantIndex] = {
                ...copy[assistantIndex],
                readPage: !!evt.readPage || readPage,
                readLabel: evt.readLabel ?? readLabel,
              };
              return copy;
            });
          }
        }
      }
    } catch {
      setError("Couldn't reach the assistant. Check your connection and try again.");
      setTurns((t) => t.slice(0, -1));
    } finally {
      setBusy(false);
      setPhase(null);
    }
  };

  return (
    <>
      <form
        className={`ask-bar ${open ? "hidden" : ""}`}
        onSubmit={(e) => {
          e.preventDefault();
          ask(value);
        }}
      >
        <I.Spark className="ico" />
        <input
          ref={barInputRef}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Ask a question…"
          aria-label="Ask the Kryex assistant about this page"
          spellCheck={false}
          autoComplete="off"
        />
        <span className="ask-bar-kbd">
          <span className="kx-kbd">Ctrl</span>
          <span className="kx-kbd">I</span>
        </span>
      </form>

      <div
        className={`ask-panel ${open ? "open" : ""} ${resizing ? "resizing" : ""}`}
        role="dialog"
        aria-label="Assistant"
        aria-hidden={!open}
      >
        <div
          className="ask-resize-handle"
          onPointerDown={startResize}
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize assistant panel"
          title="Drag to resize"
        >
          <span className="ask-resize-grip" />
        </div>
        <div className="ask-panel-head">
          <span className="ask-panel-title">
            <I.Spark className="ico ico-sm" />
            Assistant
          </span>
          <div className="ask-panel-head-actions">
            {turns.length > 0 && (
              <button
                type="button"
                className="kx-icon-btn"
                title="Clear conversation"
                onClick={() => {
                  setTurns([]);
                  setError(null);
                }}
              >
                <I.Refresh className="ico ico-sm" />
              </button>
            )}
            <button type="button" className="kx-icon-btn" title="Close" onClick={() => setOpen(false)}>
              <I.X className="ico ico-sm" />
            </button>
          </div>
        </div>

        <div className="ask-panel-log" ref={logRef}>
          {turns.length === 0 && !busy && (
            <div className="ask-panel-empty">
              <I.Spark className="ico" />
              <p>
                Ask about the <strong>{pageLabel}</strong> page — I&apos;ll read what&apos;s actually here before
                answering.
              </p>
            </div>
          )}
          {turns.map((t, i) => {
            const isStreamingAssistant = busy && i === turns.length - 1 && t.role === "assistant";
            return (
              <div className={`ask-turn ${t.role}`} key={i}>
                {t.role === "user" ? (
                  <div className="ask-bubble-user">{t.content}</div>
                ) : (
                  <div className="ask-bubble-assistant">
                    {t.readPage && !isStreamingAssistant && (
                      <span className="ask-provenance">
                        <I.Search className="ico ico-xs" />
                        Read the {t.readLabel ?? pageLabel} page
                      </span>
                    )}
                    {isStreamingAssistant && phase === "asking" && (
                      <span className="ask-thinking">
                        <span className="ask-dot" />
                        <span className="ask-dot" />
                        <span className="ask-dot" />
                        Thinking…
                      </span>
                    )}
                    {isStreamingAssistant && phase === "reading" && (
                      <span className="ask-thinking">
                        <span className="ask-dot" />
                        <span className="ask-dot" />
                        <span className="ask-dot" />
                        Reading the {readingLabel ?? pageLabel} page…
                      </span>
                    )}
                    {t.content && <Markdown text={t.content} />}
                    {isStreamingAssistant && phase === "answering" && <span className="ask-caret" />}
                  </div>
                )}
              </div>
            );
          })}
          {error && <div className="ask-error">{error}</div>}
        </div>

        <form
          className="ask-panel-input"
          onSubmit={(e) => {
            e.preventDefault();
            ask(value);
          }}
        >
          <input
            ref={panelInputRef}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="Ask a follow-up…"
            aria-label="Ask a follow-up question"
            disabled={busy}
            spellCheck={false}
            autoComplete="off"
          />
          <button type="submit" className="kx-icon-btn" disabled={busy || !value.trim()} aria-label="Send">
            <I.Send className="ico ico-sm" />
          </button>
        </form>
      </div>
    </>
  );
}
