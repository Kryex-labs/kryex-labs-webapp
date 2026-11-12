"use client";

import { useEffect, useRef, useState } from "react";
import * as I from "./Icons";

/* ═══════════════════════════════════════════════════════════════════════
   The real Kryex Code app, on the page.

   /kryex-code-live/ is the desktop app's own renderer (kryex-code-main
   prototype/), built by kryex-dev-tools/site-demo/build_site_demo.py. Instead
   of Electron and the Python backend, replay-host.js answers it from a
   recording of a real session — the real backend running real tools on a
   demo repo — so everything on screen is the app itself: the checklist, tool
   calls, the terminal, the diff and Changes pane, the reviewer sub-agent,
   the artifact, effort and permission controls, light and dark.

   The app is laid out at desktop size (1366×768) and scaled to fit both the
   column's width and the visible height under the nav, so the whole window is
   on screen at 100% zoom; it loads only when it scrolls into view. It follows
   the site's theme (the footer switch), and its own Dark / Light chips. Below ~720px it would be too small
   to read, so phones get a link that opens it full screen instead. ═════ */

const W = 1366;
const H = 768;
const SRC = "/kryex-code-live/index.html";
const CHROME = 64 + 46 + 40;      // the site nav, this component's bar, breathing room

const siteTheme = (): "dark" | "light" =>
  (typeof document !== "undefined" && document.documentElement.getAttribute("data-theme") === "light") ? "light" : "dark";

export default function KryexCodeLive() {
  const boxRef = useRef<HTMLDivElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [scale, setScale] = useState(0);
  const [visible, setVisible] = useState(false);
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [run, setRun] = useState(0);
  const [startTheme, setStartTheme] = useState<"dark" | "light">("dark");   // a theme switch doesn't reload the app

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const fit = () => setScale(Math.min(wrap.clientWidth / W, Math.max(window.innerHeight - CHROME, 320) / H));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(wrap);
    window.addEventListener("resize", fit);
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setVisible(true); io.disconnect(); } }, { rootMargin: "200px" });
    io.observe(wrap);
    return () => { ro.disconnect(); io.disconnect(); window.removeEventListener("resize", fit); };
  }, []);

  /* Start in the site's theme and follow the footer switch. */
  useEffect(() => {
    const t = siteTheme();
    setTheme(t);
    setStartTheme(t);
    const mo = new MutationObserver(() => {
      const next = siteTheme();
      setTheme(next);
      frameRef.current?.contentWindow?.postMessage({ kind: "kryex-demo", action: "theme", value: next }, window.location.origin);
    });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => mo.disconnect();
  }, []);

  const send = (action: string, value?: string) =>
    frameRef.current?.contentWindow?.postMessage({ kind: "kryex-demo", action, value }, window.location.origin);

  const pickTheme = (t: "dark" | "light") => {
    setTheme(t);
    send("theme", t);
  };

  const small = scale > 0 && (wrapRef.current?.clientWidth ?? W) < 720;
  const src = `${SRC}?autoplay=1&theme=${startTheme}&run=${run}`;

  return (
    <div className="kcl" ref={wrapRef}>
      <div className="kcl-bar">
        <span className="kcl-label">
          <span className="kcl-dot" aria-hidden="true" />
          The real Kryex Code app, replaying a recorded session
        </span>
        <div className="kcl-actions">
          <div className="kcl-seg" role="group" aria-label="Theme">
            <button type="button" className={theme === "dark" ? "on" : ""} onClick={() => pickTheme("dark")}>Dark</button>
            <button type="button" className={theme === "light" ? "on" : ""} onClick={() => pickTheme("light")}>Light</button>
          </div>
          <button type="button" className="kcl-btn" onClick={() => { setStartTheme(theme); setRun((n) => n + 1); }} aria-label="Replay from the start">
            <I.Refresh className="ico ico-sm" />
            Replay
          </button>
        </div>
      </div>

      <div
        className="kcl-screen"
        ref={boxRef}
        style={small ? undefined : { width: scale ? W * scale : undefined, height: scale ? H * scale : undefined }}
      >
        {small ? (
          <a className="kcl-open" href={`${SRC}?autoplay=1`} target="_blank" rel="noopener">
            <I.Play className="ico" />
            <span>
              <strong>Watch Kryex Code work</strong>
              <em>Opens the real app replaying a session — best on a larger screen.</em>
            </span>
          </a>
        ) : (
          visible && scale > 0 && (
            <iframe
              key={run}
              ref={frameRef}
              src={src}
              title="Kryex Code, replaying a recorded session"
              width={W}
              height={H}
              style={{ transform: `scale(${scale})` }}
              loading="lazy"
            />
          )
        )}
      </div>
    </div>
  );
}
