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
   on screen at 100% zoom; it loads only when it scrolls into view and follows
   the site's theme (the footer switch). Below ~720px it would be too small to
   read, so phones get a link that opens it full screen instead.

   demo="enterprise" plays the Enterprise recording instead: Maya's session,
   where her organization's policy refuses a production write until her admin
   grants it and approves the held call. ═════════════════════════════════ */

const W = 1366;
const H = 768;
const SRC = "/kryex-code-live/index.html";
const CHROME = 64 + 28;      // the site nav, and a little room under it

const siteTheme = (): "dark" | "light" =>
  (typeof document !== "undefined" && document.documentElement.getAttribute("data-theme") === "light") ? "light" : "dark";

export default function KryexCodeLive({ demo }: { demo?: "enterprise" } = {}) {
  const which = demo === "enterprise" ? "&demo=enterprise" : "";
  const wrapRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [scale, setScale] = useState(0);
  const [narrow, setNarrow] = useState(false);
  const [visible, setVisible] = useState(false);
  const [startTheme, setStartTheme] = useState<"dark" | "light">("dark");

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const fit = () => {
      setNarrow(wrap.clientWidth < 720);
      setScale(Math.min(wrap.clientWidth / W, Math.max(window.innerHeight - CHROME, 320) / H));
    };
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
    setStartTheme(siteTheme());
    const mo = new MutationObserver(() =>
      frameRef.current?.contentWindow?.postMessage({ kind: "kryex-demo", action: "theme", value: siteTheme() }, window.location.origin));
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => mo.disconnect();
  }, []);

  return (
    <div className="kcl" ref={wrapRef}>
      {narrow ? (
        <a className="kcl-open" href={`${SRC}?autoplay=1${which}`} target="_blank" rel="noopener">
          <I.Play className="ico" />
          <span>
            <strong>Watch Kryex Code work</strong>
            <em>Opens the real app replaying a session — best on a larger screen.</em>
          </span>
        </a>
      ) : (
        <div className="kcl-screen" style={{ width: scale ? W * scale : undefined, height: scale ? H * scale : undefined }}>
          {visible && scale > 0 && (
            <iframe
              ref={frameRef}
              src={`${SRC}?autoplay=1${which}&theme=${startTheme}`}
              title={demo === "enterprise" ? "Kryex Code refusing a production write, replaying a recorded session" : "Kryex Code, replaying a recorded session"}
              width={W}
              height={H}
              style={{ transform: `scale(${scale})` }}
              loading="lazy"
            />
          )}
        </div>
      )}
    </div>
  );
}
