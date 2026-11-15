"use client";

import { useEffect, useRef, useState } from "react";
import AdminScreen from "./AdminScreen";

/* ═══════════════════════════════════════════════════════════════════════
   The real Kryex Code app, on the page.

   /kryex-code-live/ is the desktop app's own renderer (kryex-code-main
   prototype/), built by kryex-dev-tools/site-demo/build_site_demo.py. Instead
   of Electron and the Python backend, replay-host.js answers it from a
   recording of a real session — the real backend running real tools on a
   demo repo — so everything on screen is the app itself: the checklist, tool
   calls, the terminal, the diff and Changes pane, the reviewer sub-agent,
   the artifact, effort and permission controls, light and dark.

   Desktop and tablet: the app is laid out at desktop size (1366×768) and
   scaled to fit the column's width and the visible height under the nav, so
   the whole window is on screen at 100% zoom. Phones (under 720px): the same
   app in its compact layout (replay-host ?compact=1) at about phone width,
   scaled to the screen, so it stays readable. It starts loading a screen or
   so before it scrolls into view, and follows the site's theme.

   demo="enterprise" plays the Enterprise recording instead — Maya's session,
   where her organization's policy refuses a production write until her admin
   grants it and approves the held call — with Sam's own screen (Kryex Admin,
   AdminScreen) beside it, or below it on smaller screens. The admin never
   appears inside Maya's window. ══════════════════════════════════════════ */

const W = 1366;
const H = 768;
const PHONE_W = 460;          // the compact layout's width (a large phone)
const SRC = "/kryex-code-live/index.html";
const CHROME = 64 + 28;       // the site nav, and a little room under it
const SIDE = 300 + 16;        // Sam's screen beside the app, and the gap

const siteTheme = (): "dark" | "light" =>
  (typeof document !== "undefined" && document.documentElement.getAttribute("data-theme") === "light") ? "light" : "dark";

type Box = { compact: boolean; side: boolean; w: number; h: number; scale: number };

const READY_WAIT_MS = 12_000;  // no "ready" from the app by then: reload it (a stalled request)
const MAX_TRIES = 3;

export default function KryexCodeLive({ demo }: { demo?: "enterprise" } = {}) {
  const ent = demo === "enterprise";
  const wrapRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [box, setBox] = useState<Box | null>(null);
  const [visible, setVisible] = useState(false);
  const [settled, setSettled] = useState(false);
  const [startTheme, setStartTheme] = useState<"dark" | "light">("dark");
  const [attempt, setAttempt] = useState(0);
  const [ready, setReady] = useState(false);
  const readyRef = useRef(false);
  const [stuck, setStuck] = useState(false);

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const fit = () => {
      const cw = wrap.clientWidth;
      if (!cw) return;                         // not laid out yet (page CSS still arriving)
      const vh = window.innerHeight;
      if (cw < 720) {
        const scale = cw / PHONE_W;
        const h = Math.round(Math.min(Math.max((vh - CHROME) / scale, 640), 1000));
        setBox({ compact: true, side: false, w: PHONE_W, h, scale });
        return;
      }
      const side = ent && cw >= 1100;
      const room = side ? cw - SIDE : cw;
      setBox({ compact: false, side, w: W, h: H, scale: Math.min(room / W, Math.max(vh - CHROME, 320) / H) });
    };
    fit();
    // Mount the app only once the layout has settled: after a client-side page switch the page's CSS can
    // land a moment later, and a phone/desktop flip then would throw away a half-loaded app.
    const settle = window.setTimeout(() => { fit(); setSettled(true); }, 250);
    const ro = new ResizeObserver(fit);
    ro.observe(wrap);
    window.addEventListener("resize", fit);
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setVisible(true); io.disconnect(); } }, { rootMargin: "1200px 0px" });
    io.observe(wrap);
    return () => { clearTimeout(settle); ro.disconnect(); io.disconnect(); window.removeEventListener("resize", fit); };
  }, [ent]);

  /* Start in the site's theme and follow the footer switch. */
  useEffect(() => {
    setStartTheme(siteTheme());
    const mo = new MutationObserver(() =>
      frameRef.current?.contentWindow?.postMessage({ kind: "kryex-demo", action: "theme", value: siteTheme() }, window.location.origin));
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => mo.disconnect();
  }, []);

  const mounted = visible && settled && !!box;
  const mode = box?.compact ? "compact" : "desktop";

  /* The app says when it's up (replay-host posts kryex-demo-status "ready"). Until then the page shows
     "Starting Kryex Code..."; if it never comes (a request that stalled), reload the app, up to 3 tries. */
  useEffect(() => {
    if (!mounted) return;
    setReady(false);
    readyRef.current = false;
    const on = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.data?.kind !== "kryex-demo-status") return;
      if (frameRef.current && e.source === frameRef.current.contentWindow && e.data.state === "ready") { readyRef.current = true; setReady(true); }
    };
    window.addEventListener("message", on);
    const t = window.setTimeout(() => {
      if (readyRef.current) return;
      if (attempt + 1 < MAX_TRIES) setAttempt((a) => a + 1);
      else setStuck(true);
    }, READY_WAIT_MS);
    return () => { window.removeEventListener("message", on); clearTimeout(t); };
  }, [mounted, mode, attempt]);

  const params = `autoplay=1${ent ? "&demo=enterprise" : ""}${box?.compact ? "&compact=1" : ""}&theme=${startTheme}${attempt ? `&try=${attempt}` : ""}`;
  const shown = box ? { width: box.w * box.scale, height: box.h * box.scale } : undefined;

  return (
    <div className={`kcl ${ent ? "kcl-ent" : ""} ${box?.side ? "kcl-side" : ""}`} ref={wrapRef}>
      <div className="kcl-screen" style={shown}>
        {mounted && box && (
          <iframe
            key={`${mode}-${attempt}`}
            ref={frameRef}
            src={`${SRC}?${params}`}
            title={ent ? "Kryex Code refusing a production write, replaying a recorded session" : "Kryex Code, replaying a recorded session"}
            width={box.w}
            height={box.h}
            style={{ transform: `scale(${box.scale})`, pointerEvents: box.compact ? "none" : undefined }}
            /* Phones: watch-only, so a swipe over the (nearly screen-tall) app scrolls the page, never traps it. */
          />
        )}
        <div className={`kcl-loading ${ready ? "done" : ""}`} aria-hidden={ready}>
          {stuck ? (
            <>
              <span>The demo is taking longer than usual.</span>
              <button type="button" onClick={() => { setStuck(false); setAttempt((a) => a + 1); }}>Reload demo</button>
            </>
          ) : (
            <>
              <span className="kcl-spin" aria-hidden="true" />
              <span>Starting Kryex Code…</span>
            </>
          )}
        </div>
      </div>
      {ent && (
        <div className="kcl-admin" style={box?.side && shown ? { height: shown.height } : undefined}>
          <AdminScreen key={`${mode}-${attempt}`} />
        </div>
      )}
    </div>
  );
}
